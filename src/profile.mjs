import { extractStructuredProfile } from './structured-profile.mjs';

/** Extract only clues in the response already fetched; no additional requests. */
export function profilePage(page, originalUrl) {
  const clues=[]; const contacts=[];
  let sameHost=false;
  try { const clean=h=>h.toLowerCase().replace(/^www\./,''); sameHost=clean(new URL(page.finalUrl).hostname)===clean(new URL(originalUrl).hostname); } catch { return {clues,contacts}; }
  if (!sameHost) return {clues,contacts};
  const html=page.body || '';
  const headers=page.headers || {};
  if (typeof headers.server === 'string') clues.push({type:'server_header',value:headers.server.slice(0,200),confidence:'confirmed',sourceUrl:page.finalUrl,meaning:'Self-reported response header'});
  if (typeof headers['x-powered-by'] === 'string') clues.push({type:'powered_by_header',value:headers['x-powered-by'].slice(0,200),confidence:'confirmed',sourceUrl:page.finalUrl,meaning:'Self-reported response header'});
  const systems=[['WordPress',/wp-content\/|wp-includes\//i],['Shopify',/cdn\.shopify\.com|shopify-section/i],['Wix',/static\.wixstatic\.com/i],['Squarespace',/static\.squarespace\.com/i],['Webflow',/assets\.website-files\.com|webflow\.com/i]];
  for (const [value,pattern] of systems) if (pattern.test(html)) clues.push({type:'technology',value,confidence:'likely',sourceUrl:page.finalUrl,meaning:'HTML marker; not a diagnosis'});
  const patterns=[['email',/href\s*=\s*["']mailto:([^"'?#\s]+)[^"']*["']/gi],['phone',/href\s*=\s*["']tel:([^"'?#\s]+)[^"']*["']/gi]];
  for (const [kind,pattern] of patterns) for (const match of html.matchAll(pattern)) {
    let value; try { value=decodeURIComponent(match[1]); } catch { continue; }
    if (value.length>200 || /[<>\r\n]/.test(value)) continue;
    if (!contacts.some(c=>c.kind===kind && c.value===value)) contacts.push({kind,value,sourceUrl:page.finalUrl});
  }
  const extra=extractStructuredProfile(html,page.finalUrl);
  clues.push(...extra.clues);
  for(const c of extra.contacts) if(!contacts.some(v=>v.kind===c.kind&&v.value.toLowerCase()===c.value.toLowerCase()))contacts.push(c);
  return {clues,contacts};
}
