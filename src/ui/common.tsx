import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import {
  defaultNames,
  type TeamNames,
  type Bridge,
  type Role,
  type Action,
  type Situation,
} from '../shared/contracts';
import { Portrait } from './portrait';
declare global {
  interface Window {
    research: Bridge;
  }
}
export const NamesContext = createContext<TeamNames>(defaultNames);
export const useNames = () => useContext(NamesContext);
export type Act = (action: Action) => Promise<Situation | undefined>;
export function Modal({
  title,
  children,
  close,
  variant,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  variant?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLInputElement>('input[data-focus]')?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog className={variant} ref={ref} aria-label={title} onCancel={close}>
      <header>
        <h2>{title}</h2>
        <button className="icon" onClick={close} aria-label="关闭">
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Avatar({ id }: { id: Role }) {
  const names = useNames();
  return (
    <span className={'avatar ' + id} title={names[id]} aria-hidden>
      <Portrait id={id} />
    </span>
  );
}
export function time(t: number) {
  return new Date(t).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
