import test from 'node:test';import assert from 'node:assert/strict';import {triageCheck} from '../src/triage.mjs';
test('maps observed evidence to cautious catalogue triage',()=>{
  const t=triageCheck({result:'failed',errorCode:'DATABASE_ERROR',evidenceMarker:'Error establishing a database connection'});
  assert.equal(t.issueId,'B9');assert.equal(t.rating,'green');assert.equal(t.confidence,'unconfirmed');assert.match(t.description,/unknown/);
});
test('inconclusive findings are never rated as failed',()=>assert.equal(triageCheck({result:'inconclusive',errorCode:'HTTP_429'}),null));
