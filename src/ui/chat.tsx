import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  Copy,
  Pencil,
  LockKeyhole,
  MessagesSquare,
  NotebookPen,
  Square,
  Users,
} from 'lucide-react';
import {
  people,
  providers,
  type Message,
  type Role,
  type Room,
  type Situation,
} from '../shared/contracts';
import type { Jump } from './search';
import { Avatar, Modal, time, useNames, type Act } from './common';

function Entry({ m }: { m: Message }) {
  const names = useNames();
  const mine = m.author === 'user';
  const [copied, setCopied] = useState(false);
  return (
    <article id={'post-' + m.id} className={mine ? 'mine' : ''}>
      {m.author !== 'user' && <Avatar id={m.author} />}
      <div className="post">
        <div className="author">
          <b>{m.author === 'user' ? '你' : names[m.author]}</b>
          {m.author !== 'user' && (
            <small>
              {m.binding
                ? providers[m.binding.provider] + ' · ' + (m.binding.model || '默认模型')
                : people[m.author].title}
            </small>
          )}
          {m.kind !== 'example' && (
            <small className="stamp">
              {m.kind === 'note' ? '本地记录 · ' : m.kind === 'question' ? '已提交咨询 · ' : ''}
              {time(m.time)}
            </small>
          )}
        </div>
        <div className={'body ' + (m.kind === 'error' ? 'error' : '')}>{m.text}</div>
        {!!m.team?.length && (
          <details>
            <summary>独立意见 · {m.team.length} 份</summary>
            {m.team.map((t, i) => (
              <p className="body" key={i}>
                {t}
              </p>
            ))}
          </details>
        )}
        <button
          className="copy"
          title="复制内容"
          aria-label={copied ? '已复制' : '复制内容'}
          onClick={async () => {
            await navigator.clipboard.writeText(m.text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          }}
        >
          {copied ? <Check /> : <Copy />}
        </button>
      </div>
    </article>
  );
}
type ChatProps = {
  r: Room;
  s: Situation;
  act: Act;
  draft: string;
  jump: Jump;
  settings: (id?: Role) => void;
  onDraft: (text: string) => void;
};
export function Chat({ r, s, act, draft, onDraft, jump, settings }: ChatProps) {
  const names = useNames();
  const [shareNames, setShareNames] = useState(false);
  const feed = useRef<HTMLDivElement>(null);
  const busy = s.busy[r.id],
    single = r.members.length === 1;
  const owner = r.members[0]!,
    binding = s.state.bindings[owner];
  const [confirm, setConfirm] = useState(false);
  const [team, setTeam] = useState(false);
  const [sending, setSending] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [chosen, setChosen] = useState<Role[]>([]);
  const canSend = draft.trim().length > 0 && !sending;
  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }, [r.messages.length, busy?.length]);
  useEffect(() => {
    if (!jump.message) return;
    const node = document.getElementById('post-' + jump.message);
    node?.scrollIntoView({ block: 'center' });
    node?.classList.add('matched');
    const timer = setTimeout(() => node?.classList.remove('matched'), 2400);
    return () => {
      clearTimeout(timer);
      node?.classList.remove('matched');
    };
  }, [jump]);
  function ask() {
    setShareNames(false);
    setAgreed(false);
    setTeam(false);
    setChosen(r.members.filter((id) => s.tools[s.state.bindings[id].provider]));
    setConfirm(true);
  }
  async function send(toAgent: boolean) {
    if (!canSend) return;
    setSending(true);
    const value = await act(
      toAgent
        ? {
            type: 'ask',
            room: r.id,
            text: draft,
            confirmPublic: true,
            shareNames,
            team,
            members: chosen,
            bindings: s.state.bindings,
          }
        : { type: 'note', room: r.id, text: draft },
    );
    setSending(false);
    if (value) {
      onDraft('');
      setConfirm(false);
    }
  }
  return (
    <main className="room">
      <header className="room-header">
        <div className="row title-group">
          {single ? (
            <Avatar id={owner} />
          ) : (
            <span className="meeting-icon">
              <MessagesSquare />
            </span>
          )}
          <div>
            <div className="row">
              <h1 title={r.title}>{r.title}</h1>
              {single && (
                <button
                  className="icon"
                  title="修改名称"
                  aria-label="修改名称"
                  onClick={() => settings(owner)}
                >
                  <Pencil />
                </button>
              )}
            </div>
            <small>
              {single
                ? people[owner].title + ' · ' + providers[binding.provider]
                : '研究会议 · ' + (r.members.length + 1) + ' 位参与者'}
            </small>
          </div>
        </div>
        {single ? (
          <button
            className="open-client"
            onClick={() => act({ type: 'client', provider: binding.provider, choose: false })}
          >
            <ArrowUpRight />
            {s.launchers.includes(binding.provider) ? '打开' : '关联'} {providers[binding.provider]}
          </button>
        ) : (
          <button
            className="stack"
            title={'团队设置 · ' + r.members.map((id) => names[id]).join('、')}
            aria-label="管理团队成员"
            onClick={() => settings()}
          >
            {r.members.map((id) => (
              <Avatar key={id} id={id} />
            ))}
          </button>
        )}
      </header>
      <div ref={feed} className="feed">
        <div className="thread">
          {r.messages.some((m) => m.kind === 'example') && (
            <div className="example">
              <BookOpen />
              {r.messages.every((m) => m.kind === 'example') ? '示例讨论 · 未调用模型' : '示例讨论'}
            </div>
          )}
          {!r.messages.length && (
            <div className="empty">
              <MessagesSquare />
              <h2>{single ? '与' + r.title + '交流' : '开始一次研究讨论'}</h2>
              <p>
                {single
                  ? people[owner].duty
                  : r.members.map((id) => names[id]).join('、') + ' 已加入会议。'}
              </p>
              <small>先记下问题，或选择同事独立作答。</small>
            </div>
          )}
          {r.messages.map((m) => (
            <Entry key={m.id} m={m} />
          ))}
          {busy && (
            <div className="working">
              <span>{busy.map((item) => names[item.role] + ' · ' + item.status).join('　')}</span>
              <button onClick={() => act({ type: 'stop', room: r.id })}>
                <Square />
                停止
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="compose">
        <div className="editor">
          <textarea
            aria-label="消息"
            placeholder={single ? '给' + r.title + '写一条消息…' : '写下问题或研究记录…'}
            value={draft}
            disabled={sending}
            maxLength={8000}
            onChange={(e) => onDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.ctrlKey && e.key === 'Enter' && !e.nativeEvent.isComposing) void send(false);
            }}
          />
          <div className="row between">
            <small>{draft.length ? draft.length + ' / 8000' : 'Ctrl + Enter 仅记录'}</small>
            <div className="row send">
              <button disabled={!canSend} onClick={() => send(false)}>
                <NotebookPen />
                仅记录
              </button>
              <button
                className="primary"
                disabled={!canSend || !!busy}
                title={single ? '咨询' + r.title : '邀请作答'}
                onClick={ask}
              >
                <span>{single ? '咨询' + r.title : '邀请作答'}</span>
                <ArrowUp />
              </button>
            </div>
          </div>
        </div>
        <div className="privacy">
          <LockKeyhole />
          本地记录仅保存在本机，咨询前需确认
        </div>
      </div>
      {confirm && (
        <Modal title="确认本次模型咨询" close={() => setConfirm(false)}>
          <div className="preview">{draft}</div>
          {r.members.map((id) => {
            const b = s.state.bindings[id],
              ready = s.tools[b.provider];
            return (
              <label className="choice" key={id}>
                <input
                  type="checkbox"
                  checked={chosen.includes(id)}
                  disabled={!ready}
                  onChange={(e) => {
                    setTeam(false);
                    setChosen(e.target.checked ? [...chosen, id] : chosen.filter((x) => x !== id));
                  }}
                />
                <Avatar id={id} />
                <span className="truncate" title={names[id]}>
                  {names[id]}
                </span>
                <small>
                  {providers[b.provider]} · {b.model || '默认模型'}
                  {ready ? '' : ' · 未找到 CLI'}
                </small>
              </label>
            );
          })}
          {chosen.length === 1 && (
            <label className="choice">
              <input type="checkbox" checked={team} onChange={(e) => setTeam(e.target.checked)} />
              <Users />
              临时小组 · {people[chosen[0]!].specialists.join('、')}，再由负责人汇总
            </label>
          )}
          <label className="choice">
            <input
              type="checkbox"
              checked={shareNames}
              onChange={(e) => setShareNames(e.target.checked)}
            />
            本轮让所选同事使用各自的显示名称（将发送给对应模型）
          </label>
          <p>
            各位同事独立作答，全部结束后展示。{team ? '同一工具将接收两份草稿用于汇总。' : ''}
            本次发起 {team ? 3 : chosen.length} 次官方 CLI 调用，可能消耗订阅或付费额度。请先核对
            CLI 登录和计费设置。
          </p>
          <label className="choice consent">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            我确认只含公开材料（L0），同意发送至所选服务。
          </label>
          <footer>
            <button onClick={() => setConfirm(false)}>取消</button>
            <button
              className="primary"
              disabled={!agreed || !chosen.length || sending}
              onClick={() => send(true)}
            >
              确认发送
            </button>
          </footer>
        </Modal>
      )}
    </main>
  );
}
