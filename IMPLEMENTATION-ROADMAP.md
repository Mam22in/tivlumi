# School subscription platform

## Confirmed decisions

- Keep development local until publication is explicitly requested.
- Offer software subscriptions and an optional paid curriculum add-on.
- Operating country is undecided. Currency, prices, tax handling, payment provider, and commercial terms remain open.
- Proposed local plans: Starter 50 students / 5 teachers; Growth 200 / 15; Scale 500 / 40. Extra teacher seats are configurable. These are test allowances, not approved prices.
- Count active student and teacher profiles, not logins. Parent accounts consume no seats. Current demo roles remain single-role accounts; multi-role production memberships need a separate identity model.

## Milestone 1 — local school foundation (implemented)

- School selector at sign-in and separate Platform Owner demo account.
- Create school workspaces with an initial admin account; edit school name, package, extra teacher capacity, curriculum selection, and active/paused status.
- Existing data copied into Tivlumi School; original keys retained as a recovery copy. Migration commits the school registry after all copies succeed and does not repeat after completion.
- Willow Test School is intentionally empty and has admin@test-school.example. The static demo password is tivlumi (the original password remains accepted for compatibility). Platform Owner uses owner@example.com.
- Separate browser-storage namespace for every school, including accounts, directory, assignments, schedules, notifications, submissions, reviews, attendance, snapshots, drafts, and checklist notes.
- Context switches sign out both previous and destination school sessions. Stale tabs cannot write into the previous school after a context switch. Storage notifications are translated only for the current school.
- Capacity enforced on active student/teacher directory writes. Plan downgrades below existing use rejected. Pausing preserves data and blocks school sign-in.
- School Admin sees its school and capacity summary. Help includes a school-workspaces guide.

This is a local simulation, NOT secure tenant isolation. Browser tools can read or alter localStorage and all demo credentials are public. Do not use real child data or sell hosted access in this form. Platform Owner currently configures schools without impersonating school accounts.

## Milestone 2 — local curriculum library (implemented)

- Added versioned Robot Rescue and Story Studio packs, with three tested coding exercises each.
- School Admins import packs as unpublished drafts; teachers can preview. Duplicate imports return the existing course. Imported versions are pinned; upgrades do not happen automatically.
- Imports save directory and content together with rollback on storage failure. Existing school content is untouched.
- Imported courses follow normal builder review, publication, student enrolment, and teacher assignment flows.
- Add-on removal blocks preview, new imports, editing, new exercise submissions, and direct lesson URLs. Application reads redact lesson content while retaining IDs/titles/revisions for historical progress and reports. School-owned courses and existing free samples remain usable.
- Re-enabling restores the original content. Submitted code, reviews, attendance and historical snapshots remain saved. Library provenance cannot be stripped through the normal save path.
- No secure licensing is claimed: browser-local storage and shipped JavaScript remain inspectable. Production server enforcement is still required.
- Verification: curriculum tests cover solutions, import roles, deduplication, pause/resume, redaction, saved history, own-course edits, provenance and failed-import rollback. School, ownership, individual-account, role and builder-reporting checks pass.
- Browser check: Robot Rescue was imported in Tivlumi School as an unpublished draft for review. No student assignments or existing records were changed.

## Milestone 3 — identity and database (in progress)

Local backend pilot available on port 4180. Node + SQLite, global users and school memberships, server-enforced role/ownership/entitlement checks, hashed passwords, revocable sessions, CSRF/origin checks, immutable exercise attempts, teacher reviews, account disable and school pause controls are implemented. API tests and the browser student → teacher → parent flow pass.

This is a separate migration slice: original port 4174 data and workflows remain intact. Course authoring and one-off scheduling are now database-backed. Other exports, invitations, recovery and billing still need migration or implementation. See `server/README.md` for operation, sample accounts, security boundaries and remaining work.

Still required for the production milestone:

