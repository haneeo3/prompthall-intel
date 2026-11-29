Get-ChildItem -Recurse -File -Filter *confirm* | Where-Object { $_.FullName -notmatch 'node_modules' }
Get-Content .\README.mdimport test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import YAML from 'yaml';
async function load(name){return YAML.parse(await fs.readFile(new URL(`../.github/workflows/${name}`,import.meta.url),'utf8'));}
test('hosted workflow is scheduled, locked and uses secrets',async()=>{
  const w=await load('scanner.yml');assert.equal(w.on.schedule[0].cron,'2,17,32,47 * * * *');
  assert.equal(w.permissions.contents,'read');assert.equal(w.concurrency['cancel-in-progress'],false);
  const scan=w.jobs.scan.steps.find(s=>s.name==='Check due leads');assert.equal(scan.run,'node src/hosted-cli.mjs run');
  assert.match(scan.env.SCANNER_DATABASE_URL,/secrets[.]SCANNER_DATABASE_URL/);assert.match(scan.env.SCANNER_HEARTBEAT_URL,/secrets[.]SCANNER_HEARTBEAT_URL/);
  for(const s of w.jobs.scan.steps.filter(s=>s.uses))assert.match(s.uses,/@[a-f0-9]{40}$/);
});
test('CI runs tests with an isolated postgres service',async()=>{
  const w=await load('ci.yml');assert.equal(w.permissions.contents,'read');assert.equal(w.jobs.test.services.postgres.env.POSTGRES_DB,'scanner_test');
  assert.ok(w.jobs.test.steps.some(s=>s.run==='npm test'&&s.env.SCANNER_TEST_DATABASE_URL.includes('127.0.0.1')));
});
