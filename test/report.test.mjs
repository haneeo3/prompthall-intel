import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReport } from '../src/report.mjs';
test('report includes own checks but excludes external monitor data',()=>{
  const lead={id:'one',website:'https://example.com/',monitor:{id:99,status:'down'}};
  const data={checks:[{leadId:'one',result:'failed',checkedAt:'2026-01-01T00:00:00Z',errorCode:'HTTP_500',httpStatus:500,responseMs:100}]};
  const report=buildReport(data,lead);
  assert.equal(report.timeline.length,1);assert.equal(report.scannerState,'suspected_down');
  assert.equal(Object.hasOwn(report,'monitor'),false); assert.equal(JSON.stringify(report).includes('\"id\":99'),false);
});
