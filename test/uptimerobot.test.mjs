import test from 'node:test';
import assert from 'node:assert/strict';
import { UptimeRobotClient, normalizeMonitorStatus } from '../src/uptimerobot.mjs';

test('only definite provider states are normalized', () => {
  assert.equal(normalizeMonitorStatus('UP'),'up');
  assert.equal(normalizeMonitorStatus('DOWN'),'down');
  for (const s of ['LOOKS_DOWN','STARTED','PAUSED',null]) assert.equal(normalizeMonitorStatus(s),'unknown');
});
test('creates monitor through documented endpoint without exposing key', async () => {
  let call; const client = new UptimeRobotClient({apiKey:'secret', fetchImpl:async (url,options) => { call={url,options}; return {ok:true,status:201,json:async()=>({id:123})}; }});
  assert.deepEqual(await client.createMonitor('https://example.com'),{id:123});
  assert.equal(call.url,'https://api.uptimerobot.com/v3/monitors');
  assert.equal(call.options.headers.Authorization,'Bearer secret');
  assert.deepEqual(JSON.parse(call.options.body), {friendlyName:'PromptHall prospect',type:'HTTP',url:'https://example.com/',interval:10800,timeout:30});
});
test('gets status and leaves uncertain status unknown', async () => {
  const client=new UptimeRobotClient({apiKey:'secret',fetchImpl:async()=>({ok:true,status:200,json:async()=>({id:12,status:'LOOKS_DOWN'})})});
  assert.equal((await client.getMonitor(12)).status,'unknown');
});
test('provider errors never expose response or credentials', async () => {
  const client=new UptimeRobotClient({apiKey:'secret',fetchImpl:async()=>({ok:false,status:429})});
  await assert.rejects(client.getMonitor(1), {message:'UptimeRobot API returned HTTP 429'});
  await assert.rejects(client.getMonitor('1/evil'), TypeError);
});
test('reports timestamped response-time activity without asserting latest probe',async()=>{
  const client=new UptimeRobotClient({apiKey:'secret',minIntervalMs:0,fetchImpl:async(url)=>({ok:true,status:200,json:async()=>({time_series:[{timestamp:'2026-11-24T19:00:00Z',value:300},{timestamp:'bad',value:10}]})})});
  const activity=await client.getResponseTimeActivity(12,{now:Date.parse('2026-11-24T20:00:00Z')});
  assert.equal(activity.latestSampleAt,'2026-11-24T19:00:00.000Z');assert.equal(activity.recentSample,true);assert.match(activity.note,/not proof/);
});
test('halts later provider requests after a rate limit',async()=>{
  let calls=0;const client=new UptimeRobotClient({apiKey:'secret',minIntervalMs:0,fetchImpl:async()=>{calls++;return {ok:false,status:429}}});
  await assert.rejects(client.getMonitor(1));await assert.rejects(client.getMonitor(2),/paused/);assert.equal(calls,1);
});
