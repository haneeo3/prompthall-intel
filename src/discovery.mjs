import { safeUrl } from './network.mjs';
const EXCLUDED=['facebook.com','instagram.com','linkedin.com','youtube.com','tiktok.com','twitter.com','x.com','yelp.com','yellowpages.com','google.com','wikipedia.org'];
export function candidatesFromResults(results) {
  const seen=new Set(); const candidates=[];
  for (const result of results) {
    try {
      const parsed=new URL(result.url); parsed.search=''; parsed.hash=''; const u=safeUrl(parsed.href); const host=u.hostname.toLowerCase().replace(/^www\./,'');
      if (EXCLUDED.some(d=>host===d||host.endsWith('.'+d))||seen.has(host)) continue;
      seen.add(host);
      candidates.push({website:u.origin+'/',title:typeof result.title==='string'?result.title.slice(0,200):null,sourceUrl:u.origin+u.pathname});
    } catch { /* Skip invalid or unsafe results. */ }
  }
  return candidates;
}
export async function searchCandidates(query,{apiKey,fetchImpl=globalThis.fetch}={}) {
  if (typeof query!=='string'||!query.trim()||query.length>500) throw new Error('Provide a search query');
  if (!apiKey) throw new Error('EXA_API_KEY is required');
  let response;
  try {response=await fetchImpl('https://api.exa.ai/search',{method:'POST',headers:{'x-api-key':apiKey,'Content-Type':'application/json'},body:JSON.stringify({query:query.trim(),numResults:10}),signal:AbortSignal.timeout(15000),redirect:'error'});}
  catch {throw new Error('Exa request failed or timed out');}
  if (!response.ok) throw new Error(`Exa API returned HTTP ${response.status}`);
  let data;try{data=await response.json();}catch{throw new Error('Exa returned invalid JSON');}
  if(!Array.isArray(data.results))throw new Error('Exa returned no results list');
  return candidatesFromResults(data.results);
}
