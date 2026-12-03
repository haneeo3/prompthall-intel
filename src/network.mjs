import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import ipaddr from 'ipaddr.js';
import robotsParser from 'robots-parser';

export const USER_AGENT = 'PromptHallIntelBot/1.0';
const LIMIT = 512 * 1024;
const TIMEOUT = 10000;
const BLOCKED = new Set();
export function blockOrigin(input) { BLOCKED.add(safeUrl(input).origin); }
const LAST = new Map();
const QUEUES = new Map();

export function publicAddress(address) {
  try {
    let ip = ipaddr.parse(address);
    if (ip.kind() === 'ipv6' && ip.isIPv4MappedAddress()) ip = ip.toIPv4Address();
    return ip.range() === 'unicast';
  } catch { return false; }
}

export function safeUrl(input) {
  const u = new URL(input);
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.search || (u.port && u.port !== (u.protocol === 'https:' ? '443' : '80'))) throw Object.assign(new Error('Unsupported URL'), { code: 'UNSAFE_URL' });
  if (u.hostname === 'localhost' || u.hostname.endsWith('.localhost') || u.hostname.endsWith('.local')) throw Object.assign(new Error('Local hostname'), { code: 'UNSAFE_URL' });
  const literal = u.hostname.startsWith('[') ? u.hostname.slice(1, -1) : u.hostname;
  if (ipaddr.isValid(literal) && !publicAddress(literal)) throw Object.assign(new Error('Non-public address'), { code: 'UNSAFE_ADDRESS' });
  let decoded = u.pathname;
  try { for (let i = 0; i < 3; i++) { const next = decodeURIComponent(decoded); if (next === decoded) break; decoded = next; } } catch { throw Object.assign(new Error('Invalid path'), { code: 'UNSAFE_URL' }); }
  decoded = decoded.toLowerCase();
  if (/[%][0-9a-f][0-9a-f]/i.test(decoded) || decoded.includes(String.fromCharCode(92)) || decoded.includes(String.fromCharCode(0))) throw Object.assign(new Error('Ambiguous path'), { code: 'UNSAFE_URL' });
  if (decoded.split('/').some(part => ['wp-admin', 'wp-login.php', 'admin', 'login', 'backup', 'backups', 'phpinfo.php', '.env', 'debug'].includes(part.split(';')[0].replace(/[. ]+$/, '')))) throw Object.assign(new Error('Restricted path'), { code: 'UNSAFE_URL' });
  u.hash = '';
  return u;
}

async function spaced(origin, fn) {
  const prev = QUEUES.get(origin) || Promise.resolve();
  const current = prev.catch(() => {}).then(async () => {
    if (BLOCKED.has(origin)) throw Object.assign(new Error('Origin rate-limited'), { code: 'RATE_LIMITED' });
    const delay = Math.max(0, 1500 - (Date.now() - (LAST.get(origin) || 0)));
    if (delay) await new Promise(r => setTimeout(r, delay));
    LAST.set(origin, Date.now());
    const res = await fn();
    if (res.status === 429) BLOCKED.add(origin);
    return res;
  });
  QUEUES.set(origin, current);
  return current;
}

async function resolvePublic(hostname) {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (ipaddr.isValid(host)) {
    if (!publicAddress(host)) throw Object.assign(new Error('Address is not public'), { code: 'UNSAFE_ADDRESS' });
    return [{ address: host, family: ipaddr.parse(host).kind() === 'ipv6' ? 6 : 4 }];
  }
  const addresses = await Promise.race([
    dns.lookup(host, { all: true, verbatim: true }),
    new Promise((_, reject) => { const t = setTimeout(() => reject(Object.assign(new Error('DNS timeout'), { code: 'ETIMEDOUT' })), TIMEOUT); t.unref(); })
  ]);
  if (!addresses.length || addresses.some(a => !publicAddress(a.address))) throw Object.assign(new Error('Host has non-public addresses'), { code: 'UNSAFE_ADDRESS' });
  return addresses;
}

