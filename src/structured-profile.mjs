const BUSINESS_TYPES = new Set(['Organization','LocalBusiness','RealEstateAgent','ProfessionalService','Store','Restaurant','Dentist','MedicalBusiness','Hotel','AccountingService','LegalService']);
function clean(value) {
  if (typeof value !== 'string') return null;
  const s=value.trim().replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ');
  return s && s.length<=240 && !/[<>]/.test(s) ? s : null;
}
function list(value) { return Array.isArray(value) ? value : [value]; }
export function extractStructuredProfile(html, sourceUrl) {
  const clues=[],contacts=[];
  const add=(kind,value)=>{value=clean(value);if(value&&!contacts.some(c=>c.kind===kind&&c.value.toLowerCase()===value.toLowerCase())&&contacts.length<30)contacts.push({kind,value,sourceUrl});};
  const scripts=html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi);
  for (const match of scripts) {
    if(match[1].length>32768)continue;
    let parsed;try{parsed=JSON.parse(match[1]);}catch{continue;}
    const pending=list(parsed);let steps=0;
    while(pending.length && steps++<100){
      const node=pending.shift();if(!node||typeof node!=='object'||Array.isArray(node))continue;
      if(Array.isArray(node['@graph'])) pending.push(...node['@graph']);
      if(node.mainEntity)pending.push(...list(node.mainEntity));
      const types=list(node['@type']).filter(x=>typeof x==='string').map(x=>x.split('/').at(-1));
      if(!types.some(t=>BUSINESS_TYPES.has(t)))continue;
      const name=clean(node.name);if(name)clues.push({type:'business_name',value:name,confidence:'likely',sourceUrl,meaning:'Public structured data; ownership not verified.'});
      for(const email of list(node.email)){const v=clean(email);if(v&&v.includes('@'))add('email',v.replace(/^mailto:/i,''));}
      for(const tel of list(node.telephone)){const v=clean(tel);if(v&&/[0-9]/.test(v))add('phone',v.replace(/^tel:/i,''));}
      const a=node.address;
      if(typeof a==='string')add('address',a);
      else if(a&&typeof a==='object')add('address',[a.streetAddress,a.addressLocality,a.addressRegion,a.postalCode,a.addressCountry].map(clean).filter(Boolean).join(', '));
    }
  }
  const visible=html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,' ').replace(/<!--([\s\S]*?)-->/g,' ').replace(/<[^>]+>/g,' ');
  for(const match of visible.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi))add('email',match[0]);
  for(const m of html.matchAll(/<a\b[^>]*href\s*=\s*["'](https?:\/\/[^"']+)["']/gi)) {
    try{const u=new URL(m[1].replace(/&amp;/g,'&'));const h=u.hostname.toLowerCase().replace(/^www\./,'');
      if(h==='wa.me' && /^\/[0-9]{6,20}\/?$/.test(u.pathname))add('whatsapp',u.pathname.replaceAll('/',''));
      else if(['facebook.com','instagram.com','linkedin.com'].some(d=>h===d||h.endsWith('.'+d)))add('social',u.origin+u.pathname);
    }catch{/* Ignore malformed links. */}
  }
  const formCount=(html.match(/<form\b/gi)||[]).length;
  if(formCount)clues.push({type:'form_present',value:String(formCount),confidence:'confirmed',sourceUrl,meaning:'Form present only; functionality was not tested.'});
  return {clues,contacts};
}
