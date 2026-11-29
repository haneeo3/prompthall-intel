const MAPPINGS = {
  DATABASE_ERROR: ['B9','green','Database-related error text was observed; the underlying cause is unknown.'],
  SUSPENDED: ['B3','amber','A suspension or resource-limit message was observed; the account status needs verification.'],
  MEMORY_ERROR: ['B4','amber','Memory exhaustion text was observed; the underlying cause is unknown.'],
  PHP_FATAL: ['B10','amber','Fatal error text was observed; the underlying cause is unknown.'],
  UPSTREAM_ERROR: ['B12','amber','An upstream error message was observed; the underlying cause is unknown.'],
  STORAGE_ERROR: ['B4','amber','A storage or quota error message was observed; the underlying cause is unknown.'],
  MAINTENANCE: ['B13','green','A maintenance message was observed; it is not established that maintenance is stuck.'],
  DIRECTORY_LISTING: ['B5','amber','A directory listing was observed; the reason is unknown.'],
  CERT_HAS_EXPIRED: ['B6','green','The TLS connection reported an expired certificate; verify the certificate and configuration.'],
  ERR_TLS_CERT_ALTNAME_INVALID: ['B6','green','The TLS connection reported a certificate name mismatch.'],
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: ['B6','green','The TLS connection reported a certificate chain verification problem.'],
  DEPTH_ZERO_SELF_SIGNED_CERT: ['B6','green','The TLS connection reported a self-signed certificate.'],
  HTTP_404: ['B14','amber','The requested homepage returned HTTP 404; the cause is unknown.'],
  HTTP_410: ['B14','amber','The requested homepage returned HTTP 410; the cause is unknown.'],
  HTTP_500: ['B11','amber','The server returned HTTP 500; the cause is unknown.'],
  HTTP_502: ['B12','amber','The server returned HTTP 502; the cause is unknown.'],
  HTTP_503: ['B12','amber','The server returned HTTP 503; the cause is unknown.'],
  HTTP_504: ['B12','amber','The server returned HTTP 504; the cause is unknown.']
};
export function triageCheck(check) {
  if (!check || check.result !== 'failed') return null;
  const key=MAPPINGS[check.errorCode] ? check.errorCode : MAPPINGS[`HTTP_${check.httpStatus}`] ? `HTTP_${check.httpStatus}` : null;
  if (!key) return null;
  const [issueId,rating,description]=MAPPINGS[key];
  return {issueId,rating,description,signal:check.evidenceMarker || key,confidence:'unconfirmed',disclaimer:'Initial triage only; access and consultation are needed before diagnosis or a quote.'};
}
