import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import dns from 'node:dns/promises';
import http from 'node:http';
import { fetchPublicPage, blockOrigin } from '../src/network.mjs';

test('rejects mixed public and private DNS answers before making a request',async t=>{
  t.mock.method(dns,'lookup',async()=>[{address:'8.8.8.8',family:4},{address:'127.0.0.1',family:4}]);
  let requests=0;t.mock.method(http,'request',()=>{requests++;throw Error('should not request')});
  await assert.rejects(fetchPublicPage('http://mixed.example/'),{code:'UNSAFE_ADDRESS'});assert.equal(requests,0);
});
test('pins each HTTP connection to its already-validated DNS address',async t=>{
  let lookups=0;const pinned=[];
  t.mock.method(dns,'lookup',async()=>{lookups++;return [{address:'8.8.8.8',family:4}]});
  t.mock.method(http,'request',(url,opts,onResponse)=>{
    const request=new EventEmitter();request.destroy=(error)=>request.emit('error',error);
    request.end=()=>opts.lookup(url.hostname,{},(error,address,family)=>{
      assert.ifError(error);pinned.push({address,family});
      const response=new EventEmitter();response.statusCode=url.pathname==='/robots.txt'?404:200;response.headers={};
      onResponse(response);process.nextTick(()=>{response.emit('data',Buffer.from('This is a normal test response.'));response.emit('end');request.emit('close');});
    });return request;
  });
  const r=await fetchPublicPage('http://pinning.example/');assert.equal(r.status,200);
  assert.deepEqual(pinned,[{address:'8.8.8.8',family:4},{address:'8.8.8.8',family:4}]);assert.equal(lookups,2);
});
test('a blocked origin is rejected before DNS lookup',async t=>{
  let lookups=0;t.mock.method(dns,'lookup',async()=>{lookups++;return []});blockOrigin('https://blocked.example/');
  await assert.rejects(fetchPublicPage('https://blocked.example/'),{code:'RATE_LIMITED'});assert.equal(lookups,0);
});
