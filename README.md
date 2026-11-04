# CodeSprout

Local programming-school platform with student, parent, teacher, school-admin and platform-owner experiences. Includes course building, curriculum imports, coding exercises and reviews, scheduling, attendance, reports, invitations and a private local test inbox.

## Run the database pilot

Requires Node.js 24 (built-in SQLite). From this directory:

```powershell
node server/server.cjs
```

Open http://127.0.0.1:4180/. Sample accounts and detailed setup, security boundaries, backup and recovery instructions are in [server/README.md](server/README.md).

## Run the disposable school trial

```powershell
node school-trial/trial.cjs
```

Open http://127.0.0.1:4181/. The Maple Grove trial uses fictional fixtures in memory; restarting it resets participant changes. The facilitator guide and blank scorecard are in `school-trial/`.

## Original static prototype

With Python installed:

```powershell
python -m http.server 4174 --bind 127.0.0.1 --directory dist
```

Open http://127.0.0.1:4174/. This older prototype uses browser storage independently of the database pilot.

## Checks

```powershell
node server/test.cjs
```

Additional targeted tests live in `server/test-*.cjs`. Browser tests require Playwright and Chrome; some recovery tests require Windows PowerShell. See the server README for details.

## Repository scope

Contains application source, static assets, tests and setup documentation. Local databases, backups, certificates, MFA encryption keys, logs and completed trial scorecards are excluded. Demo credentials in fixtures are fictional test credentials only.

This repository is a development checkpoint, not a production deployment. No hosting or deployment workflow is configured here.

## Deployment preparation

See [deploy/README.md](deploy/README.md) for the Linux service, HTTPS proxy, secret setup, validation and remaining launch gates. No deployment is triggered automatically.
