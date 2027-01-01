import { z } from 'zod';

export const people = {
  coordinator: {
    name: '林序',
    title: '科研统筹',
    duty: '明确研究目标、拆分任务、组织工程和验收，保留未解决的分歧。',
    specialists: ['任务规划', '验收审查'],
  },
  engineer: {
    name: '程砚',
    title: '理论与工程',
    duty: '负责理论推导、算法、实现和实验验证，区分证明、反例和经验结果。',
    specialists: ['独立推导', '反例搜索'],
  },
  explorer: {
    name: '顾远',
    title: '探索与评议',
    duty: '独立提出替代建模与跨学科思路，检查假设并改进表达。',
    specialists: ['替代建模', '同行评议'],
  },
} as const;
export const providers = { claude: 'Claude Code', codex: 'Codex', agy: 'Antigravity' } as const;
export const targets = { windows: '本机 Windows', wsl: '本机 WSL2', ssh: '远程 SSH' } as const;
export const roleSchema = z.enum(['coordinator', 'engineer', 'explorer']);
export const providerSchema = z.enum(['claude', 'codex', 'agy']);
export const targetSchema = z.enum(['windows', 'wsl', 'ssh']);
export type Role = z.infer<typeof roleSchema>;
export type Provider = z.infer<typeof providerSchema>;
export type Target = z.infer<typeof targetSchema>;
export const roles = roleSchema.options;
export type TeamNames = Record<Role, string>;
export const defaultNames: TeamNames = {
  coordinator: people.coordinator.name,
  engineer: people.engineer.name,
  explorer: people.explorer.name,
};
const displayName = z
  .string()
  .trim()
  .normalize()
  .max(32, '名称最多 32 个字符。')
  .regex(/[^\p{C}\p{Z}\p{M}]/u, '请填写同事的名称。')
  .regex(/^[^\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]*$/u, '请使用单行名称。');
export const teamNamesSchema = z
  .record(roleSchema, displayName)
  .refine(
    (names) =>
      new Set(roles.map((id) => names[id].normalize('NFKC').toLowerCase())).size === roles.length,
    '请为每位同事设置不同的名称。',
  );
export const bindingSchema = z.object({
  provider: providerSchema,
  model: z
    .string()
    .trim()
    .max(100)
    .regex(/^(?:[a-zA-Z0-9][a-zA-Z0-9_./:@+-]*)?$/),
});
export type Binding = z.infer<typeof bindingSchema>;
export const defaultBindings: Record<Role, Binding> = {
  coordinator: { provider: 'claude', model: '' },
  engineer: { provider: 'codex', model: '' },
  explorer: { provider: 'agy', model: '' },
};
const alias = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,62}$/);
export const planSchema = z
  .object({
    owner: roleSchema,
    target: targetSchema,
    host: z.union([alias, z.literal('')]),
    hops: z.int().min(1).max(32),
    jitter: z.int().min(0).max(20),
    trials: z.int().min(1).max(100000),
    seed: z.int().min(0).max(2147483647),
    deadline: z.int().min(1).max(10000),
  })
  .refine((p) => (p.target === 'ssh' ? !!p.host : p.host === ''));
export type Plan = z.infer<typeof planSchema>;
export const defaultPlan: Plan = {
  owner: 'engineer',
  target: 'windows',
  host: '',
  hops: 5,
  jitter: 3,
  trials: 10000,
  seed: 42,
  deadline: 15,
};
export const resultSchema = z.object({
  version: z.literal(1),
  python: z.string().max(40),
  maximum: z.int().positive(),
  p95: z.int().positive(),
  missed: z.int().nonnegative(),
  histogram: z
    .array(z.tuple([z.int().positive(), z.int().positive()]))
    .min(1)
    .max(700),
});
export type Metrics = z.infer<typeof resultSchema>;
export type Job = {
  id: string;
  plan: Plan;
  created: number;
  status: 'pending' | 'running' | 'done' | 'rejected' | 'cancelled' | 'failed' | 'interrupted';
  result?: Metrics;
  error?: string;
};
export type Message = {
  id: string;
  author: Role | 'user';
  text: string;
  time: number;
  kind: 'note' | 'question' | 'answer' | 'error' | 'example';
  binding?: Binding;
  team?: string[];
};
export type Room = { id: string; title: string; members: Role[]; messages: Message[] };
export type Project = { id: string; name: string; rooms: Room[]; jobs: Job[] };
export type Workspace = {
  version: 1;
  names: TeamNames;
  bindings: Record<Role, Binding>;
  projects: Project[];
};
export type Situation = {
  state: Workspace;
  tools: Record<Provider, boolean>;
  busy: Record<string, { role: Role; status: string }[]>;
  launchers: Provider[];
};
const name = z.string().trim().min(1).max(48);
const id = z.string().min(1).max(64);
const members = z
  .array(roleSchema)
  .min(1)
  .max(3)
  .refine((list) => new Set(list).size === list.length);
const text = z.string().trim().min(1).max(8000);
export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('project'), name }),
  z.object({
    type: z.literal('meeting'),
    project: id,
    name,
    members: members.refine((list) => list.length >= 2),
  }),
  z.object({
    type: z.literal('bindings'),
    bindings: z.record(roleSchema, bindingSchema),
    names: teamNamesSchema.optional(),
  }),
  z.object({ type: z.literal('note'), room: id, text }),
  z.object({
    type: z.literal('ask'),
    room: id,
    text,
    members,
    team: z.boolean(),
    confirmPublic: z.literal(true),
    shareNames: z.boolean().optional(),
    bindings: z.record(roleSchema, bindingSchema),
  }),
  z.object({ type: z.literal('stop'), room: id }),
  z.object({ type: z.literal('propose'), project: id, plan: planSchema }),
  z.object({ type: z.literal('job'), id, decision: z.enum(['run', 'reject', 'cancel']) }),
  z.object({ type: z.literal('export'), id }),
  z.object({ type: z.literal('client'), provider: providerSchema, choose: z.boolean() }),
  z.object({ type: z.literal('refresh') }),
]);
export type Action = z.infer<typeof actionSchema>;
export interface Bridge {
  snapshot: () => Promise<Situation>;
  act: (request: Action) => Promise<Situation>;
  onChange: (fn: (s: Situation) => void) => () => void;
}
