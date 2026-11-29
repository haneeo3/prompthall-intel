# PromptHall Intel Scanner: developer and AI handoff

Updated: 24 November 2026. Read this file, `README.md`, `HOSTING.md` and `SECURITY_REVIEW.md` before continuing.

## Intent and ownership

This is a **new project built from scratch**, independent of the older PromptHall codebase. Haneef owns the scanner and business operations. Wadood is responsible for the frontend, backend and dashboard; the scanner-to-backend contract still needs agreement.

The scanner helps PromptHall find business websites with observable failures, preserve its own evidence, and support human-led consulting. Do not send automated outreach, submit forms, bypass restrictions, probe private endpoints, or access or repair another party's systems without written authorization. Do not claim that a likely cause is a diagnosis.

The supplied System Design v2 is the baseline, except that Haneef explicitly chose a **three-hour scanner interval** and authorized using **PromptHall's own UptimeRobot account for internal prospect cross-checks**. Customer-facing reports use only PromptHall's own observations. At handover a paying client's own UptimeRobot account remains the intended monitoring account.

## Current readiness

**Not production-ready and not deployed.** The hosted scheduler, PostgreSQL adapter, migration and GitHub Actions workflow exist in the project, but no repository, database, secret or workflow was provisioned during this work. A real PostgreSQL integration test is supplied for GitHub CI but was skipped locally because no local PostgreSQL instance is configured.

No live UptimeRobot account, monitor or API key was available for testing. Provider response-time samples can show reported activity, but the inspected v3 documentation does not prove the exact timestamp of the most recent probe. `lastProbeFreshness` remains `unknown`; do not claim an independent fresh confirmation on that basis. A manual, read-only helper is in `scripts/test-uptimerobot.ps1`.

## Project location and stack

`C:\Users\USER\Downloads\prompthall-intel-scanner` on Haneef's desktop. Node.js ESM, dependencies in `package.json` and lockfile. `npm ci` installs and `npm test` runs tests. No secrets should be saved in source, local JSON, frontend code, reports or logs. Use environment variables and the provider's secure secret configuration.

## How it works

1. The local CLI can add one homepage, import a text URL list, or query Exa for reviewable candidates. Exa requires `EXA_API_KEY`; no live Exa account was tested and searches may incur charges. Discovery results are previews and not automatically registered as verified businesses.
2. The scanner uses GET requests to public addresses, enforces URL restrictions, validates DNS and pins the selected address, checks robots.txt, observes 1.5-second per-origin spacing, rechecks definite failures and stops after 429. It avoids unrelated redirect destinations, private addresses, sensitive paths and query-string URLs.
3. It labels each observation `up`, `failed` or `inconclusive`. Failed checks must be consecutive, number at least four, and span at least 24 hours for scanner confirmation. With exact three-hour intervals this normally requires nine failed checks. An inconclusive or successful result interrupts the streak.
4. It stores check timestamps, response and error data; extracts conservative page fingerprints, evidence markers, limited DNS, registration and certificate facts, and published contact/technology clues. It reports possible fixability, not a diagnosis. Related public contact pages are selected from links already present on an up homepage; at most two same-origin pages are fetched and no forms are submitted.
5. It creates a JSON report from PromptHall's own data, excluding UptimeRobot. The local mode saves a JSON file; the hosted adapter saves JSON state in a PostgreSQL row with an advisory lock. The hosted version is a staging architecture and is not Wadood's finished backend.
6. When explicitly enabled and configured, the provider integration creates a prospect monitor only after a failed HTTP observation that already passed a retry, then reads its status and response-time activity. Creation intent is saved first; an ambiguous create is not automatically retried. No automatic monitor cleanup is implemented.
7. The GitHub Actions schedule wakes up every 15 minutes, but the runner only checks a lead once due after three hours. The schedule is subject to GitHub delays and quotas. An optional UptimeRobot heartbeat can signal completed scheduler runs; it is separate from prospect status and requires setup.

## Key files

