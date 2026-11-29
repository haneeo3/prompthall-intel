# Scanner security review and test record

Review date: 24 November 2026. This is an engineering review performed while building the scanner, not an independent penetration test or a guarantee of production security.

## Controls reviewed and strengthened

- HTTP/HTTPS GET only; private, loopback, link-local, reserved and mixed public/private DNS answers are blocked. The HTTP connection uses a validated, pinned DNS address. Tests mock the resolver and transport to verify those paths; a test is not proof against every possible DNS or network attack.
- Robots.txt is checked before requests. Redirects are revalidated, unrelated hosts are not fetched, and ambiguous encodings, sensitive paths, nonstandard ports, credentials and query-string URLs are rejected. Some legitimate redirects will consequently be inconclusive.
- Per-origin requests are spaced by at least 1.5 seconds within a process. HTTP 429 blocks the origin and is recorded in local or hosted state; selected contact-page fetching stops on 429 or an access challenge. Production multi-process behavior still needs testing.
- 401/403, challenges, parking/builder notices and insufficient visible content remain inconclusive. A failure is retried before it is recorded. Unconfirmed error clues do not establish the underlying cause.
- Redirect query strings and raw response bodies are not stored by the checker. Captured contact data is sensitive; local JSON is not encrypted. All website content and clues remain untrusted and must be safely escaped in Wadood's dashboard.
- Provider API credentials and heartbeat URLs are read from environment variables, not persisted in reports. Requests to UptimeRobot are spaced within the process and halt after a 429. Other applications sharing the account can still affect its plan limits.
- The hosted database adapter forces certificate-verified TLS and holds a session advisory lock. The provided migration enables RLS and removes public grants. Real database role permissions and non-staff denial have not been tested against a deployed project.
- `npm audit --omit=dev` reported zero known vulnerabilities on this review date; this is not a complete supply-chain review.

## Automated test results

Final `npm test`: 72 passed, zero failed, one skipped. The skipped PostgreSQL integration test requires an isolated local PostgreSQL server; no real database was available. Workflow YAML was parsed and checked, but GitHub Actions was not deployed or run.

## Real-network tests performed

The following were public documentation/test endpoints, not actual business leads. No credentials or forms were used.

- `https://example.com/` and `https://example.org/`: both returned HTTP 200 and were assessed up. A TLS certificate-capture problem was found, corrected and retested; both then reported valid certificate dates.
- `https://httpbin.org/status/503`: assessed failed with HTTP 503 after the scanner's retry. This is one recorded check, not a confirmed 24-hour outage.
- `https://httpbin.org/status/403`: assessed inconclusive, not down.
- IANA bootstrap and public RDAP: example.org returned registration data including an expiry field. The example.com registry lookup remained unknown because the registry's robots request returned HTTP 400. The scanner did not bypass it.

These results describe the observed test runs; external services can change or return different results. Full long-duration monitoring, browser rendering, private database access, production volume and real UptimeRobot account behavior were not tested.

## Open risks before campaigns

1. Independent security review and production-grade end-to-end tests are still needed, including DNS rebinding, redirects, race conditions, API abuse, URL parser differences, adversarial HTML, 429 persistence and multi-process behavior.
2. UptimeRobot is a separate service; its prospect monitors may use different robots, rate-limit and redirect behavior. Confirm terms, written approval for the intended model, plan limits, privacy and cleanup before enabling it. Monitor cleanup on lead closure is not automated.
3. Provider status polling and response-time samples do not prove the timestamp of the most recent failed or successful probe. Keep independent corroboration unknown until the provider's actual probe timestamp semantics can be verified.
4. GitHub Actions schedules can be delayed or stop. The optional external heartbeat requires a real UptimeRobot heartbeat monitor, alert configuration, a secret and a live test. It checks scheduler completion, not each site's state.
5. PostgreSQL deployment, verified TLS, role privileges, RLS, backup, retention, deletion and non-staff denial need a real staging test. The single JSON row is not the final multi-table backend and grows with history.
6. Email, phone, business names, addresses and social links are extracted from public pages but their accuracy, ownership and marketing eligibility are not verified. Human review, privacy/marketing review and permanent opt-out enforcement are required.
7. Fingerprints and fixability are initial triage only. Some error pages, scripts, sites and registration services will remain unknown; test against representative sites before claiming high accuracy. Never imply a website is hacked or that an inferred cause is confirmed.
8. Outage detection is based on discrete checks, not continuous observation. A recovered site must not receive an outage message without a recovery note. Client credentials, authentication, outreach, payment and handover still belong to the wider backend/operations work.
