# Hosting and UptimeRobot setup

## Current status

The scheduler and database adapter are implemented locally, but **nothing has been deployed or activated**. There is no configured database, private repository, provider API key or live monitor in this project. The included PostgreSQL integration test is skipped locally unless an isolated local test database is provided. Run the GitHub CI and a staging test before using real leads.

## How the hosted scheduler works

`.github/workflows/scanner.yml` wakes up every 15 minutes and runs `src/hosted-cli.mjs run`. The runner only checks an individual lead if at least three hours have elapsed since its last check. A PostgreSQL row stores the leads, check history, rate-limited origins and UptimeRobot monitor state across separate runs. An advisory lock prevents two scanner runs from editing that state simultaneously.

GitHub Actions runs independently of your computer once deployed. Its schedules may be delayed, missed or disabled, and private-repository Actions usage may incur costs. This design does not guarantee an exact three-hour check. A short-delay wakeup schedule causes up to 96 workflow runs per day; consider the account's limits and billing before enabling it.

An optional UptimeRobot heartbeat can alert the team if successful scanner runs stop. The heartbeat indicates the scheduled process completed, not that every prospect is healthy or that UptimeRobot prospect data is current.

## Set up the database

1. Obtain a dedicated PostgreSQL database from your provider or agree one with Wadood. The runner requires a direct connection or **session** pooling: transaction pooling cannot reliably retain its advisory lock. A publicly trusted TLS certificate must verify successfully.
2. In a secure administrator SQL console, review and run `migrations/001_hosted_state.sql`. It creates `intel_internal.scanner_state`, enables row-level security and revokes public access. It does not publish data to the browser.
3. Arrange a narrowly scoped worker login that can use that schema and select/update its table. An administrator must grant only the necessary access and configure a role-specific RLS policy if the worker is not the owner. Confirm a non-worker account cannot read or write the table. Do not simply give a browser an admin or service credential.
4. Treat the database URL as a secret. Never paste it into chat, source files, frontend code, a public issue or logs. The current one-row JSON storage is a small-team staging design; Wadood's production backend should use an agreed, properly secured data model.

## Set up the private repository

Use a new, dedicated **private** repository for this new scanner project, not the previous codebase. Commit and push only after reviewing the project and the secrets rules. We have not created a repository, committed, pushed or configured secrets.

In that repository's GitHub Actions settings add:

- Secret `SCANNER_DATABASE_URL`: the database worker's connection URL.
- Optional secret `SCANNER_HEARTBEAT_URL`: an UptimeRobot heartbeat URL for the scheduler itself. This URL is a secret; the code accepts only `https://heartbeat.uptimerobot.com/` and never prints it.
- Optional secret `UPTIMEROBOT_API_KEY` and repository variable `UPTIMEROBOT_PROSPECTS_ENABLED=yes` only after confirming the prospect-monitoring model and plan with UptimeRobot. Leave the variable unset to keep prospect monitors disabled.

The included CI workflow runs tests against an isolated PostgreSQL service on pushes and pull requests. Check that CI passes, then use **Actions > PromptHall scanner > Run workflow** for a staging run and inspect its success. The scheduled workflow must exist on the default branch for GitHub's schedule to run. Do not post logs containing credentials or prospect details publicly.

## Add a lead to hosted storage

From a secure machine with the database URL set temporarily as the process environment variable `SCANNER_DATABASE_URL`, run:

```powershell
node src/hosted-cli.mjs add https://YOUR-TEST-SITE/
node src/hosted-cli.mjs list
node src/hosted-cli.mjs run
```

Use a site you own or have authorization to test. The URL must be its public homepage without a query string. The `list` and `report` commands can reveal prospect data; use them locally in a private environment, not in a public Actions log. Do not enable a live outreach campaign merely because one workflow succeeds.

## UptimeRobot read-only account test

Create or choose an existing test monitor for a site you control in your own UptimeRobot account. In PowerShell in this project folder run:

```powershell
powershell -NoProfile -File .\scripts\test-uptimerobot.ps1
```

The script asks for the numeric test monitor ID and then prompts for the API key with hidden input. It temporarily sets the key only in the PowerShell process, performs read-only API calls and restores/removes the environment variable afterward. It creates and deletes nothing. Share only the non-secret result if you want help interpreting it; **never share the API key or heartbeat URL**.

The v3 API exposes response-time time-series points, so the test shows the most recent reported point if one exists. The provider documentation inspected does not establish that this point is the timestamp of the most recent probe, particularly for a failed monitor. Thus `lastProbeFreshness` remains `unknown`: a recent point is activity evidence, not proof of a fresh DOWN verdict. Confirm actual probe timestamp semantics with UptimeRobot before using it as independent outage confirmation.

When prospect monitoring is explicitly enabled, the scanner may create a monitor for a prospect after its own repeated failed HTTP check. Its state is persisted before the external create; an ambiguous outcome requires manual reconciliation to avoid duplicates. Automatic monitor deletion on lead closure is not implemented. Confirm terms, plan limits, privacy, provider robots/rate behavior and cleanup before enabling.
