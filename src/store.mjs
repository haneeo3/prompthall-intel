import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { safeUrl } from './network.mjs';

export const DEFAULT_PATH = 'data/scanner.json';
export function normalizedHost(url) { return safeUrl(url).hostname.toLowerCase().replace(/^www\./, ''); }
export async function loadStore(file = DEFAULT_PATH) {
  try {
    const data = JSON.parse(await fs.readFile(file, 'utf8'));
    if (data.version !== 1 || !Array.isArray(data.leads) || !Array.isArray(data.checks)) throw new Error('Invalid scanner data file');
    return data;
  } catch (error) {
    if (error.code === 'ENOENT') return { version: 1, leads: [], checks: [] };
    throw error;
  }
}
export async function saveStore(data, file = DEFAULT_PATH) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temp, JSON.stringify(data, null, 2), { mode: 0o600, flag: 'wx' });
    await fs.rename(temp, file);
  } catch (error) { await fs.rm(temp, { force: true }); throw error; }
}
export function addLead(data, input) {
  const parsed = safeUrl(input);
  // A business site is checked at its homepage, not arbitrary sensitive paths.
  if (parsed.pathname !== '/' || parsed.search) throw new Error('Use a homepage URL without a path or query');
  const host = normalizedHost(parsed.href);
  const existing = data.leads.find(l => l.normalizedHost === host);
  if (existing) return { lead: existing, created: false };
  const lead = { id: randomUUID(), website: parsed.href, normalizedHost: host, createdAt: new Date().toISOString(), doNotContact: false, monitor: null };
  data.leads.push(lead);
  return { lead, created: true };
}
export function addCheck(data, leadId, result) {
  if (!data.leads.some(l => l.id === leadId)) throw new Error('Unknown lead');
  data.checks.push({ id: randomUUID(), leadId, ...result });
}
