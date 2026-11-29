import test from 'node:test';import assert from 'node:assert/strict';import {getRegistration} from '../src/registration.mjs';
const bootstrap={status:200,body:JSON.stringify({services:[[['com'],['https://rdap.example/rdap/']],[['ng'],['https://rdap.example/ng/']]]})};
test('uses IANA bootstrap and retains only non-personal registration facts',async()=>{
  const calls=[];const r=await getRegistration('https://www.example.com/',{useCache:false,fetchPage:async u=>{calls.push(u);return calls.length===1?bootstrap:{status:200,body:JSON.stringify({status:['active'],events:[{eventAction:'expiration',eventDate:'2030-01-01T00:00:00Z'}],entities:[{roles:['registrar'],vcardArray:['vcard',[['fn',{},'text','Example Registrar'],['email',{},'text','private@example.com']]]}]})}}});
  assert.equal(r.domain,'example.com');assert.equal(r.registrar,'Example Registrar');assert.equal(r.expiresAt,'2030-01-01T00:00:00.000Z');assert.equal(JSON.stringify(r).includes('private@example.com'),false);assert.equal(calls[1],'https://rdap.example/rdap/domain/example.com');
});
test('unsupported, restricted or unavailable lookups remain unknown',async()=>{
  const r=await getRegistration('https://example.com/',{useCache:false,fetchPage:async()=>({status:400,reason:'ROBOTS_UNKNOWN'})});assert.equal(r.status,'unknown');assert.equal(r.reason,'bootstrap_unavailable');
});
test('rate limits return origin for durable pause',async()=>{
  const r=await getRegistration('https://example.com/',{useCache:false,fetchPage:async()=>({status:429,reason:'RATE_LIMITED',finalUrl:'https://data.iana.org/rdap/dns.json'})});assert.equal(r.blockedOrigin,'https://data.iana.org');
});
