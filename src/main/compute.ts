import { planSchema, resultSchema, type Plan, type Metrics } from '../shared/contracts';
import type { Invocation } from './process';

// Only a bundled experiment and validated integers cross the execution boundary.
export function experiment(plan: Plan, source: string): Invocation {
  const p = planSchema.parse(plan);
  const params = [p.hops, p.jitter, p.trials, p.seed, p.deadline].map(String);
  const args = ['-I', '-B', '-', ...params];
  const base = { input: source, timeout: 90000 };
  switch (p.target) {
    case 'windows':
      return { ...base, file: 'python', args };
    case 'wsl':
      return {
        ...base,
        file: 'wsl',
        args: ['-d', 'Ubuntu', '--cd', '~', '--exec', 'python3', ...args],
      };
    case 'ssh':
      return {
        ...base,
        file: 'ssh',
        args: [
          '-T',
          '-o',
          'BatchMode=yes',
          '-o',
          'StrictHostKeyChecking=yes',
          '-o',
          'ClearAllForwardings=yes',
          '-o',
          'ForwardAgent=no',
          '-o',
          'ForwardX11=no',
          '-o',
          'ConnectTimeout=10',
          '--',
          p.host,
          'python3',
          ...args,
        ],
      };
  }
}

export function metrics(raw: string, p: Plan): Metrics {
  const parsed = resultSchema.safeParse(parseJson(raw));
  const error = new Error('实验返回的数据与参数不一致。');
  if (!parsed.success) throw error;
  const m = parsed.data;
  let count = 0,
    miss = 0,
    last = 0,
    p95 = 0;
  for (const [delay, n] of m.histogram) {
    if (delay <= last || delay < p.hops || delay > p.hops * (p.jitter + 1)) throw error;
    count += n;
    if (!p95 && count >= Math.ceil(p.trials * 0.95)) p95 = delay;
    if (delay > p.deadline) miss += n;
    last = delay;
  }
  if (count !== p.trials || miss !== m.missed || p95 !== m.p95 || last !== m.maximum) throw error;
  return m;
}
export function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
