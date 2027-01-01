import {
  providerSchema,
  type Action,
  type Job,
  type Room,
  type Situation,
  type Workspace,
} from '../shared/contracts';
import { getRoom, message, project, proposal, room, transition, setNames } from '../core/workspace';
import { consult } from './agents';
import { experiment, metrics } from './compute';
import { executable, execute } from './process';
import type { Storage } from './storage';

type Request<K extends Action['type']> = Extract<Action, { type: K }>;
export class Service {
  readonly data: Workspace;
  private controllers = new Map<string, AbortController>();
  private progress: Situation['busy'] = {};
  private tools = this.probe();
  constructor(
    private store: Storage,
    private source: string,
    private notify: (s: Situation) => void,
  ) {
    this.data = store.read();
    store.save(this.data);
  }
  private probe() {
    return {
      codex: !!executable('codex'),
      claude: !!executable('claude'),
      agy: !!executable('agy'),
    };
  }
  snapshot(): Situation {
    return {
      state: this.data,
      busy: this.progress,
      tools: this.tools,
      launchers: providerSchema.options.filter((p) => !!this.store.launcher(p)),
    };
  }
  private publish() {
    this.store.save(this.data);
    this.notify(this.snapshot());
  }
  job(id: string) {
    const job = this.data.projects.flatMap((p) => p.jobs).find((x) => x.id === id);
    if (!job) throw new Error('实验不存在。');
    return job;
  }
  apply(a: Exclude<Action, Request<'client'> | Request<'export'>>) {
    switch (a.type) {
      case 'refresh':
        this.tools = this.probe();
        break;
      case 'project': {
        if (this.data.projects.some((p) => p.name === a.name)) throw new Error('项目名称已存在。');
        this.data.projects.unshift(project(a.name, this.data.names));
        break;
      }
      case 'meeting':
      case 'propose': {
        const p = this.data.projects.find((x) => x.id === a.project);
        if (!p) throw new Error('找不到项目。');
        if (a.type === 'meeting') p.rooms.unshift(room(a.name, a.members));
        else p.jobs.unshift(proposal(a.plan));
        break;
      }
      case 'bindings':
        if (a.names) setNames(this.data, a.names);
        this.data.bindings = structuredClone(a.bindings);
        break;
      case 'note':
        getRoom(this.data, a.room).messages.push(message('user', a.text, 'note'));
        break;
      case 'ask': {
        const r = getRoom(this.data, a.room);
        if (this.controllers.has(r.id)) throw new Error('请先等待上一轮结束。');
        if (a.team && a.members.length !== 1) throw new Error('一次只能组织一位同事的小组。');
        for (const id of a.members) {
          const current = this.data.bindings[id];
          if (
            !r.members.includes(id) ||
            current.provider !== a.bindings[id].provider ||
            current.model !== a.bindings[id].model
          )
            throw new Error('成员或模型已更改，请重新确认。');
          if (!this.tools[current.provider]) throw new Error('缺少对应 CLI。');
        }
        r.messages.push(message('user', a.text, 'question'));
        const controller = new AbortController();
        this.controllers.set(r.id, controller);
        this.progress[r.id] = a.members.map((role) => ({ role, status: '等待' }));
        this.publish();
        void this.round(r, a, controller);
        return;
      }
      case 'stop':
        this.controllers.get(a.room)?.abort();
        break;
      case 'job': {
        const j = this.job(a.id);
        if (
          a.decision === 'run' &&
          this.data.projects.some((p) => p.jobs.some((x) => this.controllers.has(x.id)))
        )
          throw new Error('已有实验运行中，请稍后提交。');
        transition(j, a.decision);
        if (a.decision === 'cancel') this.controllers.get(j.id)?.abort();
        if (a.decision === 'run') {
          this.publish();
          void this.compute(j);
          return;
        }
      }
    }
    this.publish();
  }
  private async compute(j: Job) {
    const controller = new AbortController();
    this.controllers.set(j.id, controller);
    try {
      const raw = await execute(experiment(j.plan, this.source), controller.signal);
      if (!controller.signal.aborted) {
        j.result = metrics(raw, j.plan);
        j.status = 'done';
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        j.status = 'failed';
        j.error = e instanceof Error ? e.message : '执行失败。';
      }
    } finally {
      this.controllers.delete(j.id);
      this.publish();
    }
  }
  private async round(r: Room, a: Request<'ask'>, controller: AbortController) {
    const responses = await Promise.all(
      a.members.map(async (role, index) => {
        const binding = a.bindings[role];
        try {
          const { answer, drafts } = await consult(
            role,
            binding,
            a.text,
            a.team,
            controller.signal,
            (status) => {
              this.progress[r.id]![index] = { role, status };
              this.notify(this.snapshot());
            },
            execute,
            a.shareNames ? this.data.names[role] : undefined,
          );
          return { ...message(role, answer, 'answer'), binding, team: drafts };
        } catch (e) {
          return {
            ...message(
              role,
              controller.signal.aborted
                ? '已停止咨询。'
                : e instanceof Error
                  ? e.message
                  : '调用失败。',
              'error',
            ),
            binding,
          };
        } finally {
          this.progress[r.id]![index] = { role, status: '已结束' };
          this.notify(this.snapshot());
        }
      }),
    );
    r.messages.push(...responses);
    delete this.progress[r.id];
    this.controllers.delete(r.id);
    this.publish();
  }
  shutdown() {
    for (const controller of this.controllers.values()) controller.abort();
  }
}
