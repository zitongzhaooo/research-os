import { spawn } from 'node:child_process';
import { statSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, isAbsolute, join } from 'node:path';

export type Invocation = { file: string; args: string[]; input: string; timeout: number };
export function executable(name: string) {
  const binary = process.platform === 'win32' ? name + '.exe' : name;
  for (const dir of (process.env.PATH || '').split(delimiter)) {
    if (!isAbsolute(dir)) continue;
    const path = join(dir, binary);
    if (statSync(path, { throwIfNoEntry: false })?.isFile()) return path;
  }
  return undefined;
}

// Deliberately omit API keys, proxy credentials and the parent Electron environment.
function environment() {
  const allow =
    /^(path|systemroot|windir|home|userprofile|homedrive|homepath|username|user|localappdata|appdata|programdata|programfiles|programfiles\(x86\)|comspec|pathext|lang|lc_all|temp|tmp|tmpdir)$/i;
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => allow.test(key)));
}
export async function execute(call: Invocation, signal: AbortSignal) {
  const file = executable(call.file);
  if (!file) throw new Error('未找到 ' + call.file + ' 可执行文件，请检查 PATH。');
  const cwd = await mkdtemp(join(tmpdir(), 'research-os-'));
  try {
    signal.throwIfAborted();
    return await new Promise<string>((resolve, reject) => {
      const child = spawn(file, call.args, {
        cwd,
        env: environment(),
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      const chunks: Buffer[] = [];
      let bytes = 0;
      let reason = '';
      const stop = (message: string) => {
        if (reason) return;
        reason = message;
        child.kill();
        child.stdout.destroy();
        child.stderr.destroy();
        child.stdin.destroy();
      };
      const timer = setTimeout(() => stop('运行超时，已停止等待。'), call.timeout);
      const abort = () => stop('已停止等待。');
      signal.addEventListener('abort', abort, { once: true });
      child.stdout.on('data', (data: Buffer) => {
        bytes += data.length;
        if (bytes > 2_000_000) stop('输出过大，已停止。');
        else chunks.push(data);
      });
      child.stderr.resume();
      child.stdin.on('error', () => {
        /* a child can exit before reading */
      });
      child.on('error', () => {
        reason = '进程启动失败，请检查安装和权限。';
      });
      child.once('close', (code) => {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
        if (reason || code !== 0)
          reject(
            new Error(
              reason || call.file + ' 退出码 ' + code + '，请在终端检查版本、登录或执行环境。',
            ),
          );
        else resolve(Buffer.concat(chunks).toString('utf8').trim());
      });
      child.stdin.end(call.input, 'utf8');
    });
  } finally {
    await rm(cwd, { recursive: true, force: true, maxRetries: 2 }).catch(() => undefined);
  }
}