- `src/network.mjs`: safe URL and address handling, DNS-pinned transport, robots, spacing, size and timeout limits, redirect handling and rate-limit blocks.
- `src/checker.mjs`: page classification, retry, check evidence and contact-page enrichment.
- `src/contact-pages.mjs`, `src/profile.mjs`, `src/structured-profile.mjs`: bounded linked-page selection and passive contact, name, form-presence and technology clues. Presence does not prove a form works or that a contact owns a site.
- `src/dns-clues.mjs`, `src/registration.mjs`, `src/certificate.mjs`: DNS, IANA-bootstrapped RDAP and certificate facts with unknown states. RDAP respects the normal fetch restrictions; unsupported or unavailable lookups stay unknown. Certificate expiry is derived only from verified HTTPS peer data.
- `src/triage.mjs`, `src/assessment.mjs`, `src/report.mjs`: issue mapping, failure streaks, and own-evidence reports. Red flags and estimates are unconfirmed.
- `src/store.mjs`, `src/runner.mjs`, `src/cli.mjs`: local persistence, due-check logic and local commands.
- `src/hosted.mjs`, `src/hosted-cli.mjs`, `migrations/001_hosted_state.sql`: hosted state, TLS database connection and per-session locking. Use a direct/session-pooled PostgreSQL connection, not transaction pooling.
- `src/uptimerobot.mjs`, `src/monitor-sync.mjs`, `src/uptime-probe.mjs`, `src/heartbeat.mjs`: provider client, optional monitor syncing, read-only manual test and scheduler heartbeat. Neither credentials nor raw page bodies should be stored.
- `.github/workflows/scanner.yml`: scheduled hosted runner. `.github/workflows/ci.yml`: tests with a disposable local PostgreSQL service. Neither has been deployed.
- `test/`: unit, mock and local integration tests. `HOSTING.md`: deployment steps. `SECURITY_REVIEW.md`: tests and unresolved safety concerns.

## Verification performed

- Final `npm test`: 72 passed, zero failed, one skipped. The skipped test requires a real isolated local PostgreSQL server. The GitHub Actions workflow YAML is parsed and checked by tests, but the workflow was not deployed.

- Public real-network checks on 24 November 2026: `example.com` and `example.org` returned up with valid HTTPS certificate dates after a TLS capture fix; `httpbin.org/status/503` returned failed after retry; `httpbin.org/status/403` returned inconclusive.
- IANA RDAP bootstrap: `example.org` registration was observed, including an expiry field; `example.com` remained unknown because the registry's robots request returned HTTP 400. The scanner did not bypass it.
- Network-safety unit tests cover mixed public/private DNS responses, DNS pinning, already-blocked origins, unsafe paths, redirects, 429 and restricted pages. Provider tests use mocks. `npm audit --omit=dev` returned zero known vulnerabilities on 24 November 2026.
- There was no live PostgreSQL backend, UptimeRobot API key, monitor, GitHub workflow or long-running 24-hour test. Read `SECURITY_REVIEW.md` for the limitations.

## Remaining work, in priority order

1. Obtain a suitable database and dedicated private GitHub repository. Apply the migration securely, configure least-privilege RLS and verified TLS, seed a controlled test lead, run CI and stage the workflow. Deployment needs the user's account/hosting decisions and credentials, which must never be pasted into chat.
2. Run the read-only UptimeRobot helper against a test monitor in the user's own account. Confirm with UptimeRobot the intended prospect monitoring model, current terms, plan limits, whether their monitors respect the desired safeguards and how to obtain the actual latest probe timestamp. Do not treat a recent aggregated response-time point as proof of the latest probe. Add safe monitor cleanup and monitor reconciliation.
3. Perform an independent security and privacy review plus controlled long-duration tests, including multi-process per-origin spacing/429 handling, DNS/redirect edge cases and staff/non-staff database access. The present test suite is not a production guarantee.
4. Agree a scanner-to-backend API contract with Wadood, migrate the single JSON row to his durable relational model, add staff authorization/RLS, an opt-out barrier, retention/deletion, monitoring and heartbeat operations.
5. Improve RDAP coverage, certificate error detail, ambiguous JavaScript/parked pages, business attribution, contact reliability, support for more catalogue entries, recovery history, 72-hour post-fix verification, and report formatting. Registration lookups that do not permit requests or are unavailable must stay unknown.
6. Continue the dashboard, manual outreach, consultation, quote/payment records, authorized fixes and client-owned UptimeRobot handover as shared/backend/operations work. Do not automate outreach or repairs.

## Instructions to a future AI

Inspect any project instructions, repository status, uncommitted changes and nearby code before editing. Preserve unrelated work. Work through the requested scope, test the changes, distinguish mock tests from live tests, update the handoff with exact results and do not present unknowns as complete. Do not commit or push unless the user explicitly asks. Never expose credentials or assume permission to access private services.
