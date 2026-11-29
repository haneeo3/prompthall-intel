import fs from 'node:fs/promises';
import path from 'node:path';
import { loadStore, saveStore, addLead, DEFAULT_PATH } from './store.mjs';
import { runDue, summarize } from './runner.mjs';
import { UptimeRobotClient } from './uptimerobot.mjs';
import { syncMonitor } from './monitor-sync.mjs';
import { buildReport } from './report.mjs';
import { searchCandidates } from './discovery.mjs';

const file = process.env.PROMPTHALL_DATA_FILE || DEFAULT_PATH;
async function locked(action) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const lockFile = `${file}.lock`;
  let handle;
  try { handle = await fs.open(lockFile, 'wx', 0o600); }
  catch (e) { if (e.code === 'EEXIST') throw new Error('Data is locked by another process; if it crashed, inspect and remove the stale lock manually'); throw e; }
  try { await handle.writeFile(`${process.pid}`); return await action(); }
  finally { await handle.close(); await fs.rm(lockFile, { force: true }); }
}
async function cycle() {
  return locked(async () => {
    const data = await loadStore(file);
    const save = async () => saveStore(data, file);
    const enabled = process.env.UPTIMEROBOT_PROSPECTS_ENABLED === 'yes';
    const client = enabled ? new UptimeRobotClient({apiKey:process.env.UPTIMEROBOT_API_KEY}) : null;
    const processed = await runDue(data, { onUpdate: save, afterCheck: async (lead, result) => {
      if (client) await syncMonitor(lead, result, {client, save});
    }});
    console.log(JSON.stringify({processed, lastRunFinishedAt:data.lastRunFinishedAt}));
  });
}
async function main() {
  const [command, value] = process.argv.slice(2);
  if (command === 'add' && value) return locked(async () => {
    const data = await loadStore(file); const result = addLead(data, value); await saveStore(data, file);
    console.log(JSON.stringify(result));
  });
  if (command === 'import' && value) return locked(async () => {
    const stat = await fs.stat(value); if (stat.size > 1024 * 1024) throw new Error('URL list exceeds 1 MB');
    const content = await fs.readFile(value, 'utf8'); const data = await loadStore(file); let created=0, duplicates=0, rejected=0;
    for (const line of content.split(String.fromCharCode(10))) { const url=line.trim(); if (!url || url.startsWith('#')) continue; try { if (addLead(data,url).created) created++; else duplicates++; } catch { rejected++; } }
    await saveStore(data,file); console.log(JSON.stringify({created,duplicates,rejected}));
  });
  if (command === 'discover' && value) { const result=await searchCandidates(value,{apiKey:process.env.EXA_API_KEY}); console.log(JSON.stringify(result,null,2)); return; }
  if (command === 'list') { const data = await loadStore(file); console.log(JSON.stringify(data.leads.map(l => summarize(data,l)),null,2)); return; }
  if (command === 'report' && value) { const data = await loadStore(file); const lead = data.leads.find(l => l.id === value || l.normalizedHost === value); if (!lead) throw new Error('Lead not found'); console.log(JSON.stringify(buildReport(data, lead), null, 2)); return; }
  if (command === 'run') return cycle();
  if (command === 'watch') {
    console.log('Watching for due checks. This process must stay running.');
    while (true) { try { await cycle(); } catch (e) { console.error(e.message); } await new Promise(r => setTimeout(r, 60000)); }
  }
  console.log('Commands: add <homepage-url> | import <text-file> | discover <query> | list | report <lead-id-or-host> | run | watch');
  if (command && command !== 'help') process.exitCode = 1;
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
