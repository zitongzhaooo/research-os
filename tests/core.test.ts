import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initial, project, recover, transition } from '../src/core/workspace';
import { Storage } from '../src/main/storage';
import { Service } from '../src/main/service';
import {
  actionSchema,
  defaultBindings,
  roles,
  defaultPlan,
  defaultNames,
  teamNamesSchema,
} from '../src/shared/contracts';

test('each project has a meeting and three separate private rooms', () => {
  const a = project('a'),
    b = project('b');
  assert.deepEqual(a.rooms[0]?.members, roles);
  assert.deepEqual(
    a.rooms.slice(1).map((r) => r.members),
    roles.map((id) => [id]),
  );
  assert.equal(new Set([...a.rooms, ...b.rooms].map((r) => r.id)).size, 8);
});
test('pending plans require approval, cannot run twice, and allow cancellation', () => {
  const j = initial().projects[0]!.jobs[0]!;
  assert.throws(() => transition(j, 'cancel'));
  transition(j, 'run');
  assert.equal(j.status, 'running');
  assert.throws(() => transition(j, 'run'));
  assert.throws(() => transition(j, 'reject'));
  transition(j, 'cancel');
  assert.equal(j.status, 'cancelled');
  assert.throws(() => transition(j, 'run'));
});
test('a rejected plan cannot execute', () => {
  const j = initial().projects[0]!.jobs[0]!;
  transition(j, 'reject');
  assert.throws(() => transition(j, 'run'));
});
test('restart does not resubmit work whose outcome is unknown', () => {
  const state = initial();
  const j = state.projects[0]!.jobs[0]!;
  transition(j, 'run');
  recover(state);
  assert.equal(j.status, 'interrupted');
  assert.throws(() => transition(j, 'run'));
});
test('notes stay local and are separate from the experiment audit trail', () => {
  const store = new Storage(':memory:');
  const service = new Service(store, '', () => {});
  const p = service.data.projects[0]!,
    r = p.rooms[1]!;
  service.apply({ type: 'note', room: r.id, text: 'private' });
  service.apply({ type: 'propose', project: p.id, plan: defaultPlan });
  const saved = store.read().projects[0]!;
  assert.equal(saved.rooms[1]?.messages[0]?.text, 'private');
  assert.ok(!JSON.stringify(saved.rooms[0]).includes('private'));
  assert.ok(!JSON.stringify(saved.jobs).includes('private'));
  store.close();
});
test('the IPC layer rejects bad or missing confirmations and unsupported methods', () => {
  const req = {
    type: 'ask',
    room: 'test',
    members: ['explorer'],
    text: 'public',
    team: false,
    bindings: defaultBindings,
  };
  for (const confirmPublic of [undefined, false, 1, 'true'])
    assert.equal(actionSchema.safeParse({ ...req, confirmPublic }).success, false);
  assert.ok(actionSchema.safeParse({ ...req, confirmPublic: true }).success);
  assert.ok(!actionSchema.safeParse({ type: 'shell', command: 'test' }).success);
});
test('stale model bindings and members outside the room never dispatch', () => {
  const store = new Storage(':memory:');
  const service = new Service(store, '', () => {});
  const room = service.data.projects[0]!.rooms[1]!;
  const req = {
    type: 'ask',
    text: 'test',
    room: room.id,
    team: false,
    confirmPublic: true,
    bindings: defaultBindings,
  } as const;
  assert.throws(() => service.apply({ ...req, members: ['explorer'] }), /模型已更改/);
  const newBindings = structuredClone(defaultBindings);
  newBindings.coordinator.model = 'different';
  service.apply({ type: 'bindings', bindings: newBindings });
  assert.throws(() => service.apply({ ...req, members: ['coordinator'] }), /模型已更改/);
  assert.equal(room.messages.length, 0);
  store.close();
});
test('meetings have at least two distinct people', () => {
  const valid = (members: string[]) =>
    actionSchema.safeParse({ type: 'meeting', name: 'one', project: 'p', members }).success;
  assert.equal(valid(['coordinator']), false);
  assert.equal(valid(['explorer', 'explorer']), false);
  assert.equal(valid(['engineer', 'explorer']), true);
});

test('alpha.1 workspaces acquire default names without replacing data', () => {
  const store = new Storage(':memory:');
  const old = initial();
  const saved = structuredClone(old.projects);
  Reflect.deleteProperty(old, 'names');
  store.save(old);
  const loaded = store.read();
  assert.deepEqual(loaded.names, defaultNames);
  assert.deepEqual(loaded.projects, saved);
  store.close();
});

test('renaming updates role references across projects, not content, room ids or bindings', () => {
  const store = new Storage(':memory:');
  const core = new Service(store, '', () => {});
  const room = core.data.projects[0]!.rooms[2]!;
  core.apply({ type: 'note', room: room.id, text: '程砚的记录' });
  const names = { coordinator: 'Sage', engineer: '墨白', explorer: 'Jun' };
  core.apply({
    type: 'meeting',
    project: core.data.projects[0]!.id,
    name: '程砚',
    members: ['engineer', 'explorer'],
  });
  core.apply({ type: 'bindings', bindings: defaultBindings, names });
  core.apply({ type: 'project', name: 'next' });
  const loaded = store.read();
  const previous = loaded.projects[1]!;
  assert.equal(previous.rooms[0]!.title, '程砚');
  const direct = previous.rooms.find((r) => r.id === room.id)!;
  assert.equal(direct.title, '墨白');
  assert.equal(direct.messages[0]!.text, '程砚的记录');
  assert.equal(previous.jobs[0]!.plan.owner, 'engineer');
  assert.deepEqual(
    loaded.projects[0]!.rooms.slice(1).map((r) => r.title),
    Object.values(names),
  );
  assert.deepEqual(loaded.names, names);
  assert.deepEqual(loaded.bindings, defaultBindings);
  store.close();
});

test('name edits normalize whitespace and reject blank, duplicate and control-only names', () => {
  const base = { ...defaultNames, coordinator: 'Nova' };
  assert.equal(teamNamesSchema.parse({ ...base, engineer: '   阿蓝  ' }).engineer, '阿蓝');
  for (const name of ['  ', '\u200B', 'a\nb', 'NOVA', 'Ｎｏｖａ', 'a'.repeat(33)]) {
    assert.ok(
      !actionSchema.safeParse({
        type: 'bindings',
        bindings: defaultBindings,
        names: { ...base, engineer: name },
      }).success,
    );
  }
});
