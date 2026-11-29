import test from 'node:test';import assert from 'node:assert/strict';import {sendHeartbeat} from '../src/heartbeat.mjs';
test('sends heartbeat only to the expected provider host',async()=>{
  let called=0;const fake=async(u,o)=>{called++;assert.equal(o.redirect,'error');return {ok:true}};
  assert.deepEqual(await sendHeartbeat('https://heartbeat.uptimerobot.com/private-token',{fetchImpl:fake}),{sent:true});
  await assert.rejects(sendHeartbeat('https://evil.example/private-token',{fetchImpl:fake}));assert.equal(called,1);
});
test('heartbeat failure does not reveal secret URL',async()=>{
  await assert.rejects(sendHeartbeat('https://heartbeat.uptimerobot.com/secret-token',{fetchImpl:async()=>{throw Error('secret-token')}}),{message:'Heartbeat request failed'});
});
