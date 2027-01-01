import { useEffect, useState } from 'react';
import { ArrowUpRight, FolderOpen, RefreshCw, Undo2 } from 'lucide-react';
import {
  bindingSchema,
  defaultNames,
  people,
  providerSchema,
  providers,
  roles,
  teamNamesSchema,
  type Provider,
  type Role,
  type Situation,
} from '../shared/contracts';
import { Avatar, Modal, useNames, type Act } from './common';

type Props = { s: Situation; act: Act; close: () => void; focusRole?: Role };
export function Settings({ s, act, close, focusRole }: Props) {
  const [edits, setEdits] = useState(s.state.bindings);
  const [names, setNames] = useState(s.state.names);
  const [clients, showClients] = useState(false);
  const parsed = teamNamesSchema.safeParse(names);
  const invalid = roles.some((id) => !bindingSchema.safeParse(edits[id]).success);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (focusRole && !clients) {
      const field = document.getElementById('name-' + focusRole) as HTMLInputElement | null;
      field?.focus();
      field?.select();
    }
  }, [focusRole, clients]);
  async function save() {
    if (!parsed.success || invalid || saving) return;
    setSaving(true);
    if (await act({ type: 'bindings', bindings: edits, names: parsed.data })) close();
    else {
      setFailed(true);
      setSaving(false);
    }
  }
  return (
    <Modal title="团队与客户端" variant="settings" close={close}>
      <div className="tabs">
        <button aria-pressed={!clients} onClick={() => showClients(false)}>
          团队成员
        </button>
        <button aria-pressed={clients} onClick={() => showClients(true)}>
          官方客户端
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {!clients ? (
          <section>
            <p>名称在所有项目中同步，保留原有私聊和任务。模型设置从下一次咨询开始生效。</p>
            <div className="binding-head">
              <span>角色</span>
              <span>显示名称</span>
              <span>执行工具</span>
              <span>模型 ID 或别名</span>
            </div>
            {roles.map((id) => (
              <div className="binding" key={id}>
                <span className="role-label">
                  <Avatar id={id} />
                  {people[id].title}
                </span>
                <div className="name-field">
                  <input
                    id={'name-' + id}
                    maxLength={32}
                    value={names[id]}
                    placeholder={defaultNames[id]}
                    aria-label={people[id].title + '的显示名称'}
                    onChange={(e) => setNames({ ...names, [id]: e.target.value })}
                  />
                  {names[id] !== defaultNames[id] && (
                    <button
                      type="button"
                      className="icon"
                      onClick={() => setNames({ ...names, [id]: defaultNames[id] })}
                      title={'恢复为' + defaultNames[id]}
                      aria-label={'恢复为' + defaultNames[id]}
                    >
                      <Undo2 />
                    </button>
                  )}
                </div>
                <select
                  aria-label={s.state.names[id] + ' 的工具'}
                  value={edits[id].provider}
                  onChange={(e) =>
                    setEdits({
                      ...edits,
                      [id]: { provider: e.target.value as Provider, model: '' },
                    })
                  }
                >
                  {providerSchema.options.map((p) => (
                    <option key={p} value={p}>
                      {providers[p]}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="默认模型"
                  value={edits[id].model}
                  maxLength={100}
                  aria-label={s.state.names[id] + ' 的模型'}
                  onChange={(e) =>
                    setEdits({ ...edits, [id]: { ...edits[id], model: e.target.value } })
                  }
                />
              </div>
            ))}
          </section>
        ) : (
          <section>
            <div className="row between">
              <h3>工具检测与应用入口</h3>
              <button type="button" onClick={() => act({ type: 'refresh' })}>
                <RefreshCw />
                重新检测
              </button>
            </div>
            {providerSchema.options.map((p) => (
              <div className="connection" key={p}>
                <strong>{providers[p]}</strong>
                <span className={s.tools[p] ? 'ok' : 'muted'}>
                  {s.tools[p] ? '已找到 CLI' : '未找到 CLI'}
                </span>
                <button
                  type="button"
                  onClick={() => act({ type: 'client', provider: p, choose: true })}
                >
                  <FolderOpen />
                  {s.launchers.includes(p) ? '更换应用' : '选择应用'}
                </button>
                {s.launchers.includes(p) && (
                  <button
                    type="button"
                    title="启动官方客户端"
                    aria-label={'打开 ' + providers[p]}
                    onClick={() => act({ type: 'client', provider: p, choose: false })}
                  >
                    <ArrowUpRight />
                  </button>
                )}
              </div>
            ))}
            <p className="small">
              这里仅检测 Windows PATH
              中的程序，不检查登录。选择应用后立即生效，打开客户端时不传递聊天内容。更改 PATH
              后请重启。
            </p>
          </section>
        )}
        {!parsed.success && (
          <p role="alert" className="error">
            {parsed.error.issues[0]?.message}
          </p>
        )}
        {invalid && <p className="error">模型名称需以字母或数字开头，不能包含空格。</p>}
        {failed && (
          <p role="alert" className="error">
            保存失败，请检查本机工作区。
          </p>
        )}
        <footer>
          <button type="button" onClick={close}>
            取消
          </button>
          <button className="primary" disabled={invalid || !parsed.success || saving}>
            保存设置
          </button>
        </footer>
      </form>
    </Modal>
  );
}

export function NewItem({
  mode,
  project,
  close,
  submit,
}: {
  mode: 'project' | 'meeting';
  project: string;
  close: () => void;
  submit: (name: string, members: Role[]) => void;
}) {
  const names = useNames();
  const [name, setName] = useState('');
  const [members, setMembers] = useState<Role[]>([...roles]);
  const title = mode === 'meeting' ? '创建会议' : '新建项目';
  return (
    <Modal title={title} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(name.trim(), members);
        }}
      >
        <label>
          {mode === 'meeting' ? project + ' · 会议主题' : '项目名称'}
          <input
            data-focus
            required
            placeholder={mode === 'meeting' ? '例如，算法假设评审' : '例如，实时调度'}
            value={name}
            maxLength={48}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {mode === 'meeting' ? (
          <>
            <h3>选择至少两位同事</h3>
            {roles.map((id) => (
              <label key={id} className="choice">
                <input
                  type="checkbox"
                  checked={members.includes(id)}
                  onChange={(e) =>
                    setMembers(
                      e.target.checked ? [...members, id] : members.filter((x) => x !== id),
                    )
                  }
                />
                <Avatar id={id} />
                <span className="truncate" title={names[id]}>
                  {names[id]}
                </span>
                <small>{people[id].title}</small>
              </label>
            ))}
          </>
        ) : (
          <p>项目包含一间会议室和三条独立的私聊。新项目从空白记录开始。</p>
        )}
        <footer>
          <button type="button" onClick={close}>
            取消
          </button>
          <button className="primary" disabled={!name.trim() || members.length < 2}>
            {title}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
