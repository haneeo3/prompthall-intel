import test from 'node:test';
import assert from 'node:assert/strict';
import { assessScanner, compareSources } from '../src/assessment.mjs';

const check = (hour, result = 'failed') => ({ checkedAt: new Date(Date.UTC(2026, 0, 1, hour)).toISOString(), result });

test('four failures over nine hours remain suspected', () => {
  assert.equal(assessScanner([check(0), check(3), check(6), check(9)]).state, 'suspected_down');
});
test('at least four failures spanning 24 hours confirm scanner observation', () => {
  const result = assessScanner([check(0), check(8), check(16), check(24)]);
  assert.equal(result.state, 'confirmed_down');
  assert.equal(result.failedChecks, 4);
  assert.equal(result.observedSince, '2026-01-01T00:00:00.000Z');
});
test('eight three-hour failures do not yet span 24 hours', () => {
  assert.equal(assessScanner([0, 3, 6, 9, 12, 15, 18, 21].map(h => check(h))).state, 'suspected_down');
});
test('nine three-hour failures span 24 hours', () => {
  assert.equal(assessScanner([0, 3, 6, 9, 12, 15, 18, 21, 24].map(h => check(h))).state, 'confirmed_down');
});
test('up and inconclusive break a failure streak', () => {
  for (const result of ['up', 'inconclusive']) {
    const assessment = assessScanner([check(0), check(6, result), check(12), check(18), check(24)]);
    assert.equal(assessment.state, 'suspected_down');
    assert.equal(assessment.failedChecks, 3);
  }
});
test('latest inconclusive does not confirm outage', () => {
  assert.equal(assessScanner([check(0), check(8), check(16), check(24), check(30, 'inconclusive')]).state, 'inconclusive');
});
test('recovery is up and external disagreement is explicit', () => {
  assert.equal(compareSources(assessScanner([check(0), check(24, 'up')]), 'down'), 'disagree');
});
test('external down alone cannot confirm scanner observation', () => {
  assert.equal(compareSources(assessScanner([check(0)]), 'down'), 'pending_scanner_confirmation');
  assert.equal(compareSources(assessScanner([]), 'down'), 'inconclusive');
});
test('confirmed scanner and external down are corroborated', () => {
  assert.equal(compareSources(assessScanner([check(0), check(8), check(16), check(24)]), 'down'), 'corroborated_down');
});
test('unknown external status cannot corroborate', () => {
  assert.equal(compareSources(assessScanner([check(0), check(8), check(16), check(24)]), 'unknown'), 'inconclusive');
});
test('checks are ordered by timestamp rather than input position', () => {
  assert.equal(assessScanner([check(24), check(0), check(16), check(8)]).state, 'confirmed_down');
});
test('malformed inputs fail closed', () => {
  assert.throws(() => assessScanner([{ checkedAt: 'bad', result: 'failed' }]));
  assert.throws(() => assessScanner([{ checkedAt: check(0).checkedAt, result: 'down' }]));
  assert.throws(() => compareSources({ state: 'up' }, 'failed'));
});