async function requestOnce(input) {
  const u = safeUrl(input);
  if (BLOCKED.has(u.origin)) throw Object.assign(new Error('Origin rate-limited'), { code: 'RATE_LIMITED' });
  const addresses = await resolvePublic(u.hostname);
  return spaced(u.origin, () => new Promise((resolve, reject) => {
    const lib = u.protocol === 'https:' ? https : http;
    const selected = addresses[0];
    const request = lib.request(u, {
      method: 'GET', agent: false, headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1' },
      lookup: (_hostname, options, cb) => options?.all ? cb(null, [selected]) : cb(null, selected.address, selected.family)
    }, response => {
      let tls = null;
      if (u.protocol === 'https:' && typeof response.socket?.getPeerCertificate === 'function') {
        try { const cert = response.socket.getPeerCertificate();
          if (cert?.valid_from && cert?.valid_to) tls = { validFrom: cert.valid_from, validTo: cert.valid_to, chainAuthorized: Boolean(response.socket.authorized) };
        } catch { tls = null; }
      }
      const chunks = []; let bytes = 0;
      response.on('data', chunk => {
        bytes += chunk.length;
        if (bytes > LIMIT) { request.destroy(Object.assign(new Error('Response too large'), { code: 'SIZE_LIMIT' })); return; }
        chunks.push(chunk);
      });
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks).toString('utf8'), tls }));
      response.on('error', reject);
    });
    const timer = setTimeout(() => request.destroy(Object.assign(new Error('Request timed out'), { code: 'ETIMEDOUT' })), TIMEOUT);
    request.on('close', () => clearTimeout(timer));
    request.on('error', reject);
    request.end();
  }));
}

const REDIRECT_STATUSES = [301, 302, 303, 307, 308];

/**
 * Fetch robots.txt, following up to 5 redirects, but only to /robots.txt on the same site
 * (http/https and www/non-www variants). Every hop is revalidated by safeUrl and by the
 * transport (public addresses only, per-origin spacing). In every other case the last
 * redirect response is returned and the caller records ROBOTS_UNKNOWN.
 */
async function fetchRobots(robotUrl, transport) {
  const siteOf = host => host.toLowerCase().replace(/^www[.]/, '');
  const seen = new Set();
  let url = new URL(robotUrl);
  let res;
  for (let hop = 0; hop <= 5; hop++) {
    seen.add(url.href);
    res = await transport(url.href);
    if (!REDIRECT_STATUSES.includes(res.status)) return res;
    const location = res.headers && res.headers.location;
    if (!location) return res;
    let next;
    try { next = safeUrl(new URL(location, url).href); } catch { return res; }
    if (next.pathname !== '/robots.txt' || siteOf(next.hostname) !== siteOf(url.hostname) || seen.has(next.href)) return res;
    url = next;
  }
  return res;
}

/** GET a public page after checking robots.txt for each redirect origin. */
export async function fetchPublicPage(input, { transport = requestOnce } = {}) {
  let current = safeUrl(input);
  const visited = new Set();
  for (let i = 0; i <= 5; i++) {
    if (visited.has(current.href)) throw Object.assign(new Error('Redirect loop'), { code: 'REDIRECT_LOOP' });
    visited.add(current.href);
    const robotUrl = new URL('/robots.txt', current.origin).href;
    const robots = await fetchRobots(robotUrl, transport);
    if (robots.status === 429) return { status: 429, headers: {}, body: '', finalUrl: current.href, reason: 'RATE_LIMITED' };
    if (robots.status !== 404 && robots.status !== 410) {
      if (robots.status !== 200) return { status: robots.status, headers: {}, body: '', finalUrl: current.href, reason: 'ROBOTS_UNKNOWN' };
      if (!robotsParser(robotUrl, robots.body).isAllowed(current.href, USER_AGENT)) return { status: null, headers: {}, body: '', finalUrl: current.href, reason: 'ROBOTS_DENIED' };
    }
    const page = await transport(current.href);
    if ([301, 302, 303, 307, 308].includes(page.status)) {
      if (!page.headers.location) return { ...page, finalUrl: current.href, reason: 'REDIRECT_WITHOUT_LOCATION' };
      const next = safeUrl(new URL(page.headers.location, current).href);
      const normalizeHost = host => host.toLowerCase().replace(/^www[.]/, '');
      if (normalizeHost(next.hostname) !== normalizeHost(current.hostname)) return { status: page.status, headers: {}, body: '', finalUrl: next.href, reason: 'CROSS_HOST_REDIRECT' };
      current = next;
      continue;
    }
    return { ...page, finalUrl: current.href };
  }
  throw Object.assign(new Error('Too many redirects'), { code: 'REDIRECT_LIMIT' });
}