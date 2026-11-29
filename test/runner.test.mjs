import test from 'node:test';
import assert from 'node:assert/strict';
import { runDue, isDue, summarize, INTERVAL_MS } from '../src/runner.mjs';

test('runs due leads once and saves each check', async () => {
  const now=Date.parse('2026-01-02T00:00:00Z');
  const data={leads:[{id:'a',website:'https://example.com/'},{id:'b',website:'https://example.org/',closed:true}],checks:[]};
  let saves=0;
  const options={collectDns:async()=>({status:'unknown'}),collectRegistration:async()=>({status:'unknown'}),now:()=>now,checker:async()=>({result:'up',checkedAt:new Date(now).toISOString()}),onUpdate:async()=>{saves++}};
  assert.equal(await runDue(data,options),1);
  assert.equal(await runDue(data,options),0);
  assert.equal(saves,5); assert.equal(data.checks.length,1);
  assert.equal(isDue(data,data.leads[0],now+INTERVAL_MS-1),false);
  assert.equal(isDue(data,data.leads[0],now+INTERVAL_MS),true);
  assert.equal(summarize(data,data.leads[0]).scanner.state,'up');
});
test('pauses a lead after a rate limit across later runs', async () => {
  const data={leads:[{id:'a',website:'https://example.com/'}],checks:[]};let count=0;
  const opts={now:()=>Date.parse('2026-01-02T00:00:00Z'),checker:async()=>{count++;return {result:'inconclusive',errorCode:'HTTP_429',checkedAt:'2026-01-02T00:00:00Z'}}};
  await runDue(data,opts); await runDue(data,opts);
  assert.equal(count,1);assert.equal(data.leads[0].pausedReason,'RATE_LIMITED'); assert.deepEqual(data.blockedOrigins,['https://example.com']);
});
