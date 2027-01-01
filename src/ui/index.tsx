import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ChevronDown,
  FolderClosed,
  Hash,
  Menu,
  Moon,
  PanelRight,
  Pencil,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  SquarePen,
  Sun,
  X,
} from 'lucide-react';
import { providers, roles, type Action, type Role, type Situation } from '../shared/contracts';
import { Avatar, NamesContext } from './common';
import { Settings, NewItem } from './settings';
import { Experiments } from './experiments';
import { Chat } from './chat';
import { Find, type Jump } from './search';
import './style.css';

function App() {
  const [s, update] = useState<Situation>();
  const [projectId, selectProject] = useState('');
  const [jump, open] = useState<Jump>({ room: '' });
  const [modal, show] = useState<'settings' | 'project' | 'meeting' | 'search'>();
  const [editing, edit] = useState<Role>();
  const [drafts, write] = useState<Record<string, string>>({});
  const [error, report] = useState('');
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark');
  const [sidebar, toggleSidebar] = useState(true);
  const [lab, toggleLab] = useState(true);
  useEffect(() => {
    const off = window.research.onChange(update);
    window.research
      .snapshot()
      .then(update)
      .catch(() => report('无法加载本地工作区。'));
    const keys = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        e.preventDefault();
        show('search');
      }
    };
    window.addEventListener('keydown', keys);
    return () => {
      off();
      window.removeEventListener('keydown', keys);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);
  async function act(a: Action) {
    try {
      const next = await window.research.act(a);
      update(next);
      return next;
    } catch (e) {
      report(String(e).split('Error: ').at(-1) || '操作未完成。');
    }
  }
  if (!s) return <div className="empty">{error || '正在打开工作区…'}</div>;
  const p = s.state.projects.find((x) => x.id === projectId) ?? s.state.projects[0]!;
  const r = p.rooms.find((x) => x.id === jump.room) ?? p.rooms[0]!;
  const meetings = p.rooms.filter((x) => x.members.length > 1);
  const close = () => {
    show(undefined);
    edit(undefined);
  };
  function settings(role?: Role) {
    edit(role);
    show('settings');
  }
  async function create(name: string, members: Role[]) {
    const next = await act(
      modal === 'project'
        ? { type: 'project', name }
        : { type: 'meeting', name, members, project: p.id },
    );
    if (!next) return;
    if (modal === 'project') {
      selectProject(next.state.projects[0]!.id);
      open({ room: '' });
    } else open({ room: next.state.projects.find((x) => x.id === p.id)!.rooms[0]!.id });
    close();
  }
  return (
    <NamesContext.Provider value={s.state.names}>
      <div className={'workspace' + (sidebar ? '' : ' no-rail') + (lab ? '' : ' no-lab')}>
        <div className="topbar">
          <div className="brand">
            <button
              className="icon"
              aria-label="切换会话栏"
              aria-expanded={sidebar}
              title="切换会话栏"
              onClick={() => toggleSidebar(!sidebar)}
            >
              <Menu />
            </button>
            <img src="logo.png" alt="" width="32" height="32" />
            Research OS
          </div>
          <button className="search" onClick={() => show('search')}>
            <Search />
            搜索项目中的会话和消息<kbd>Ctrl K</kbd>
          </button>
          <div className="tools">
            <span className="local" title="工作区记录保存在本机">
              <ShieldCheck />
              本地工作区
            </span>
            <button
              className="icon"
              title={dark ? '浅色模式' : '深色模式'}
              aria-label={dark ? '浅色模式' : '深色模式'}
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              className="icon"
              title="团队与客户端"
              aria-label="团队与客户端"
              onClick={() => settings()}
            >
              <Settings2 />
            </button>
            <button
              className="icon"
              title="切换实验面板"
              aria-label="切换实验面板"
              aria-expanded={lab}
              onClick={() => toggleLab(!lab)}
            >
              <PanelRight />
            </button>
          </div>
        </div>
        <aside className="rail" hidden={!sidebar}>
          <div className="project-row">
            <label className="project">
              <FolderClosed />
              <select
                title={p.name}
                aria-label="切换项目"
                value={p.id}
                onChange={(e) => {
                  selectProject(e.target.value);
                  open({ room: '' });
                }}
              >
                {s.state.projects.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
            <button
              className="icon"
              title="新建项目"
              aria-label="新建项目"
              onClick={() => show('project')}
            >
              <Plus />
            </button>
          </div>
          <button className="new-meeting" aria-label="创建会议" onClick={() => show('meeting')}>
            <SquarePen />
            发起会议
          </button>
          <nav aria-label="项目会话">
            <h3 className="section">研究会议</h3>
            {meetings.map((item) => (
              <button
                key={item.id}
                title={item.title}
                aria-pressed={r.id === item.id}
                className="channel"
                onClick={() => open({ room: item.id })}
              >
                <Hash />
                <span>{item.title}</span>
                {s.busy[item.id] && <i />}
              </button>
            ))}
            <div className="section between row">
              <h3>团队私聊</h3>
              <button
                className="icon"
                title="编辑团队"
                aria-label="编辑团队"
                onClick={() => settings()}
              >
                <Pencil />
              </button>
            </div>
            {roles.map((id) => {
              const b = s.state.bindings[id],
                name = s.state.names[id];
              const direct = p.rooms.find((x) => x.members.length === 1 && x.members[0] === id)!;
              return (
                <div key={id} className="peer-row">
                  <button
                    aria-pressed={r.id === direct.id}
                    className="peer"
                    title={name + ' · ' + providers[b.provider]}
                    onClick={() => open({ room: direct.id })}
                  >
                    <span className="presence">
                      <Avatar id={id} />
                      <span
                        className={'dot ' + (s.tools[b.provider] ? 'available' : '')}
                        title={s.tools[b.provider] ? '已找到 CLI，登录未验证' : '未找到 CLI'}
                      />
                    </span>
                    <span className="identity">
                      <b>{name}</b>
                      <small>{providers[b.provider]}</small>
                    </span>
                  </button>
                  <button
                    className="icon rename"
                    aria-label={'修改' + name + '的名称'}
                    title="修改名称"
                    onClick={() => settings(id)}
                  >
                    <Pencil />
                  </button>
                </div>
              );
            })}
          </nav>
          <div className="rail-bottom">
            <button className="config" onClick={() => settings()}>
              <Settings2 />
              团队设置
            </button>
          </div>
        </aside>
        <Chat
          key={r.id}
          s={s}
          r={r}
          jump={jump}
          settings={settings}
          act={act}
          draft={drafts[r.id] || ''}
          onDraft={(text) => write((d) => ({ ...d, [r.id]: text }))}
        />
        <Experiments key={p.id} p={p} act={act} visible={lab} />
        {modal === 'settings' ? (
          <Settings focusRole={editing} s={s} act={act} close={close} />
        ) : modal === 'search' ? (
          <Find
            close={close}
            project={p}
            select={(hit) => {
              open(hit);
              close();
            }}
          />
        ) : (
          modal && <NewItem mode={modal} project={p.name} close={close} submit={create} />
        )}
        {error && (
          <div className="toast" role="alert">
            {error}
            <button aria-label="关闭错误" onClick={() => report('')}>
              <X />
            </button>
          </div>
        )}
      </div>
    </NamesContext.Provider>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
