import { assessScanner } from './assessment.mjs';
import { triageCheck } from './triage.mjs';
export function buildReport(data, lead) {
  const checks=data.checks.filter(c=>c.leadId===lead.id).sort((a,b)=>Date.parse(a.checkedAt)-Date.parse(b.checkedAt));
  const assessment=assessScanner(checks);
  const last=checks.at(-1);
  const profile=[...checks].reverse().find(c=>c.profile && (c.profile.clues.length || c.profile.contacts.length))?.profile || {clues:[],contacts:[]};
  const observedDays=assessment.observedSince && last ? Math.max(0,(Date.parse(last.checkedAt)-Date.parse(assessment.observedSince))/86400000) : null;
  return {
    website:lead.website,
    statement: checks.length ? `The website did not load correctly in ${checks.filter(c=>c.result==='failed').length} of ${checks.length} recorded checks. An inconclusive result is not counted as failed.` : 'No checks have been recorded.',
    scannerState:assessment.state, observedSince:assessment.observedSince, observedDays, initialTriage:triageCheck(last),
    timeline:checks.map(({checkedAt,result,httpStatus,errorCode,evidenceMarker,responseMs,finalUrl})=>({checkedAt,result,httpStatus,errorCode,evidenceMarker,responseMs,finalUrl})),
    technicalProfile:profile.clues, contacts:profile.contacts, dns: [...checks].reverse().find(c => c.dns)?.dns || null, registration: [...checks].reverse().find(c => c.registration)?.registration || null, tls: [...checks].reverse().find(c => c.tls)?.tls || null, certificate: [...checks].reverse().find(c => c.certificate)?.certificate || null,
    suggestedNextStep:'Review the evidence and discuss the observations with the website owner.',
    limits:['Observations are not continuous monitoring.', 'Forms, inbox delivery, logins, databases, images and browser rendering were not tested.', 'No underlying cause has been established.']
  };
}
