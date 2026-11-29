import test from 'node:test';import assert from 'node:assert/strict';
import {withHostedState,databaseConfig} from '../src/hosted.mjs';
function fake(locked=false) {
  const calls=[];const stored={version:1,leads:[],checks:[]};
  return {calls,stored,query:async(q,args)=>{
    calls.push(q);
    if(q.startsWith('select pg_try_')) return {rows:[{acquired:!locked}]};
    if(q.startsWith('select data'))return {rows:[{data:stored}]};
    if(q.startsWith('update '))return {rowCount:1};
    return {rows:[]};
  }};
}
test('locks, persists and unlocks the hosted state',async()=>{
  const db=fake();await withHostedState(db,async(data,save)=>{data.leads.push({id:'a'});await save();});
  assert.equal(db.stored.leads.length,1);assert.ok(db.calls.some(x=>x.startsWith('update ')));assert.ok(db.calls.at(-1).includes('pg_advisory_unlock'));
});
test('refuses overlapping runs without modifying state',async()=>{
  const db=fake(true);await assert.rejects(withHostedState(db,async()=>{}),{code:'RUN_LOCKED'});assert.equal(db.calls.length,1);
});
test('unlocks on failure and does not replace missing state',async()=>{
  const db=fake();await assert.rejects(withHostedState(db,async()=>{throw Error('failure')}));assert.ok(db.calls.at(-1).includes('pg_advisory_unlock'));
  const broken={query:async(q)=>q.startsWith('select pg_try_')?{rows:[{acquired:true}]}:{rows:[]}};await assert.rejects(withHostedState(broken,async()=>{}),{code:'INVALID_STATE'});
});
test('forces verified TLS and removes URL TLS overrides',()=>{
  const c=databaseConfig('postgresql://user:password@db.example.com/db?sslmode=no-verify');assert.equal(c.ssl.rejectUnauthorized,true);assert.equal(c.connectionString.includes('sslmode'),false);assert.throws(()=>databaseConfig('https://example.com'));
});
