import test from 'node:test'; import assert from 'node:assert/strict';
import { profilePage } from '../src/profile.mjs';
test('extracts passive clues and contact links with sources',()=>{
  const page={finalUrl:'https://example.com/',headers:{server:'nginx','x-powered-by':'PHP'},body:'<script src="/wp-content/a.js"></script><a href="mailto:hello@example.com">Email</a><a href="tel:+234800000000">Call</a>'};
  const profile=profilePage(page,'https://www.example.com/');
  assert.equal(profile.clues.find(x=>x.value==='WordPress').confidence,'likely');
  assert.equal(profile.contacts.length,2);assert.equal(profile.contacts[0].sourceUrl,page.finalUrl);
});
test('does not attach unrelated redirect destination contacts to a prospect',()=>{
  assert.deepEqual(profilePage({finalUrl:'https://other.com/',headers:{},body:'<a href="mailto:someone@other.com">Email</a>'},'https://example.com/'),{clues:[],contacts:[]});
});
