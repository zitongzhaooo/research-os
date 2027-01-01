import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { experiment, metrics } from '../src/main/compute';
import { execute } from '../src/main/process';
import { defaultPlan, planSchema } from '../src/shared/contracts';

test('reject invalid targets, unsafe hosts, fractional or excessive input', () => {
  for (const part of [
    { hops: 0 },
    { jitter: -1 },
    { seed: 2.4 },
    { trials: 100001 },
    { target: 'unknown' },
    { host: 'lab' },
  ])
    assert.equal(planSchema.safeParse({ ...defaultPlan, ...part }).success, false);
  for (const host of ['', '-o', 'a@b', 'x y', 'x;cat', 'x/y', 'x\n'])
    assert.equal(planSchema.safeParse({ ...defaultPlan, target: 'ssh', host }).success, false);
});
test('SSH sends only the bundled script and bounded numeric parameters', () => {
  const spec = experiment({ ...defaultPlan, target: 'ssh', host: 'lab-01' }, 'trusted');
  assert.equal(spec.file, 'ssh');
  assert.ok(spec.args.includes('BatchMode=yes'));
  assert.ok(spec.args.includes('StrictHostKeyChecking=yes'));
  assert.deepEqual(spec.args.slice(-10), [
    'lab-01',
    'python3',
    '-I',
    '-B',
    '-',
    '5',
    '3',
    '10000',
    '42',
    '15',
  ]);
  assert.equal(spec.input, 'trusted');
});
test('inconsistent distributions cannot be accepted as valid results', () => {
  const m = {
    version: 1,
    python: '3.12',
    maximum: 18,
    p95: 15,
    missed: 500,
    histogram: [
      [15, 9500],
      [18, 500],
    ],
  };
  assert.deepEqual(metrics(JSON.stringify(m), defaultPlan), m);
  for (const patch of [
    { maximum: 17 },
    { p95: 18 },
    { missed: 0 },
    { histogram: [[1, 10000]] },
    {
      histogram: [
        [15, 9500],
        [15, 500],
      ],
    },
  ])
    assert.throws(() => metrics(JSON.stringify({ ...m, ...patch }), defaultPlan));
  assert.throws(() => metrics('not JSON', defaultPlan));
});
test('a local Python run has a deterministic known result at a boundary', async () => {
  const p = { ...defaultPlan, jitter: 0, deadline: 5, trials: 20 };
  const spec = experiment(p, readFileSync('experiments/latency.py', 'utf8'));
  const result = metrics(await execute(spec, new AbortController().signal), p);
  assert.deepEqual(result.histogram, [[5, 20]]);
  assert.equal(result.missed, 0);
});
test('a missing executable fails without retrying elsewhere', async () => {
  await assert.rejects(
    execute(
      { file: 'researchos-missing-binary', args: [], timeout: 1000, input: '' },
      new AbortController().signal,
    ),
    /PATH/,
  );
});
test('process timeout terminates a waiting worker', async () => {
  await assert.rejects(
    execute(
      { file: 'python', args: ['-I', '-c', 'import time; time.sleep(8)'], timeout: 250, input: '' },
      new AbortController().signal,
    ),
    /超时/,
  );
});
