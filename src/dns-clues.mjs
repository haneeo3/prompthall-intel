import dns from 'node:dns/promises';
import ipaddr from 'ipaddr.js';
import { safeUrl, publicAddress } from './network.mjs';

async function bounded(fn) {
  let timer;
  try {
    return await Promise.race([fn(), new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(new Error('DNS timeout'),{code:'TIMEOUT'})),4000);})]);
  } finally { clearTimeout(timer); }
}
async function query(fn) {
  try { return {state:'ok',value:await bounded(fn)}; }
  catch (error) { return {state: error.code === 'ENOTFOUND' || error.code === 'ENODATA' ? 'no_records' : 'unknown',value:[]}; }
}
export async function getDnsClues(url, { resolver = dns } = {}) {
  const u=safeUrl(url);const host=u.hostname.startsWith('[')?u.hostname.slice(1,-1):u.hostname;
  if (ipaddr.isValid(host)) return {status:'literal_ip',addresses:[host],nameservers:[],mailExchangers:[],notes:'The URL uses an IP address, not a domain.'};
  const [v4,v6]=await Promise.all([query(()=>resolver.resolve4(host)),query(()=>resolver.resolve6(host))]);
  const addresses=[...v4.value,...v6.value];
  if (addresses.some(a=>!publicAddress(a))) return {status:'restricted',addresses:[],nameservers:[],mailExchangers:[],notes:'One or more DNS addresses are not public; details withheld.'};
  if (!addresses.length) return {status: v4.state==='no_records' && v6.state==='no_records' ? 'no_address_records' : 'unknown',addresses:[],nameservers:[],mailExchangers:[],notes:'A lookup does not establish the cause or domain ownership.'};
  const [ns,mx]=await Promise.all([query(()=>resolver.resolveNs(host)),query(()=>resolver.resolveMx(host))]);
  return {status:'resolved',addresses,nameservers:ns.value,mailExchangers:mx.value,notes:'Records apply to the queried host; missing NS or MX records do not prove a configuration problem.'};
}
