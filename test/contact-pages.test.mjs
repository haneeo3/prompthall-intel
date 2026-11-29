import test from 'node:test';import assert from 'node:assert/strict';import {contactPageLinks} from '../src/contact-pages.mjs';
test('selects at most two same-origin linked public contact pages',()=>{
  const html='<a href="/contact">Contact</a><a href="https://elsewhere.example/contact">Other</a><a href="/wp-admin">Admin</a><a href="/about-us">About</a><a href="/about">Extra</a>';
  assert.deepEqual(contactPageLinks(html,'https://example.com/'),['https://example.com/contact','https://example.com/about-us']);
});
test('does not follow links containing query strings',()=>assert.deepEqual(contactPageLinks('<a href="/contact?token=x">Contact</a>','https://example.com/'),[]));
test('extracts linked-page contacts with their source and halts on 429',async()=>{
  const {enrichContacts}=await import('../src/contact-pages.mjs');const {profilePage}=await import('../src/profile.mjs');const {classifyPage}=await import('../src/checker.mjs');
  const home={body:'<a href="/contact">Contact</a><a href="/about">About</a>',finalUrl:'https://example.com/'};const calls=[];
  const out=await enrichContacts(home,home.finalUrl,{clues:[],contacts:[]},{classify:classifyPage,extract:profilePage,fetchPage:async url=>{calls.push(url);return calls.length===1?{status:200,headers:{},finalUrl:url,body:'Contact our team by email at hello@example.com for details.'}:{status:429,headers:{},body:'',finalUrl:url}}});
  assert.equal(out.profile.contacts[0].sourceUrl,'https://example.com/contact');assert.equal(out.blockedOrigin,'https://example.com');assert.equal(calls.length,2);
});
