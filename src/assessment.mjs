const VALID_RESULTS = new Set(['up', 'failed', 'inconclusive']);
const VALID_EXTERNAL = new Set(['up', 'down', 'unknown']);
const DAY_MS = 24 * 60 * 60 * 1000;

/** Assess only recorded scanner results. A failed streak must span 24 hours. */
export function assessScanner(checks) {
  if (!Array.isArray(checks)) throw new TypeError('checks must be an array');
  const ordered = checks.map((check) => {
    if (!check || !VALID_RESULTS.has(check.result)) throw new TypeError('invalid check result');
    const time = Date.parse(check.checkedAt);
    if (!Number.isFinite(time)) throw new TypeError('invalid check timestamp');
    return { ...check, time };
  }).sort ( (a, b) => a.time - b.time );

  if (!ordered.length) return { state: 'unknown', failedChecks: 0, observedSince: null };
  const latest = ordered.at(-1);
  if (latest.result !== 'failed') {
    return { state: latest.result === 'up' ? 'up' : 'inconclusive', failedChecks: 0, observedSince: null };
  }
  let first = ordered.length - 1;
  while (first > 0 && ordered[first - 1].result === 'failed') first--;
  const failedChecks = ordered.length - first;
  const observedSince = new Date(ordered[first].time).toISOString();
  const confirmed = failedChecks >= 4 && latest.time - ordered[first].time >= DAY_MS;
  return { state: confirmed ? 'confirmed_down' : 'suspected_down', failedChecks, observedSince };
}

/** External status corroborates an observation; it cannot establish its cause. */
export function compareSources(scanner, externalStatus) {
  if (!scanner || !['unknown', 'up', 'inconclusive', 'suspected_down', 'confirmed_down'].includes(scanner.state)) {
    throw new TypeError('invalid scanner assessment');
  }
  if (!VALID_EXTERNAL.has(externalStatus)) throw new TypeError('invalid external status');
  if (externalStatus === 'unknown' || ['unknown', 'inconclusive'].includes(scanner.state)) return 'inconclusive';
  if (scanner.state === 'up') return externalStatus === 'up' ? 'agree_up' : 'disagree';
  if (externalStatus === 'up') return 'disagree';
  return scanner.state === 'confirmed_down' ? 'corroborated_down' : 'pending_scanner_confirmation';
}
