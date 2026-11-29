import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run=promisify(execFile);
test('CLI adds and lists a lead without network access',async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'ph-cli-'));
  const env={...process.env,PROMPTHALL_DATA_FILE:path.join(dir,'data.json')};
  try {
    const added=await run(process.execPath,['src/cli.mjs','add','https://example.com/'],{env});
    assert.equal(JSON.parse(added.stdout).created,true);
    const duplicate=await run(process.execPath,['src/cli.mjs','add','https://www.example.com/'],{env});
    assert.equal(JSON.parse(duplicate.stdout).created,false);
    const list=await run(process.execPath,['src/cli.mjs','list'],{env});
    assert.equal(JSON.parse(list.stdout).length,1);
    const input=path.join(dir,'urls.txt');
    await writeFile(input,['https://example.com/','https://another-example.com/','http://localhost/'].join(String.fromCharCode(10)));
    const imported=await run(process.execPath,['src/cli.mjs','import',input],{env});
    assert.deepEqual(JSON.parse(imported.stdout),{created:1,duplicates:1,rejected:1});
  } finally {await rm(dir,{recursive:true,force:true});}
});