- Global users, school memberships, role assignments, linked children, and teacher assignments; platform roles separate from school roles.
- Mandatory school identifier on all school-owned entities and server-enforced authorization on reads AND writes.
- Secure authentication, email verification/invitations, account recovery, and multi-role membership switching.
- Row-level security or equivalent server authorization, scoped object storage, audit records, and migration tooling.
- Test cross-school reads/writes/downloads, guessed IDs, stale sessions, disabled memberships, role changes, and concurrent writes.

## Milestone 4 — operations and pilot

- Configurable school branding/timezone, onboarding, support workflows, backups, recovery drills, retention, monitoring, and accessible mobile layouts.
- Extend “Testing logic 1” across two schools: admin creates/assigns → teacher schedules → student submits → teacher reviews → student resubmits → parent reviews/downloads, with no cross-school visibility.
- Pilot with the owner's school and one test partner before paid launch.

## Milestone 5 — paid subscriptions

- Choose business country, currency, prices, billing intervals, payment provider, and applicable commercial/privacy arrangements.
- Verified payment webhooks drive entitlements; never trust browser subscription flags.
- Checkout, upgrades/downgrades, extra seats, optional curriculum, invoices, grace periods, cancellation, and recovery from payment failures.
- No real payment SDK, credentials, charges, deployment, or provider-specific commitment has been added.

## Verification for milestone 1

- `work/test-schools.cjs`: migration and retained originals, independent data with colliding account IDs, stale-context writes, owner role guard, capacity, school creation, add-on settings, pause/resume, repeat initialization, protected routes.
- Existing role permissions, ownership, individual-account, account-editing, account-summary, progress snapshot, and checklist tests passed with their storage mocks updated to the explicit SchoolStorage adapter.
- JavaScript syntax and storage script ordering checked.
- Browser: original school still showed 5 students, 3 teachers and 8 completed lessons for Alex; Willow showed zero students, teachers, courses and lessons; owner could save/revert teacher-seat settings. No original records were edited during these checks.

### Database account administration — implemented locally

School Admins can now create Student, Parent and Teacher test accounts with unique generated passwords, enrol students, link children to parents, and edit teacher student/course assignments. The server validates school ownership and role, rejects duplicate emails and stale assignment saves, and retains existing work when access changes. Account creation and assignment actions are audited. Verified by 79 API assertions. Invitations and recovery remain pending.

### Database subscription capacity — implemented locally

Starter/Growth/Scale and extra teacher seats are now enforced in the database pilot. Platform Owner controls capacity; School Admin sees usage. New accounts and reactivation cannot exceed limits, including simultaneous requests. Reductions below usage and stale plan updates are rejected. Parents/admins consume no seats. Existing schools default to Starter; no payments, prices or country-specific billing are connected. Verified with 107 API checks, including account/access regressions.

### Database school onboarding — implemented locally

Platform Owner can create a school, select its plan/extra teacher seats/curriculum access, and create its first admin with a unique generated password. School and identity writes are atomic and session authorization is rechecked after hashing. Schools start empty and isolated. Verified with 139 API checks including new-admin access, duplicate requests and revoked-session rejection. No invitation email or payment is sent. Next: database-backed course creation and lesson management so new schools can build learning content.

### Database course authoring — implemented locally

School Admins can create draft courses, add and edit Tivlumi coding lessons, and publish for enrolled students. Existing account assignments connect courses to students and teachers. Model solutions are validated server-side and withheld from students. Saved-submission lessons remain immutable; new lessons can be appended. Curriculum-pack editing and cross-school changes are blocked, stale saves rejected. Verified with 170 API checks. Teacher authoring, lesson reordering, media and versioned curriculum imports remain future migration work.

### Assigned teacher authoring — implemented locally

Teachers can view all assigned courses and author unsubmitted lessons in drafts. Admins retain course creation, title, publishing and assignment controls. Teacher access to student work still requires student assignment, and removing course assignment blocks authoring immediately. Curriculum content and existing submissions stay protected. Teacher-authoring tests extend the suite to 191 checks. Next: teacher review requests and admin approval workflow, or lesson ordering within the database builder.

