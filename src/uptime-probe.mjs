import { UptimeRobotClient } from './uptimerobot.mjs';
async function main() {
  const id=process.argv[2];
  if (!id || !/^[0-9]+$/.test(id)) throw new Error('Provide a numeric monitor ID');
  const client=new UptimeRobotClient({apiKey:process.env.UPTIMEROBOT_API_KEY});
  const monitor=await client.getMonitor(id);
  const activity=await client.getResponseTimeActivity(id);
  console.log(JSON.stringify({monitor,activity,lastProbeFreshness:'unknown',note:'Read-only test. Sample time is not necessarily the latest probe.'},null,2));
}
main().catch(error=>{console.error(`UptimeRobot read-only test failed: ${error.message}`);process.exitCode=1;});
