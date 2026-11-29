import test from 'node:test';import assert from 'node:assert/strict';import {assessCertificate} from '../src/certificate.mjs';
test('classifies expiry only from verified certificate dates',()=>{
  const now=Date.parse('2026-01-01T00:00:00Z');const tls={validFrom:'2025-12-01T00:00:00Z',validTo:'2026-01-10T00:00:00Z',chainAuthorized:true};
  assert.equal(assessCertificate(tls,null,now).status,'expiring_soon');assert.equal(assessCertificate({...tls,chainAuthorized:false},null,now).status,'unknown');
});
test('records TLS verification errors without inventing dates',()=>{
  const r=assessCertificate(null,'CERT_HAS_EXPIRED',Date.parse('2026-01-01'));assert.equal(r.status,'verification_error');assert.equal(r.expiresAt,null);
});
