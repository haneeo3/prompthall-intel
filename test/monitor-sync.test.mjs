import test from 'node:test';
import assert from 'node:assert/strict';
import { syncMonitor } from '../src/monitor-sync.mjs';

test('creates a monitor once, stores id and treats freshness as unknown',async()=>{
  const lead={website:'https://example.com/',normalizedHost:'example.com',monitor:null}; let created=0,saves=0;
  const client={createMonitor:async()=>{created++;return {id:42}},getMonitor:async()=>({id:42,status:'down'})};
  const opts={client,save:async()=>{saves++}};
  await syncMonitor(lead,{result:'failed',httpStatus:500},opts);
  await syncMonitor(lead,{result:'failed',httpStatus:500},opts);
  assert.equal(created,1); assert.equal(lead.monitor.status,'down'); assert.equal(lead.monitor.lastProbeFreshness,'unknown'); assert.equal(saves,4);
});
test('does not retry an ambiguous create or monitor an inconclusive site',async()=>{
  const lead={website:'https://example.com/',normalizedHost:'example.com',monitor:null}; let count=0;
  const opts={client:{createMonitor:async()=>{count++;throw Error('timeout')}},save:async()=>{}};
  await syncMonitor(lead,{result:'inconclusive',httpStatus:403},opts);
  await syncMonitor(lead,{result:'failed',httpStatus:500},opts);
  await syncMonitor(lead,{result:'failed',httpStatus:500},opts);
  assert.equal(count,1);assert.equal(lead.monitor.state,'creation_outcome_unknown');
});
