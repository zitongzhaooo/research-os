import { randomUUID as uid } from 'node:crypto';
import {
  defaultBindings,
  defaultPlan,
  defaultNames,
  type TeamNames,
  roles,
  type Project,
  type Room,
  type Workspace,
  type Plan,
  type Job,
  type Role,
  type Message,
} from '../shared/contracts';

export function message(author: Message['author'], text: string, kind: Message['kind']): Message {
  return { id: uid(), author, text, kind, time: Date.now() };
}
export function room(title: string, members: Role[]): Room {
  return { id: uid(), title, members, messages: [] };
}
export function proposal(plan: Plan): Job {
  return { id: uid(), plan, created: Date.now(), status: 'pending' };
}
export function project(name: string, names: TeamNames = defaultNames): Project {
  return {
    id: uid(),
    name,
    rooms: [room('项目会议', [...roles]), ...roles.map((id) => room(names[id], [id]))],
    jobs: [],
  };
}
export function initial(): Workspace {
  const example = project('多跳网络 · 示例');
  const meeting = example.rooms[0]!;
  meeting.title = '端到端时延验证';
  meeting.messages = [
    message('user', '先做一次小规模仿真，看看五跳传输有没有超过 15 个时隙的情况。', 'example'),
    message(
      'coordinator',
      '先固定参数和随机种子。我们需要记录最坏时延、95 分位数，以及超过截止期的次数。',
      'example',
    ),
    message(
      'engineer',
      '已准备好可复现的实验计划。每跳耗时 1 个时隙，另加 0 到 3 个时隙的独立随机等待。请在右侧确认运行环境。',
      'example',
    ),
    message(
      'explorer',
      '建议把仿真结果和理论最大值 20 个时隙对照。有限次采样没有超时，也不能证明一定满足截止期。',
      'example',
    ),
  ];
  example.jobs.push(proposal({ ...defaultPlan }));
  return {
    version: 1,
    names: { ...defaultNames },
    bindings: structuredClone(defaultBindings),
    projects: [example],
  };
}
// Keep the old room title field readable by alpha.1. IDs and message bodies never change.
export function setNames(state: Workspace, names: TeamNames) {
  state.names = { ...names };
  for (const p of state.projects)
    for (const r of p.rooms) {
      if (r.members.length === 1) r.title = names[r.members[0]!];
    }
}
export function transition(job: Job, decision: 'run' | 'reject' | 'cancel') {
  if (decision === 'cancel' && job.status === 'running') {
    job.status = 'cancelled';
    return;
  }
  if (job.status !== 'pending' || decision === 'cancel')
    throw new Error('任务状态已改变，请重新查看。');
  job.status = decision === 'run' ? 'running' : 'rejected';
}
export function recover(state: Workspace) {
  setNames(state, state.names ?? defaultNames);
  for (const p of state.projects)
    for (const j of p.jobs)
      if (j.status === 'running') {
        j.status = 'interrupted';
        j.error = '程序意外关闭，结果未知。请核对原任务，不会自动重试。';
      }
  return state;
}
export function getRoom(state: Workspace, id: string) {
  const found = state.projects.flatMap((p) => p.rooms).find((r) => r.id === id);
  if (!found) throw new Error('会话不存在。');
  return found;
}
