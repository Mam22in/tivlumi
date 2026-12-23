# Tivlumi

Local programming-school platform with student, parent, teacher, school-admin and platform-owner experiences. Includes course building, curriculum imports, coding exercises and reviews, scheduling, attendance, reports, invitations and a private local test inbox.

## Run the database pilot

Requires Node.js 24 (built-in SQLite). From this directory:

```powershell
node server/server.cjs
```

Open http://127.0.0.1:4180/. Sample accounts and detailed setup, security boundaries, backup and recovery instructions are in [server/README.md](server/README.md).

## School office

Same server and accounts, at http://127.0.0.1:4180/office. Admissions, student files, fees, payments, attendance, marks, report cards, payroll, staff and school services in French, Arabic and English, with features switched on or off per school, campus, role and person. See [SCHOOL-OFFICE.md](SCHOOL-OFFICE.md).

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
node server/test-office.cjs
```

Additional targeted tests live in `server/test-*.cjs`. Browser tests require Playwright and Chrome; some recovery tests require Windows PowerShell. See the server README for details.

## Repository scope

Contains application source, static assets, tests and setup documentation. Local databases, backups, certificates, MFA encryption keys, logs and completed trial scorecards are excluded. Demo credentials in fixtures are fictional test credentials only.

This repository is a development checkpoint, not a production deployment. No hosting or deployment workflow is configured here.

## Deployment preparation

See [deploy/README.md](deploy/README.md) for the Linux service, HTTPS proxy, secret setup, validation and remaining launch gates. No deployment is triggered automatically.

## Tivlumi branding and compatibility

The public prototype and database platform use the Tivlumi name. Tiv is the orange primary mark; Little Explorer is the companion for onboarding and learning. Shared SVGs, locally served Fredoka/Nunito fonts, and brand styles live in `dist/assets/brand/`. The same mark appears in newly generated PDF reports.

Existing browser-storage keys, JavaScript data globals, school/profile IDs, database application IDs, encrypted backup signatures, `SPROUT_*` environment variables, and scheduled backup task names retain their original identifiers intentionally. Do not rename them as a cosmetic cleanup: old sessions, saved work, backups and installed schedules depend on them. Original prototype demo passwords still work; new sample-fill controls use `tivlumi`. Database account passwords and MFA keys are unchanged. Only the unchanged built-in pilot school name is refreshed when the pilot seeds; custom school names and saved snapshot content are preserved.

The checkout directory and GitHub repository keep their existing names. Nothing was published, deployed, or registered as part of the rebrand. The Linux deployment template is now `deploy/tivlumi.service`; use it for fresh installations, not as an automatic migration of an existing server.
