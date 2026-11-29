/** Persist an intent before a remote write; never automatically retry an ambiguous create. */
export async function syncMonitor(lead, check, { client, save, now = () => Date.now() }) {
  if (client.halted) return;
  if (!lead.monitor && check.result === 'failed' && Number.isInteger(check.httpStatus)) {
    lead.monitor = { state: 'creating', requestedAt: new Date(now()).toISOString() };
    await save();
    try {
      const created = await client.createMonitor(lead.website, `PromptHall ${lead.normalizedHost}`);
      if (!Number.isSafeInteger(created?.id) || created.id < 0) throw new Error('Missing monitor ID');
      lead.monitor = { state: 'active', id: created.id, status: 'unknown', polledAt: null };
      await save();
    } catch {
      lead.monitor = { state: 'creation_outcome_unknown', requestedAt: lead.monitor.requestedAt };
      await save();
      return;
    }
  }
  if (lead.monitor?.state !== 'active') return;
  try {
    const result = await client.getMonitor(lead.monitor.id);
    if (Number(result.id) !== lead.monitor.id) throw new Error('Monitor ID mismatch');
    lead.monitor.status = result.status;
    lead.monitor.polledAt = new Date(now()).toISOString();
    // The provider response does not establish when its last actual probe ran.
    lead.monitor.lastProbeFreshness = 'unknown';
    if (typeof client.getResponseTimeActivity === 'function') {
      try { lead.monitor.responseTimeActivity = await client.getResponseTimeActivity(lead.monitor.id, {now:now()}); }
      catch { lead.monitor.responseTimeActivity = {latestSampleAt:null,recentSample:null,note:'Response-time data unavailable; probe freshness is unknown.'}; }
    }
  } catch {
    lead.monitor.status = 'unknown';
    lead.monitor.polledAt = new Date(now()).toISOString();
    lead.monitor.lastProbeFreshness = 'unknown';
  }
  await save();
}
