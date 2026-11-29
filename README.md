# PromptHall Intel Scanner

A new standalone scanner project, separate from the older PromptHall codebase. This is a development prototype, not a production-ready prospecting system.

## What is implemented

- Safe-fetching prototype with robots checks, public-IP validation, retries and conservative result classification.
- Local JSON lead/check history and a runner that considers leads due every three hours. A PostgreSQL-backed GitHub Actions scheduler is provided but has not been deployed or tested against a live database.
- Failure-streak assessment (at least four consecutive failures spanning 24 hours).
- Exa candidate discovery and URL-list import; passive DNS, IANA-bootstrapped registration lookup, TLS, business/contact clues, preliminary issue triage and a scanner-only JSON report.
- An optional server-side UptimeRobot v3 client, prospect-monitor synchronization and scheduler heartbeat. They are disabled by default and have only been tested with mocks.

## Run

Requires Node.js 20 or later. Use `npm ci` and `npm test`. In a terminal from this folder:

```sh
node src/cli.mjs help
node src/cli.mjs add https://example.com/
node src/cli.mjs import urls.txt
node src/cli.mjs discover "estate agents Lagos"
node src/cli.mjs list
node src/cli.mjs run
node src/cli.mjs report example.com
node src/cli.mjs watch
```

The example is not a verified test against that website. `watch` stops when the computer or process stops. Exa discovery requires an `EXA_API_KEY` and may incur charges. UptimeRobot prospect monitoring requires private server environment variables and provider/plan verification; no live account or monitor has been tested. The provider status cannot yet establish a fresh independent confirmation.

Read [HANDOFF.md](HANDOFF.md), [HOSTING.md](HOSTING.md) and [SECURITY_REVIEW.md](SECURITY_REVIEW.md) before live use or further development. They describe deployment, tested behavior, risks, missing work and how another AI or Wadood should continue.
