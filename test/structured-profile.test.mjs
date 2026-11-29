import test from 'node:test';import assert from 'node:assert/strict';import {extractStructuredProfile} from '../src/structured-profile.mjs';
test('extracts structured business contact clues and never tests forms',()=>{
  const json=JSON.stringify({'@type':'RealEstateAgent',name:'Example Realty',email:'info@example.com',telephone:'+234800000000',address:{streetAddress:'1 Main St',addressLocality:'Lagos'}});
  const p=extractStructuredProfile(`<script type="application/ld+json">${json}</script><a href="https://wa.me/234800000000">Chat</a><form action="/contact"></form>`,'https://example.com/');
  assert.ok(p.clues.some(c=>c.type==='business_name'&&c.confidence==='likely'));assert.ok(p.contacts.some(c=>c.kind==='address'));assert.ok(p.contacts.some(c=>c.kind==='whatsapp'));assert.ok(p.clues.some(c=>c.type==='form_present'&&c.meaning.includes('not tested')));
});
test('visible email is discovered and malformed scripts do not crash',()=>{
  const p=extractStructuredProfile('<script type="application/ld+json">{bad}</script><p>Email hello@example.com</p>','https://example.com/');assert.equal(p.contacts[0].value,'hello@example.com');
});