### Course review workflow — implemented locally

Assigned teachers submit saved drafts with notes. Pending review locks editing. Admins inspect exercise code, request changes with feedback, or approve and publish the exact submitted version. Changes unlock drafting and permit resubmission; stale decisions and publication bypasses are rejected. Review status is shown on course cards, with decision history in the builder. Verified with 218 API checks. Next: in-app review notifications or lesson ordering. Everything stays local.

### In-app course review notifications — implemented locally

Admin request alerts and submitting-teacher decision alerts link to the course builder. Per-membership read/unread state persists in SQLite; existing reviews are included. Access is filtered by school, role, recipient and current course assignment. Refresh and window focus load updates. No emails or external services. Verified with 245 API checks plus browser read/unread and course-opening checks.

### Database lesson ordering — implemented locally

Admins and assigned teachers can move draft lessons up/down with immediate version-checked saves. Published courses and pending reviews remain locked. Lesson IDs and all submitted work are preserved; new lessons append and students see saved order after publication. Unsaved form edits block moves to prevent loss. Verified with 263 API checks and browser saving, keyboard focus and mobile-fit checks. Everything remains local.

### Database one-off calendar — implemented locally

School Admins and assigned teachers can schedule published lessons for enrolled, assigned students; reschedule upcoming sessions; and cancel with retained history. Month grid and mobile agenda show scoped dates/times to students, linked parents and assigned teachers. Server validation rejects overlaps, invalid dates, unauthorized rosters and stale edits. UTC storage with explicitly named device time zone. Mobile dashboard navigation remains visible. Verified with 319 API checks and browser scheduling/rescheduling/parent/mobile checks. Weekly recurring series, reminders and attendance are the next calendar migration steps. Everything remains local.

### Database weekly recurring lessons — implemented locally

Admins and assigned teachers can create 2–24 weekly sessions with a date-range preview. Dates preserve the local start time in the stored IANA time zone, including daylight-saving changes; ambiguous/nonexistent times are rejected. All sessions and roster records commit together or roll back if any date conflicts or is unauthorized. Calendars identify series membership and session number; single-session editing and cancellation preserve the other occurrences. Verified by 357 checks and browser teacher/mobile/parent workflows. Next: whole-series or future-session changes, then reminders and attendance. No deployment or external services.

### Database weekly-series management — implemented locally

Admins and assigned teachers can reschedule or cancel all upcoming series sessions, or the selected and later session numbers. Past, in-progress and cancelled occurrences stay unchanged. Affected counts/dates are shown before saving. Time edits reapply weekly timing in the stored time zone while keeping IDs, rosters and content. Exact version checks and atomic writes prevent partial changes on conflicts, stale forms or permission failures. Verified with 396 automated checks and browser/mobile whole-series rescheduling plus later-session cancellation. Next: calendar reminders/change notifications, then attendance. Everything remains local.

### Database calendar reminders and change alerts — implemented locally

All school roles have Notifications with saved read/unread state. Reminders appear within 24 hours before visible scheduled lessons. Latest schedule changes/cancellations appear for 30 days, including individual series occurrences. Version-specific IDs prevent old read states hiding new changes. Links open the correct calendar day. Current school, student/parent links, enrolments and teacher assignments scope every list and mark action. Existing course-review notifications are retained. 443 automated checks and parent/browser/mobile verification passed. No email/push/background delivery. Next: attendance tracking against saved sessions, then attendance alerts and reporting.

### Database attendance tracking — implemented locally

Teachers/admins can mark Present, Absent or Unmarked per saved roster student after a lesson starts. Calendar controls and Attendance history share the same records. Month/status filters and totals are available to scoped school roles; parents see linked children, students themselves, teachers assigned students/sessions, admins the school. Upcoming/cancelled sessions cannot be marked; stale updates and unauthorized roster writes fail without overwriting data. Attendance retains session IDs and student work and does not create schedule-change notifications. Verified by 480 checks and teacher/parent/mobile browser workflows. Added one past sample session for immediate testing. Next: absence alerts and unmarked-attendance reminders, then reports/exports. Everything remains local.


