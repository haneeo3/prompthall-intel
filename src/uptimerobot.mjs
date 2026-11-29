import { safeUrl } from './network.mjs';

const BASE = 'https://api.uptimerobot.com/v3';
export function normalizeMonitorStatus(status) {
  if (status === 'UP') return 'up';
  if (status === 'DOWN') return 'down';
  return 'unknown';
}

export class UptimeRobotClient {
  constructor({ apiKey, fetchImpl = globalThis.fetch, minIntervalMs = 7500 } = {}) {
    if (!apiKey || typeof apiKey !== 'string') throw new Error('UPTIMEROBOT_API_KEY is required');
    this.apiKey = apiKey;
    this.fetch = fetchImpl;
    this.minIntervalMs = minIntervalMs;
    this.lastRequestAt = 0;
    this.gate = Promise.resolve();
    this.halted = false;
  }
  async request(method, path, body) {
    const turn = this.gate.catch(() => {}).then(async () => {
      if (this.halted) throw new Error("UptimeRobot requests paused after HTTP 429");
      const wait = Math.max(0, this.minIntervalMs - (Date.now() - this.lastRequestAt));
      if (wait) await new Promise(resolve => setTimeout(resolve, wait));
      if (this.halted) throw new Error("UptimeRobot requests paused after HTTP 429");
      this.lastRequestAt = Date.now();
    });
    this.gate = turn; await turn;
    let response;
    try {
      response = await this.fetch(BASE + path, {
        method,
        headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json', 'x-uptimerobot-client': 'prompthall-intel-scanner', 'x-uptimerobot-command': method.toLowerCase() },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(15000),
        redirect: 'error'
      });
    } catch { throw new Error('UptimeRobot request failed or timed out; outcome may be unknown'); }
    if (!response.ok) { if (response.status === 429) this.halted = true; throw new Error(`UptimeRobot API returned HTTP ${response.status}`); }
    if (response.status === 204) return null;
    try { return await response.json(); } catch { throw new Error('UptimeRobot API returned invalid JSON'); }
  }
  async createMonitor(url, friendlyName = 'PromptHall prospect') {
    const target = safeUrl(url);
    return this.request('POST', '/monitors', { friendlyName, type: 'HTTP', url: target.href, interval: 10800, timeout: 30 });
  }
  async getMonitor(id) {
    if (!/^\d+$/.test(String(id))) throw new TypeError('Invalid monitor ID');
    const data = await this.request('GET', `/monitors/${id}`);
    return { id: data?.id ?? null, status: normalizeMonitorStatus(data?.status), observedAt: new Date().toISOString() };
  }
  async getResponseTimeActivity(id, { now = Date.now(), maxAgeMs = 10800000 } = {}) {
    if (!/^[0-9]+$/.test(String(id))) throw new TypeError('Invalid monitor ID');
    const data = await this.request('GET', `/monitors/${id}/stats/response-time?includeTimeSeries=true`);
    const points = Array.isArray(data?.time_series) ? data.time_series : [];
    const stamps = points.filter(p => Number.isFinite(p?.value) && p.value >= 0).map(p => Date.parse(p.timestamp)).filter(t => Number.isFinite(t) && t <= now).sort((a,b)=>b-a);
    const latest = stamps[0];
    return { latestSampleAt: latest === undefined ? null : new Date(latest).toISOString(), recentSample: latest === undefined ? null : now - latest <= maxAgeMs, note: 'A response-time data point is not proof of the latest probe or a fresh outage verdict.' };
  }
  async deleteMonitor(id) {
    if (!/^\d+$/.test(String(id))) throw new TypeError('Invalid monitor ID');
    return this.request('DELETE', `/monitors/${id}`);
  }
}
