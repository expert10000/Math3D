import test from 'node:test';
import assert from 'node:assert/strict';
import { planQueue } from './plan-queue.mjs';

const repository = 'expert10000/Math3D';
const repo = { full_name: repository };
const current = 'a'.repeat(40);
const old = 'b'.repeat(40);
const leading = { number: 206, state: 'open', head: { repo, ref: 'leading', sha: current }, base: { repo, ref: 'main' } };
const stacked = { number: 209, state: 'open', head: { repo, ref: 'stacked', sha: 'c'.repeat(40) }, base: { repo, ref: 'leading' } };
const queued = { id: 1, workflow_id: 3, name: 'Gallery Quality', event: 'pull_request',
  status: 'queued', head_repository: repo, head_branch: 'leading', head_sha: old, pull_requests: [{ number: 206 }] };
const replacement = { ...queued, id: 2, head_sha: current };
const audit = (runs, pullRequests = [leading, stacked]) => planQueue({ repository, pullRequests, runs });

test('only obsolete queued revision, with current same-workflow replacement', () => {
  assert.deepEqual(audit([queued, replacement]).obsoleteQueued, [{
    pr: 206, workflow: 'Gallery Quality', runId: 1, obsoleteHead: old,
    currentHead: current, replacementRunId: 2,
  }]);
});
test('current SHA is never cancelled', () => assert.equal(audit([replacement]).obsoleteQueued.length, 0));
test('absence of replacement, or wrong workflow, is not actionable', () => {
  assert.equal(audit([queued]).obsoleteQueued.length, 0);
  assert.equal(audit([queued, { ...replacement, workflow_id: 4 }]).obsoleteQueued.length, 0);
});
test('running and completed older runs are not actionable', () => {
  for (const status of ['in_progress', 'completed']) {
    assert.equal(audit([{ ...queued, status }, replacement]).obsoleteQueued.length, 0);
  }
});
test('manual, push, schedule and unknown events are protected', () => {
  for (const event of ['workflow_dispatch', 'push', 'schedule', undefined]) {
    assert.equal(audit([{ ...queued, event }, replacement]).obsoleteQueued.length, 0);
  }
});
test('missing or ambiguous PR association is protected', () => {
  for (const pull_requests of [undefined, [], [{ number: 209 }], [{ number: 206 }, { number: 209 }]]) {
    assert.equal(audit([{ ...queued, pull_requests }, replacement]).obsoleteQueued.length, 0);
  }
});
test('fork, different branch and closed PR are protected', () => {
  assert.equal(audit([{ ...queued, head_repository: { full_name: 'other/Math3D' } }, replacement]).obsoleteQueued.length, 0);
  assert.equal(audit([{ ...queued, head_branch: 'elsewhere' }, replacement]).obsoleteQueued.length, 0);
  assert.equal(audit([queued, replacement], [{ ...leading, state: 'closed' }]).obsoleteQueued.length, 0);
});
test('failed or cancelled replacement is not actionable', () => {
  for (const conclusion of ['failure', 'cancelled', 'skipped', 'timed_out']) {
    assert.equal(audit([queued, { ...replacement, status: 'completed', conclusion }]).obsoleteQueued.length, 0);
  }
});
test('successful replacement is sufficient', () => assert.equal(
  audit([queued, { ...replacement, status: 'completed', conclusion: 'success' }]).obsoleteQueued.length, 1));
test('dependency roots first, never authorize stacked or draft merges', () => {
  const draft = { ...leading, number: 220, draft: true, head: { ...leading.head, ref: 'draft' } };
  const unknownBase = { ...stacked, number: 221, base: { repo, ref: 'not-in-snapshot' }, head: { ...stacked.head, ref: 'unknown' } };
  const p = audit([], [stacked, leading, draft, unknownBase]).priorities;
  assert.deepEqual(p.map(x => [x.pr, x.parent, x.priority]), [
    [206, null, 'leading'], [209, 206, 'blocked'], [220, null, 'blocked'], [221, null, 'blocked'],
  ]);
});
test('invalid SHA or invalid input fail closed', () => {
  assert.equal(audit([{ ...queued, head_sha: 'abcdef' }, replacement]).obsoleteQueued.length, 0);
  assert.throws(() => planQueue({ repository }), TypeError);
});
