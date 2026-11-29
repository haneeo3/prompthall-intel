import { checkSite } from './checker.mjs';
import { addCheck } from './store.mjs';
import { assessScanner } from './assessment.mjs';
import { blockOrigin } from './network.mjs';
import { getDnsClues } from './dns-clues.mjs';
import { getRegistration } from './registration.mjs';
export const INTERVAL_MS = 3 * 60 * 60 * 1000;
export function isDue(data, lead, now = Date.now()) {
  const last = data.checks.filter(c => c.leadId === lead.id).map(c => Date.parse(c.checkedAt)).filter(Number.isFinite).sort((a,b) => b-a)[0];
  return last === undefined || now - last >= INTERVAL_MS;
}
export async function runDue(data, { checker = checkSite, collectDns = getDnsClues, collectRegistration = getRegistration, now = () => Date.now(), onUpdate = async () => {}, afterCheck = async () => {} } = {}) {
  data.blockedOrigins ||= [];
  for (const origin of data.blockedOrigins) blockOrigin(origin);
  data.lastRunStartedAt = new Date(now()).toISOString();
  await onUpdate(data);
  let processed = 0;
  for (const lead of data.leads) {
    if (lead.closed || lead.pausedReason || !isDue(data, lead, now())) continue;
    const hasContacts = data.checks.some(c => c.leadId === lead.id && c.profile?.contacts?.length);
    const result = await checker(lead.website, { inspectContactPages: !hasContacts });
    if (result.result !== 'inconclusive') {
      try { result.dns = await collectDns(lead.website); }
      catch { result.dns = { status: 'unknown', addresses: [], nameservers: [], mailExchangers: [], notes: 'DNS lookup was unavailable.' }; }
      const old = [...data.checks].reverse().find(c => c.leadId === lead.id && c.registration)?.registration;
      const age = old ? now() - Date.parse(old.observedAt) : Infinity;
      if (age >= 0 && age < 86400000) result.registration = old;
      else { try { result.registration = await collectRegistration(lead.website); } catch { result.registration = {status:'unknown',reason:'lookup_failed',observedAt:new Date(now()).toISOString()}; } }
      if (result.registration?.blockedOrigin && !data.blockedOrigins.includes(result.registration.blockedOrigin)) {
        blockOrigin(result.registration.blockedOrigin); data.blockedOrigins.push(result.registration.blockedOrigin);
      }
    }
    if (result.rateLimitedOrigin) {
      blockOrigin(result.rateLimitedOrigin);
      if (!data.blockedOrigins.includes(result.rateLimitedOrigin)) data.blockedOrigins.push(result.rateLimitedOrigin);
      lead.pausedReason = 'RATE_LIMITED';
    }
    addCheck(data, lead.id, result);
    if (result.errorCode === 'RATE_LIMITED' || result.errorCode === 'HTTP_429') {
      lead.pausedReason = 'RATE_LIMITED';
      const origin = new URL(result.finalUrl || lead.website).origin;
      if (!data.blockedOrigins.includes(origin)) data.blockedOrigins.push(origin);
      blockOrigin(origin);
    }
    processed++;
    await onUpdate(data);
    await afterCheck(lead, result);
  }
  data.lastRunFinishedAt = new Date(now()).toISOString();
  await onUpdate(data);
  return processed;
}
export function summarize(data, lead) {
  const checks = data.checks.filter(c => c.leadId === lead.id);
  return { id: lead.id, website: lead.website, checksMade: checks.length, checksFailed: checks.filter(c => c.result === 'failed').length, scanner: assessScanner(checks), monitor: lead.monitor || null };
}
