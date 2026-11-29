import { getDomain } from 'tldts';
import { safeUrl, fetchPublicPage } from './network.mjs';
const BOOTSTRAP = 'https://data.iana.org/rdap/dns.json';
let cached = null;
function unknown(reason, now, blockedOrigin = null) { return {status:'unknown',reason,observedAt:new Date(now()).toISOString(),blockedOrigin}; }
function rateLimit(page) { return page?.reason === 'RATE_LIMITED' || page?.status === 429; }
function limitOrigin(page, fallback) { try { return new URL(page.finalUrl || fallback).origin; } catch { return null; } }
export async function getRegistration(url, { fetchPage = fetchPublicPage, now = () => Date.now(), useCache = true } = {}) {
  const website = safeUrl(url);
  const domain = getDomain(website.hostname, { allowPrivateDomains: true });
  if (!domain || domain.length > 253) return unknown('domain_not_supported', now);
  let services;
  if (useCache && cached && now() - cached.at < 86400000) services = cached.services;
  else {
    let page; try { page=await fetchPage(BOOTSTRAP); } catch { return unknown('bootstrap_unavailable', now); }
    if(rateLimit(page))return unknown('rate_limited',now,limitOrigin(page,BOOTSTRAP));
    if(page.reason || page.status !== 200) return unknown('bootstrap_unavailable',now);
    try { services = JSON.parse(page.body).services; if (!Array.isArray(services)) throw Error(); }
    catch { return unknown('invalid_bootstrap', now); }
    if(useCache)cached={at:now(),services};
  }
  const tld=domain.split('.').at(-1).toLowerCase();
  const entry=services.find(item=>Array.isArray(item) && Array.isArray(item[0]) && item[0].includes(tld));
  const base=entry?.[1]?.find(x=>typeof x==='string' && x.startsWith('https://'));
  if(!base)return unknown('tld_not_supported',now);
  let target;try { target=safeUrl(new URL('domain/'+encodeURIComponent(domain),base.endsWith('/')?base:base+'/')).href; }
  catch {return unknown('invalid_registry_url',now);}
  let page;try{page=await fetchPage(target);}catch{return unknown('registry_unavailable',now);}
  if(rateLimit(page))return unknown('rate_limited',now,limitOrigin(page,target));
  if(page.reason||page.status!==200)return unknown('registry_unavailable',now);
  let body;try{body=JSON.parse(page.body);}catch{return unknown('invalid_registry_response',now);}
  const expiry=Array.isArray(body.events)?body.events.find(e=>e?.eventAction==='expiration' && Number.isFinite(Date.parse(e.eventDate)))?.eventDate:null;
  const entity=Array.isArray(body.entities)?body.entities.find(e=>Array.isArray(e?.roles)&&e.roles.includes('registrar')):null;
  const vcard=Array.isArray(entity?.vcardArray?.[1])?entity.vcardArray[1]:[];
  const name=vcard.find(item=>Array.isArray(item)&&item[0]==='fn'&&typeof item[3]==='string')?.[3];
  const statuses=Array.isArray(body.status)?body.status.filter(x=>typeof x==='string'&&x.length<100).slice(0,30):[];
  return {status:'observed',domain,registryStatus:statuses,expiresAt:expiry?new Date(expiry).toISOString():null,registrar:name?name.slice(0,200):null,observedAt:new Date(now()).toISOString(),sourceUrl:target,notes:'Registry data is a public clue, not proof of ownership or the cause of an outage.'};
}
