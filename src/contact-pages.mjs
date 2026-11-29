import { safeUrl } from './network.mjs';
const PATHS = new Set(['/contact','/contact-us','/contact.html','/contact-us.html','/about','/about-us']);
/** Only links already present on the homepage; never forms or guessed paths. */
export function contactPageLinks(html, pageUrl) {
  if (!pageUrl) return [];
  let origin; try { origin=safeUrl(pageUrl).origin; } catch { return []; }
  const urls=[];
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["']/gi)) {
    try {
      const u=safeUrl(new URL(m[1].replace(/&amp;/g,'&'),pageUrl).href);
      if(u.origin!==origin || u.search)continue;
      const path=u.pathname.toLowerCase().replace(/\/$/,'')||'/';
      if(PATHS.has(path) && !urls.includes(u.href))urls.push(u.href);
      if(urls.length===2)break;
    } catch { /* Unsafe, unsupported or malformed link. */ }
  }
  return urls;
}

/** Fetch no more than two selected pages; caller supplies the normal safe fetcher. */
export async function enrichContacts(page, originalUrl, profile, { fetchPage, classify, extract }) {
  for (const url of contactPageLinks(page.body, page.finalUrl)) {
    let response;
    try { response=await fetchPage(url); }
    catch (e) { if(e?.code==='RATE_LIMITED')return {profile,blockedOrigin:new URL(url).origin}; break; }
    if(response.status===429||response.reason==='RATE_LIMITED')return {profile,blockedOrigin:new URL(response.finalUrl||url).origin};
    const verdict=classify(response);
    if(verdict.result==='inconclusive' && ['HTTP_401','HTTP_403','ACCESS_CHALLENGE','ROBOTS_DENIED','ROBOTS_UNKNOWN'].includes(verdict.errorCode))break;
    if(verdict.result!=='up')continue;
    const source=new URL(response.finalUrl||url);source.search='';source.hash='';
    const extra=extract({...response,finalUrl:source.href},originalUrl);
    for(const clue of extra.clues) if(!profile.clues.some(c=>c.type===clue.type&&c.value===clue.value&&c.sourceUrl===clue.sourceUrl))profile.clues.push(clue);
    for(const contact of extra.contacts) if(!profile.contacts.some(c=>c.kind===contact.kind&&c.value.toLowerCase()===contact.value.toLowerCase()))profile.contacts.push(contact);
  }
  return {profile,blockedOrigin:null};
}
