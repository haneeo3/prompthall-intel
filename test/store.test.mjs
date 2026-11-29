import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { addLead, addCheck, saveStore, loadStore } from '../src/store.mjs';

test('deduplicates by host and keeps check history', async () => {
  const dir=await mkdtemp(path.join(os.tmpdir(),'ph-test-'));
  try {
    const file=path.join(dir,'data.json'); const data=await loadStore(file);
    const first=addLead(data,'https://www.example.com/');
    assert.equal(first.created,true);
    assert.equal(addLead(data,'https://example.com/').created,false);
    addCheck(data, first.lead.id, {result:'up',checkedAt:'2026-01-01T00:00:00.000Z'});
    await saveStore(data,file); const loaded=await loadStore(file);
    assert.equal(loaded.leads.length,1); assert.equal(loaded.checks.length,1);
  } finally { await rm(dir,{recursive:true,force:true}); }
});
test('does not accept arbitrary paths or query strings', async () => {
  const data={leads:[],checks:[]};
  assert.throws(()=>addLead(data,'https://example.com/wp-admin'));
  assert.throws(()=>addLead(data,'https://example.com/?secret=x'));
});