### Database attendance notifications — implemented locally

Linked parents receive absence alerts with month-filtered history links. Assigned teachers receive reminders for finished lessons with unmarked students and can open marking directly. Corrections/completed marks clear alerts; new absence/reset states start unread. Current school, links, assignments and enrolments scope all alerts and actions. Saved read state remains per membership. Verified by 534 API checks and teacher/parent browser workflows with mobile-fit verification. Next: attendance reports and exports. Local in-app delivery only.


### Database attendance reports — implemented locally

Teacher/admin Reports provides student, course, month and status filters with matching totals, scoped options and local CSV/direct PDF downloads. Exports use the applied snapshot and recheck access/current records. CSV formula protection and Unicode-capable paginated PDF rendering are included. Verified with 558 API checks, browser filters/empty states, mobile layout, CSV contents and rendered PDF. Next migration candidates: parent attendance/progress reports and saved snapshots. No deployment or external services.


### Database parent attendance reports — implemented locally

Parents can filter attendance by linked child, course and month, view present/absent/unmarked totals and download a matching local PDF. Server scope protects children, options and downloads; changed links require a refreshed report. Teacher/admin report behavior is retained. Verified with 576 API checks, parent/browser/mobile checks and rendered PDF inspection. Next: parent learning-progress reports and saved monthly snapshots.

### Saved monthly progress snapshots — implemented locally

Parent Reports supports a frozen report per child/month, comparison between saved months and local historical PDF downloads. Current family links and school boundaries are enforced. The server suite passes 608 checks, including immutable feedback, duplicate saves and revoked access.


### Database curriculum library — implemented locally

Entitled schools can browse Robot Rescue and Story Studio v1. School admins import pinned drafts, assign active teachers and publish for enrolment. Both packs passed all six student exercise checks; software-only access, duplicate imports, teacher roles, foreign-school targets and add-on pause were tested in isolation.

### Database account list filters and reports — implemented locally

Admin Accounts supports search, role/status filters, filtered role totals and CSV/direct PDF downloads including linked profiles. Verified in both isolated schools with active/disabled filters, matching/empty states, reset and browser downloads.

### Database parent progress charts — implemented locally

Saved monthly learning and attendance charts have course and date-range filters and a dedicated PDF. New snapshots retain per-course counts. Older snapshots remain immutable. Verified the filtered charts and browser PDF downloads in two isolated schools.

### Local school onboarding

Implemented admin School setup with a course-specific readiness checklist. Verified the browser journey from a fresh school sign-in through a curriculum draft, teacher, publication, enrolment, teacher/student link and first scheduled session in an isolated database.

### Local backup and recovery drill

The Windows operator can capture an online SQLite backup, list encrypted local archives and restore a verified separate copy. Sessions are invalidated in the copy. Tested committed WAL data, post-capture changes, repeated restores and tamper rejection. Off-device recovery, retention and production backup scheduling remain open.

### Portable local recovery

Added passphrase-protected portable backup archives alongside Windows-profile backups. Verified the operator workflow between separate local sample installations, including wrong-passphrase and tamper rejection. No external storage target, automated schedule or production failover configured.

### Partner-school rehearsal and invitation tracking

Ran two fresh, fictional schools through enrolment and teacher/parent invitation acceptance. The software-only school published its own exercise; the add-on school imported Story Studio. Both scheduled a class, submitted and reviewed two attempts, marked attendance, opened parent feedback and downloaded a monthly progress PDF. Admin, teaching and submission steps used the API; the parent alert and PDF were verified through a local browser. No human usability study was performed. For a first-time tester, observe whether they discover the separate teacher–student assignment step and understand that publishing does not enrol students.

Admin → Accounts now distinguishes pending, expired, revoked and accepted invitations. Admins can revoke the currently displayed unused link and issue a new one. Tests cover cross-school access, stale replacements, role and CSRF protection, and acceptance retained across password recovery.
