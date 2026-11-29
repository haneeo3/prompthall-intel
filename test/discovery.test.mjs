import test from 'node:test';import assert from 'node:assert/strict';
import {searchCandidates,candidatesFromResults} from '../src/discovery.mjs';
test('filters social hosts and deduplicates results',()=>{
  const results=[{url:'https://facebook.com/shop'},{url:'https://www.example.com/about?a=1',title:'Example'},{url:'https://example.com/'},{url:'http://127.0.0.1/'},{url:'not a url'}];
  assert.deepEqual(candidatesFromResults(results),[{website:'https://www.example.com/',title:'Example',sourceUrl:'https://www.example.com/about'}]);
});
test('uses documented Exa search endpoint and does not expose secrets on errors',async()=>{
  let call;const items=await searchCandidates('estate agents Lagos',{apiKey:'secret',fetchImpl:async(url,options)=>{call={url,options};return {ok:true,json:async()=>({results:[{url:'https://example.com/'}]})}}});
  assert.equal(call.url,'https://api.exa.ai/search');assert.equal(call.options.headers['x-api-key'],'secret');assert.equal(items.length,1);
  await assert.rejects(searchCandidates('x',{apiKey:'secret',fetchImpl:async()=>({ok:false,status:429})}),{message:'Exa API returned HTTP 429'});
});
