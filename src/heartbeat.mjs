/** The heartbeat URL is a secret. Never print it or follow redirects. */
export async function sendHeartbeat(input, { fetchImpl=globalThis.fetch } = {}) {
  if(!input)return {sent:false};
  let url;try{url=new URL(input);}catch{throw new Error('Invalid heartbeat configuration');}
  if(url.protocol!=='https:'||url.hostname!=='heartbeat.uptimerobot.com'||url.username||url.password||url.port)throw new Error('Invalid heartbeat configuration');
  let response;try{response=await fetchImpl(url.href,{method:'GET',redirect:'error',signal:AbortSignal.timeout(10000)});}catch{throw new Error('Heartbeat request failed');}
  if(!response.ok)throw new Error(`Heartbeat returned HTTP ${response.status}`);
  return {sent:true};
}
