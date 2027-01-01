import { useState } from 'react';
import {
  Check,
  Clock3,
  Download,
  FlaskConical,
  History,
  Monitor,
  Play,
  Plus,
  RefreshCw,
  Server,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import {
  roles,
  targets,
  targetSchema,
  planSchema,
  defaultPlan,
  type Plan,
  type Project,
  type Metrics,
} from '../shared/contracts';
import { Avatar, Modal, time, useNames, type Act } from './common';

const fields = [
  ['hops', '跳数', 1, 32],
  ['jitter', '最大额外等待（时隙）', 0, 20],
  ['trials', '样本数', 1, 100000],
  ['seed', '随机种子', 0, 2147483647],
  ['deadline', '截止期（时隙）', 1, 10000],
] as const;
const status = {
  pending: '待审批',
  running: '运行中',
  done: '已完成',
  failed: '失败',
  rejected: '已退回',
  interrupted: '已中断',
  cancelled: '已停止等待',
};
function Topology({ plan }: { plan: Plan }) {
  const count = plan.hops;
  const compact = count > 8;
  const points = compact ? 7 : count + 1;
  return (
    <div className="topology">
      <svg viewBox="0 0 256 46" aria-label={count + ' 跳链路示意图'} role="img">
        <path d="M12 22H244" className="path" strokeDasharray={compact ? '4 4' : undefined} />
        {Array.from({ length: points }, (_, i) => {
          const x = 12 + (i * 232) / (points - 1);
          if (compact && i === 3)
            return (
              <g key={i}>
                <rect x="110" y="12" width="36" height="20" className="gap" />
                {[-8, 0, 8].map((dx) => (
                  <circle key={dx} cx={128 + dx} cy="22" r="1.7" className="core" />
                ))}
              </g>
            );
          const end = i === 0 || i === points - 1;
          return (
            <g key={i}>
              <circle cx={x} cy="22" r={end ? 10 : 7} className={end ? 'terminus' : 'hop'} />
              <circle cx={x} cy="22" r="2.7" className="core" />
            </g>
          );
        })}
      </svg>
      <div className="row between">
        <small>源节点</small>
        <b>{count} 跳链路</b>
        <small>目的节点</small>
      </div>
    </div>
  );
}
function Results({ result: r }: { result: Metrics }) {
  const high = Math.max(...r.histogram.map((x) => x[1]));
  const step = 240 / r.histogram.length;
  return (
    <section className="results">
      <div className="row between">
        <b>时延分布</b>
        <small>单位 · 时隙</small>
      </div>
      <svg viewBox="0 0 240 72" role="img" aria-label="仿真时延直方图">
        {r.histogram.map(([x, n], i) => (
          <rect
            key={x}
            x={i * step}
            y={72 - (70 * n) / high}
            width={step * 0.83}
            height={(70 * n) / high}
            rx={Math.min(step * 0.1, 2)}
          >
            <title>
              {x} 个时隙 · {n} 次
            </title>
          </rect>
        ))}
      </svg>
      <div className="row between">
        <small>{r.histogram[0]?.[0]}</small>
        <small>{r.maximum}</small>
      </div>
      <div className="metrics">
        {[
          ['P95', r.p95],
          ['最大时延', r.maximum],
          ['超时次数', r.missed],
        ].map(([k, n]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      <small>Python {r.python} · 仅为采样结果</small>
    </section>
  );
}
export function Experiments({ p, act, visible }: { p: Project; act: Act; visible: boolean }) {
  const names = useNames();
  const [selected, setSelected] = useState('');
  const [editing, edit] = useState<Plan>();
  const [review, setReview] = useState(false);
  const [working, setWorking] = useState(false);
  const j = p.jobs.find((x) => x.id === selected) ?? p.jobs[0];
  const plan = j?.plan;
  async function propose() {
    if (!editing) return;
    const res = await act({ type: 'propose', project: p.id, plan: editing });
    if (res) {
      setSelected('');
      edit(undefined);
    }
  }
  async function decide(decision: 'run' | 'reject' | 'cancel') {
    if (!j || working) return;
    setWorking(true);
    if (await act({ type: 'job', id: j.id, decision })) setReview(false);
    setWorking(false);
  }
  const location = (v: Plan) => targets[v.target] + (v.host ? ' · ' + v.host : '');
  return (
    <aside className="tasks" hidden={!visible}>
      <header>
        <h2>
          <FlaskConical />
          实验任务
        </h2>
        <button
          className="icon"
          title="新建实验"
          aria-label="新建实验"
          onClick={() => edit({ ...defaultPlan })}
        >
          <Plus />
        </button>
      </header>
      <div className="task-scroll">
        {j && plan ? (
          <>
            <div className="row between">
              <h3>多跳时延仿真</h3>
              <span className={'badge ' + j.status}>{status[j.status]}</span>
            </div>
            <div className="lead">
              <Avatar id={plan.owner} />
              <span className="truncate" title={names[plan.owner]}>
                {names[plan.owner]}
              </span>{' '}
              <small>负责人</small>
            </div>
            {j.status === 'pending' && <Topology plan={plan} />}
            <div className="plan">
              <b>运行环境</b>
              <div className="environment">
                {plan.target === 'ssh' ? <Server /> : <Monitor />}
                {location(plan)}
              </div>
              <div className="row between">
                <b>实验参数</b>
                <button className="text" onClick={() => edit({ ...plan })}>
                  <SlidersHorizontal />
                  调整并新建
                </button>
              </div>
              <dl>
                {fields.map(([key, label]) => (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>{plan[key].toLocaleString()}</dd>
                  </div>
                ))}
              </dl>
            </div>
            {j.status === 'pending' && (
              <>
                <p className="hint">
                  {plan.target === 'ssh'
                    ? '只传内置脚本和数值参数，可能产生远程计算费用。'
                    : '仅执行内置 Python 脚本，不调用模型。'}
                </p>
                <div className="buttons">
                  <button onClick={() => decide('reject')}>
                    <X />
                    退回
                  </button>
                  <button className="primary" onClick={() => setReview(true)}>
                    <Play />
                    审阅并运行
                  </button>
                </div>
              </>
            )}
            {j.status === 'running' && (
              <button className="full" onClick={() => decide('cancel')}>
                <Square />
                停止等待
              </button>
            )}
            {j.status === 'cancelled' && <p>请核对原任务。停止等待不保证远程进程终止。</p>}
            {j.error && <p className="error">{j.error}</p>}
            {j.result && (
              <>
                <Results result={j.result} />
                <button className="full" onClick={() => act({ type: 'export', id: j.id })}>
                  <Download />
                  导出结果 JSON
                </button>
              </>
            )}
            {j.status !== 'pending' && j.status !== 'running' && (
              <button className="full" onClick={() => edit({ ...plan })}>
                <RefreshCw />
                复用参数
              </button>
            )}
            <div className="history">
              <h3>
                <History />
                任务记录 <small>{p.jobs.length}</small>
              </h3>
              {p.jobs.map((item) => (
                <button
                  key={item.id}
                  className={j.id === item.id ? 'current' : ''}
                  onClick={() => setSelected(item.id)}
                  title={new Date(item.created).toLocaleString()}
                >
                  <Clock3 />
                  <span>
                    {time(item.created)} · {targets[item.plan.target]}
                  </span>
                  <small>{status[item.status]}</small>
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="empty">
            <FlaskConical />
            <h3>还没有实验</h3>
            <p>比较不同环境下的多跳时延分布。</p>
            <button onClick={() => edit({ ...defaultPlan })}>新建实验</button>
          </div>
        )}
      </div>
      {editing && (
        <Modal title="新建多跳时延实验" close={() => edit(undefined)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void propose();
            }}
          >
            <div className="grid">
              <label>
                负责人
                <select
                  value={editing.owner}
                  onChange={(e) => edit({ ...editing, owner: e.target.value as Plan['owner'] })}
                >
                  {roles.map((id) => (
                    <option key={id} value={id}>
                      {names[id]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                执行环境
                <select
                  value={editing.target}
                  onChange={(e) =>
                    edit({ ...editing, target: e.target.value as Plan['target'], host: '' })
                  }
                >
                  {targetSchema.options.map((t) => (
                    <option key={t} value={t}>
                      {targets[t]}
                    </option>
                  ))}
                </select>
              </label>
              {editing.target === 'ssh' && (
                <label className="span">
                  已授权的 SSH 主机别名
                  <input
                    required
                    placeholder="例如 lab-node"
                    maxLength={63}
                    value={editing.host}
                    onChange={(e) => edit({ ...editing, host: e.target.value })}
                  />
                </label>
              )}
              {fields.map(([key, label, min, max]) => (
                <label key={key}>
                  {label}
                  <input
                    type="number"
                    required
                    min={min}
                    max={max}
                    value={Number.isNaN(editing[key]) ? '' : editing[key]}
                    onChange={(e) => edit({ ...editing, [key]: e.target.valueAsNumber })}
                  />
                </label>
              ))}
            </div>
            <p>
              每跳固定花费一个时隙，叠加独立均匀分布的整数等待。总时延严格大于截止期算一次超时。
            </p>
            <footer>
              <button type="button" onClick={() => edit(undefined)}>
                取消
              </button>
              <button className="primary" disabled={!planSchema.safeParse(editing).success}>
                <Check />
                创建待审批任务
              </button>
            </footer>
          </form>
        </Modal>
      )}
      {review && j && plan && (
        <Modal title="确认实验运行" close={() => setReview(false)}>
          <div className="summary">
            <b>{location(plan)}</b>
            <p>执行 latency.py · 版本 1</p>
            <p>{fields.map(([key, label]) => label + ' ' + plan[key]).join('　')}</p>
          </div>
          <p>
            {plan.target === 'ssh'
              ? '将内置脚本与上列参数发送至已有主机。请先确认主机身份、授权和费用，程序不创建云实例，不限制远端账单，断开连接也可能继续计费。'
              : plan.target === 'wsl'
                ? '将在 WSL2 Ubuntu 中调用 python3。'
                : '将在 Windows 中调用 PATH 下的 python.exe。'}{' '}
            运行时限 90 秒，不会自动换机或重试。
          </p>
          <footer>
            <button onClick={() => setReview(false)}>返回</button>
            <button className="primary" disabled={working} onClick={() => decide('run')}>
              批准运行
            </button>
          </footer>
        </Modal>
      )}
    </aside>
  );
}
