const TLS_ERRORS = new Set(['CERT_HAS_EXPIRED','CERT_NOT_YET_VALID','ERR_TLS_CERT_ALTNAME_INVALID','UNABLE_TO_VERIFY_LEAF_SIGNATURE','DEPTH_ZERO_SELF_SIGNED_CERT','CERT_UNTRUSTED','SELF_SIGNED_CERT_IN_CHAIN']);
export function assessCertificate(tls, errorCode, now = Date.now()) {
  if (TLS_ERRORS.has(errorCode)) return {status:'verification_error',errorCode,expiresAt:null,observedAt:new Date(now).toISOString(),note:'TLS verification failed; the error is evidence, not a complete certificate diagnosis.'};
  const end=Date.parse(tls?.validTo);const start=Date.parse(tls?.validFrom);
  if (!Number.isFinite(end) || !Number.isFinite(start) || tls?.chainAuthorized !== true) return {status:'unknown',expiresAt:null,observedAt:new Date(now).toISOString(),note:'No verified certificate was available.'};
  const status=now<start?'not_yet_valid':now>end?'expired':end-now<=14*86400000?'expiring_soon':'valid';
  return {status,validFrom:new Date(start).toISOString(),expiresAt:new Date(end).toISOString(),chainAuthorized:true,observedAt:new Date(now).toISOString(),note:'Certificate dates were observed on an already verified HTTPS connection.'};
}
