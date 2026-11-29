import test from 'node:test';import assert from 'node:assert/strict';
import {getDnsClues} from '../src/dns-clues.mjs';
const none=async()=>{throw Object.assign(new Error('none'),{code:'ENODATA'})};
test('collects public DNS records without inferring cause',async()=>{
  const resolver={resolve4:async()=>['8.8.8.8'],resolve6:none,resolveNs:async()=>['ns.example.com'],resolveMx:async()=>[{exchange:'mail.example.com',priority:10}]};
  const r=await getDnsClues('https://example.com/',{resolver});assert.equal(r.status,'resolved');assert.deepEqual(r.addresses,['8.8.8.8']);assert.equal(r.mailExchangers.length,1);
});
test('withholds private addresses and skips further DNS queries',async()=>{
  let further=0;const resolver={resolve4:async()=>['10.0.0.1'],resolve6:none,resolveNs:async()=>{further++},resolveMx:async()=>{further++}};
  const r=await getDnsClues('https://example.com/',{resolver});assert.equal(r.status,'restricted');assert.equal(further,0);assert.deepEqual(r.addresses,[]);
});
test('lookup failure is unknown rather than a diagnosis',async()=>{
  const resolver={resolve4:async()=>{throw Error('timeout')},resolve6:none};
  assert.equal((await getDnsClues('https://example.com/',{resolver})).status,'unknown');
});
