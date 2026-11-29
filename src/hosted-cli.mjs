import pg from 'pg';
import { databaseConfig, withHostedState } from './hosted.mjs';
import { addLead } from './store.mjs';
import { runDue, summarize } from './runner.mjs';
import { buildReport } from './report.mjs';
import { UptimeRobotClient } from './uptimerobot.mjs';
import { syncMonitor } from './monitor-sync.mjs';
import { sendHeartbeat } from './heartbeat.mjs';

async function main() {
  const [command, value] = process.argv.slice(2);
  if (!['run','add','list','report'].includes(command) || (['add','report'].includes(command) && !value)) {
    console.log('Commands: run | add <homepage-url> | list | report <lead-id-or-host>');
    process.exitCode = 1; return;
  }
  const client = new pg.Client(databaseConfig(process.env.SCANNER_DATABASE_URL));
  try {
    await client.connect();
    await withHostedState(client, async (data, save) => {
      if (command === 'add') { const r = addLead(data,value); await save(); console.log(JSON.stringify(r)); return; }
      if (command === 'list') { console.log(JSON.stringify(data.leads.map(l=>summarize(data,l)),null,2)); return; }
      if (command === 'report') { const l=data.leads.find(x=>x.id===value||x.normalizedHost===value); if (!l) throw Object.assign(new Error('Not found'),{code:'NOT_FOUND'}); console.log(JSON.stringify(buildReport(data,l),null,2)); return; }
      const enabled=process.env.UPTIMEROBOT_PROSPECTS_ENABLED==='yes';
      const provider=enabled?new UptimeRobotClient({apiKey:process.env.UPTIMEROBOT_API_KEY}):null;
      const processed=await runDue(data,{onUpdate:save,afterCheck:async(lead,result)=>{if(provider)await syncMonitor(lead,result,{client:provider,save});}});
      console.log(JSON.stringify({processed,finishedAt:data.lastRunFinishedAt}));
    });
    if (command === 'run' && process.env.SCANNER_HEARTBEAT_URL) await sendHeartbeat(process.env.SCANNER_HEARTBEAT_URL);
  } finally { await client.end().catch(()=>{}); }
}
main().catch(e => {
  const code=typeof e.code==='string' && /^[A-Z0-9_]{1,40}$/.test(e.code) ? e.code : 'HOSTED_RUN_FAILED';
  console.error(`Hosted scanner failed (${code}). Check configuration securely; do not print credentials.`);
  process.exitCode=1;
});
