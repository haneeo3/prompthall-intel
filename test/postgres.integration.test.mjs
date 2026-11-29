import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import pg from 'pg';import {randomUUID} from 'node:crypto';
import {withHostedState} from '../src/hosted.mjs';
const url=process.env.SCANNER_TEST_DATABASE_URL;
test('hosted state migration and advisory lock on local PostgreSQL',{skip:!url},async()=>{
  const parsed=new URL(url);
  if(!['127.0.0.1','localhost','[::1]'].includes(parsed.hostname)||parsed.pathname!=='/scanner_test')throw new Error('Integration test requires isolated local scanner_test database');
  const one=new pg.Client({connectionString:url,ssl:false});const two=new pg.Client({connectionString:url,ssl:false});
  await one.connect();await two.connect();
  try {
    const sql=await fs.readFile(new URL('../migrations/001_hosted_state.sql',import.meta.url),'utf8');await one.query(sql);
    const security=await one.query("select c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='intel_internal' and c.relname='scanner_state'");
    assert.equal(security.rows[0].relrowsecurity,true);
    const id=randomUUID();
    await withHostedState(one,async(data,save)=>{
      data.leads.push({id,website:'https://example.invalid/'});await save();
      await assert.rejects(withHostedState(two,async()=>{}),{code:'RUN_LOCKED'});
    });
    await withHostedState(two,async(data)=>assert.ok(data.leads.some(l=>l.id===id)));
  } finally {await one.end();await two.end();}
});
