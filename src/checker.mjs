import { fetchPublicPage } from './network.mjs';
import { profilePage } from './profile.mjs';
import { enrichContacts } from './contact-pages.mjs';
import { assessCertificate } from './certificate.mjs';

const DEFINITE_ERRORS = [
  ['DATABASE_ERROR', /error establishing a database connection|SQLSTATE\[[\w]+\]/i],
  ['SUSPENDED', /account (?:has been )?suspended|bandwidth limit exceeded/i],
  ['MEMORY_ERROR', /allowed memory size of [0-9]+ bytes exhausted|out of memory/i],
  ['PHP_FATAL', /fatal error:[ ]*(?:uncaught|allowed memory size|maximum execution time)/i],
  ['UPSTREAM_ERROR', /502 bad gateway|504 gateway time.?out|upstream connect error/i],
  ['STORAGE_ERROR', /no space left on device|disk quota exceeded/i],
  ['MAINTENANCE', /briefly unavailable for scheduled maintenance/i],
  ['ERROR_PAGE', /<title>\s*(?:404|500|502|503|504)(?:\s|:|-|<)|<h1[^>]*>\s*(?:404|500|502|503|504)\b/i],
  ['DIRECTORY_LISTING', /<title>\s*index of\s+\//i],
];

export function classifyPage(page) {
  const status = page.status;
  if (page.reason) return { result: 'inconclusive', errorCode: page.reason };
  if ([401, 403, 429].includes(status)) return { result: 'inconclusive', errorCode: `HTTP_${status}` };
  if (/checking your browser|verify you are human|captcha|cf-chl-/i.test(page.body)) return { result: 'inconclusive', errorCode: 'ACCESS_CHALLENGE' };
  const visible = page.body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [code, pattern] of DEFINITE_ERRORS) {
    if (status === 200 && visible.length > 1200 && code !== 'DIRECTORY_LISTING') continue;
    const target = ['ERROR_PAGE','DIRECTORY_LISTING'].includes(code) ? page.body : visible;
    const match = target.match(pattern);
    if (match) return { result: 'failed', errorCode: code, evidenceMarker: match[0].replace(/<[^>]*>/g,' ').trim().slice(0,150) };
  }
  if (status === 200 && visible.length <= 1200) {
    const parked=visible.match(/this domain (?:is )?(?:for sale|parked)|domain (?:has )?expired/i);
    if (parked) return {result:'inconclusive',errorCode:'PARKED_OR_LAPSED',evidenceMarker:parked[0]};
    const builder=visible.match(/this site (?:has not been published|is not connected to a domain)|domain is not connected to (?:a )?(?:wix|squarespace|webflow) site/i);
    if (builder) return {result:'inconclusive',errorCode:'BUILDER_NOT_CONNECTED',evidenceMarker:builder[0]};
  }
  if (status >= 500 || status === 404 || status === 410) return { result: 'failed', errorCode: `HTTP_${status}` };
  if (status < 200 || status >= 400) return { result: 'inconclusive', errorCode: `HTTP_${status}` };
  if (visible.length < 30) return { result: 'inconclusive', errorCode: 'INSUFFICIENT_CONTENT' };
  return { result: 'up', errorCode: null };
}

/** One recorded check, retrying definite failures once. */
export async function checkSite(url, { fetchPage = fetchPublicPage, now = () => Date.now(), inspectContactPages = true } = {}) {
  const start = now();
  let last;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fetched = await fetchPage(url);
      let safeFinalUrl = null;
      if (fetched.finalUrl) { const u = new URL(fetched.finalUrl); u.search = ''; u.hash = ''; safeFinalUrl = u.href; }
      const page = { ...fetched, finalUrl: safeFinalUrl };
      const verdict = classifyPage(page);
      last = { ...verdict, httpStatus: page.status ?? null, finalUrl: page.finalUrl ?? null, tls: page.tls ?? null, profile: verdict.result === 'up' ? profilePage(page, url) : { clues: [], contacts: [] } };
      if (verdict.result === 'up' && inspectContactPages) {
        const enriched = await enrichContacts(page, url, last.profile, {fetchPage, classify:classifyPage, extract:profilePage});
        if (enriched.blockedOrigin) last.rateLimitedOrigin=enriched.blockedOrigin;
      }
    } catch (e) {
      const code = typeof e.code === 'string' ? e.code : 'NETWORK_ERROR';
      const failures = ['ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET', 'CERT_HAS_EXPIRED', 'ERR_TLS_CERT_ALTNAME_INVALID', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'CERT_NOT_YET_VALID', 'CERT_UNTRUSTED', 'SELF_SIGNED_CERT_IN_CHAIN'];
      last = { result: failures.includes(code) ? 'failed' : 'inconclusive', errorCode: code, httpStatus: null, finalUrl: null };
    }
    if (last.result !== 'failed') break;
    if (attempt === 0) await new Promise(r => setTimeout(r, 1500));
  }
  // One failed attempt followed by a successful retry is up; it is not stored as failed.
  const checkedAt = now();
  let certificate = null;
  try { if (new URL(url).protocol === 'https:') certificate = assessCertificate(last.tls, last.errorCode, checkedAt); } catch { /* Invalid URLs remain inconclusive. */ }
  return { checkedAt: new Date(checkedAt).toISOString(), ...last, certificate, responseMs: Math.max(0, checkedAt - start) };
}
