import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consult, consultation, readAnswer } from '../src/main/agents';
import { bindingSchema, defaultBindings as bindings } from '../src/shared/contracts';

test('only standard input carries the question', () => {
  for (const b of Object.values(bindings)) {
    const c = consultation({ ...b, model: 'model-1' }, 'test-private-prompt');
    assert.ok(!c.args.join(' ').includes('test-private-prompt'));
    assert.match(c.input, /test-private-prompt/);
    assert.ok(c.args.includes('model-1'));
    assert.ok(c.args.every((a) => !a.includes('dangerous')));
  }
});
test('model overrides cannot introduce flags', () => {
  for (const model of ['--help', 'a b', '-f', 'x;other'])
    assert.ok(!bindingSchema.safeParse({ model, provider: 'codex' }).success);
});
test('rejected or tool-based CLI results are not accepted as text', () => {
  const ag = bindings.explorer;
  assert.throws(() => readAnswer(ag, '{"event":"result","result":{"status":"ERROR"}}'));
  assert.throws(() =>
    readAnswer(bindings.coordinator, '{"is_error":true,"result":"not a success"}'),
  );
  const event = '{"event":"result","result":{"status":"SUCCESS","response":"ok"}}';
  assert.equal(readAnswer(ag, event), 'ok');
  assert.throws(() => readAnswer(ag, '{"step_update":{"step_type":"tool"}}\n' + event));
  assert.equal(readAnswer(bindings.coordinator, '{"is_error":false,"result":"reply"}'), 'reply');
  assert.throws(() => readAnswer(bindings.engineer, ''));
});
test('two separate briefs reach the same configured CLI, then their lead synthesizes', async () => {
  const calls: string[] = [];
  const result = await consult(
    'engineer',
    bindings.engineer,
    'question',
    true,
    new AbortController().signal,
    () => {},
    async (c) => {
      assert.equal(c.file, 'codex');
      calls.push(c.input);
      return 'reply-' + calls.length;
    },
  );
  assert.equal(calls.length, 3);
  assert.ok(!calls[1]!.includes('reply-1'));
  assert.match(calls[2]!, /reply-1.*reply-2/);
  assert.deepEqual(result, { answer: 'reply-3', drafts: ['reply-1', 'reply-2'] });
});
test('a failed consultation never switches providers', async () => {
  let count = 0;
  await assert.rejects(
    consult(
      'engineer',
      bindings.engineer,
      'question',
      true,
      new AbortController().signal,
      () => {},
      async () => {
        count++;
        throw new Error('unavailable');
      },
    ),
  );
  assert.equal(count, 1);
});

test('the role prompt only uses an alias with explicit permission', async () => {
  for (const [name, shared] of [
    [undefined, false],
    ['阿蓝', true],
  ] as const) {
    await consult(
      'engineer',
      bindings.engineer,
      'question',
      false,
      new AbortController().signal,
      () => {},
      async (c) => {
        assert.equal(c.input.includes('阿蓝'), shared);
        assert.ok(!c.input.includes('程砚'));
        assert.ok(c.input.includes('理论与工程'));
        return 'ok';
      },
      name,
    );
  }
});
