import { useState } from 'react';
import { Hash, MessageSquareText, Search } from 'lucide-react';
import type { Project, Room } from '../shared/contracts';
import { Avatar, Modal, useNames } from './common';

export type Jump = { room: string; message?: string };
export function Find({
  project,
  select,
  close,
}: {
  project: Project;
  select: (hit: Jump) => void;
  close: () => void;
}) {
  const names = useNames();
  const [input, setInput] = useState('');
  const [active, activate] = useState(0);
  const q = input.trim().toLowerCase();
  const results: { r: Room; message?: string; detail: string }[] = [];
  for (const r of project.rooms) {
    if (r.title.toLowerCase().includes(q))
      results.push({ r, detail: r.members.length > 1 ? '会议' : '私聊' });
  }
  if (q)
    for (const r of project.rooms) {
      for (let i = r.messages.length - 1; i >= 0 && results.length < 60; i--) {
        const m = r.messages[i]!,
          index = m.text.toLowerCase().indexOf(q);
        if (index >= 0)
          results.push({
            r,
            message: m.id,
            detail:
              (m.author === 'user' ? '你' : names[m.author]) +
              ' · ' +
              (index > 12 ? '…' : '') +
              m.text.slice(Math.max(0, index - 12), index + 50),
          });
      }
    }
  return (
    <Modal title="搜索当前项目" variant="find" close={close}>
      <div className="searchbox">
        <Search />
        <input
          data-focus
          aria-label="搜索内容"
          placeholder="输入会议名称、同事名称或消息内容"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            activate(0);
          }}
          onKeyDown={(e) => {
            if (!results.length || e.nativeEvent.isComposing) return;
            if (e.key === 'Enter') {
              const hit = results[active]!;
              select({ room: hit.r.id, message: hit.message });
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              const index =
                (active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
              activate(index);
              document.getElementById('hit-' + index)?.scrollIntoView({ block: 'nearest' });
            }
          }}
        />
      </div>
      <div className="hits">
        {results.length === 0 && <p>在此项目中没有找到匹配项。</p>}
        {results.map(({ r, message, detail }, i) => (
          <button
            key={message ?? r.id}
            id={'hit-' + i}
            className={i === active ? 'active' : ''}
            onClick={() => select({ room: r.id, message })}
          >
            {message ? (
              <MessageSquareText />
            ) : r.members.length === 1 ? (
              <Avatar id={r.members[0]!} />
            ) : (
              <Hash />
            )}
            <span>
              <b>{r.title}</b>
              <small>{detail}</small>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
