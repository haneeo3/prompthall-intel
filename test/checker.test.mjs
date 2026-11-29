import test from 'node:test';
import assert from 'node:assert/strict';
import { publicAddress, safeUrl, fetchPublicPage } from '../src/network.mjs';
import { checkSite, classifyPage } from '../src/checker.mjs';

test('blocks private and mapped IP addresses', () => {
  for (const ip of ['127.0.0.1','10.0.0.1','192.168.1.1','169.254.169.254','::1','fc00::1','::ffff:127.0.0.1']) assert.equal(publicAddress(ip), false, ip);
  assert.equal(publicAddress('8.8.8.8'), true);
});
test('rejects unsafe URLs', () => {
  for (const url of ['file:///etc/passwd','http://localhost/','http://u:p@example.com/','http://example.com:8080/']) assert.throws(() => safeUrl(url));
});
test('blocks private literal URLs and restricted redirect paths', () => {
  for (const url of ['http://127.0.0.1/', 'http://[::1]/', 'https://example.com/wp-admin/', 'https://example.com/.env']) assert.throws(() => safeUrl(url));
});
test('does not request the page after a robots 429', async () => {
  let calls=0; const result=await fetchPublicPage('https://example.com/', {transport:async()=>{calls++;return {status:429,headers:{},body:''}}});
  assert.equal(calls,1);assert.equal(result.reason,'RATE_LIMITED');
});
test('robots restriction prevents page request', async () => {
  const calls=[];
  const response=await fetchPublicPage('https://example.com/', { transport: async u => { calls.push(u); return {status:200, headers:{}, body:['User-agent: *','Disallow: /'].join(String.fromCharCode(10))}; } });
  assert.equal(response.reason,'ROBOTS_DENIED'); assert.equal(calls.length,1);
});
test('redirect to local host is rejected', async () => {
  const calls=[];
  await assert.rejects(fetchPublicPage('https://example.com/', { transport: async u => { calls.push(u); return u.endsWith('/robots.txt') ? {status:404,headers:{},body:''} : {status:302,headers:{location:'http://localhost/'},body:''}; } }));
  assert.equal(calls.length,2);
});
test('challenges and rate limits are inconclusive', () => {
  for (const status of [401,403,429]) assert.equal(classifyPage({status,body:''}).result,'inconclusive');
  assert.equal(classifyPage({status:200,body:'Please verify you are human'}).result,'inconclusive');
});
test('a failure that succeeds on retry is not stored as failed', async () => {
  let n=0; const result = await checkSite('https://example.com/', { fetchPage: async () => (++n===1 ? {status:500,body:''} : {status:200,body:'This is a healthy business website with enough visible content.'}) });
  assert.equal(n,2); assert.equal(result.result,'up');
});
test('handles error pages and javascript-only pages', () => {
  assert.equal(classifyPage({status:200,body:'Error establishing a database connection'}).result,'failed');
  assert.equal(classifyPage({status:200,body:'<div id="root"></div><script src="/app.js"></script>'}).result,'inconclusive');
});
test('does not persist redirect query strings', async () => {
  const result=await checkSite('https://example.com/',{fetchPage:async()=>({status:200,body:'This website has enough content to be assessed by a basic check.',headers:{},finalUrl:'https://example.com/page?token=secret'})});
  assert.equal(result.finalUrl,'https://example.com/page');
  assert.equal(JSON.stringify(result).includes('secret'),false);
});
test('rejects encoded restricted paths and backslashes', () => {
  for (const url of ['https://example.com/%2577p-admin/', 'https://example.com/admin;foo', 'https://example.com/%255cadmin']) assert.throws(() => safeUrl(url));
});
test('does not fetch unrelated redirect destination', async () => {
  const calls=[];
  const result=await fetchPublicPage('https://example.com/',{transport:async u=>{calls.push(u);return u.endsWith('/robots.txt')?{status:404,headers:{},body:''}:{status:302,headers:{location:'https://unrelated.example/'},body:''}}});
  assert.equal(result.reason,'CROSS_HOST_REDIRECT');assert.equal(calls.length,2);assert.equal(classifyPage(result).result,'inconclusive');
});
test('records specific short error-page markers but not a long explanatory article',()=>{
  const failure=classifyPage({status:200,body:'<h1>Fatal error: Uncaught Exception</h1>'});
  assert.equal(failure.errorCode,'PHP_FATAL');assert.match(failure.evidenceMarker,/Fatal error/);
  const article=classifyPage({status:200,body:'<article>How to fix an error establishing a database connection. '+('Explanatory content for website owners. '.repeat(60))+'</article>'});
  assert.equal(article.result,'up');
});
test('does not follow query-string redirects',async()=>{
  const calls=[];await assert.rejects(fetchPublicPage('https://example.com/',{transport:async u=>{calls.push(u);return u.endsWith('/robots.txt')?{status:404,headers:{},body:''}:{status:302,headers:{location:'/action?delete=1'},body:''}}}));assert.equal(calls.length,2);
});
test('a parking or builder notice is inconclusive, not an outage diagnosis',()=>{
  assert.equal(classifyPage({status:200,body:'<h1>This domain is for sale</h1>'}).errorCode,'PARKED_OR_LAPSED');
  assert.equal(classifyPage({status:200,body:'<h1>This site has not been published</h1>'}).errorCode,'BUILDER_NOT_CONNECTED');
});
test('malformed input stays inconclusive instead of throwing',async()=>{
  const r=await checkSite('not a valid URL');assert.equal(r.result,'inconclusive');
});
