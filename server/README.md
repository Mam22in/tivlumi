# Local database pilot

Run `node server/server.cjs` from the Tivlumi project, or run `start-database-pilot.ps1`. Requires Node 24 with `node:sqlite`. Open http://127.0.0.1:4180. It binds only to loopback and rejects other Host values. Docker and external services are not used.

The existing browser-storage demo stays at http://127.0.0.1:4174. **Its accounts, courses, schedules and reports are not automatically migrated.** The new pilot uses a separate database and clearly labeled sample accounts. This is the first backend migration slice, not a production launch.

## Try the full workflow

All sample passwords are `LocalSprout!2026`. Use the selector and “Fill sample details” on the sign-in screen.

1. `student@sprout.test`: open Friendly beginnings, enter `say("Hello")`, and run/submit. A new immutable attempt is saved each time.
2. Sign out. `teacher@sprout.test`: open Activities and save feedback on that attempt.
3. Sign out. `parent@sprout.test`: see Alex's work, progress and feedback. Other students and schools are excluded by the server.
4. `admin@sprout.test`: inspect school accounts and disable/re-enable a non-admin membership. Disabling immediately revokes sessions.
5. `owner@platform.test`: enable/disable each school's curriculum add-on, pause/restore school access, or inspect recent audit actions.
6. The corresponding `@willow.test` accounts use a different school. Reused student/course/lesson IDs are intentionally scoped by school. Willow starts without the curriculum add-on.

These credentials are public test credentials, not production secrets. Do not put real children's data into this pilot. Seed runs only against an empty database; restarting does not reset work.

## Implemented boundary

- Global users, separate school memberships, parent–child links, student enrolments and teacher student/course assignments.
- Composite school-scoped foreign keys and parameterized queries. The active school/role comes from the session and database, never from client-supplied role or student fields.
- Passwords hashed with scrypt, independent random salts, N=131072, r=8, p=1. Raw passwords are never persisted or logged.
- Random opaque session tokens; only SHA-256 token hashes are stored. HttpOnly and SameSite=Strict cookies, 8-hour absolute and 30-minute idle expiry, rotation on sign-in/membership switch, revocation on sign-out and membership disable.
- CSRF tokens on authenticated mutations; exact Origin and JSON checks including login; strict Host checks; no CORS wildcard; bounded request bodies; login throttling and a password-hashing concurrency cap.
- Curriculum access enforced on server lesson reads and submissions. Model solutions are omitted from student responses. Parents see saved work but cannot open lesson content or submit/review.
- Immutable attempt records, server-side constrained Tivlumi command validation (no evaluation of user JavaScript), teacher reviews with optimistic concurrency, retained history when curriculum access pauses.
- Audit records store actions and identifiers, not passwords or exercise text. Static routes are explicitly allowlisted; database files and legacy curriculum JavaScript are not served.

Cookie `Secure` is deliberately absent for this HTTP loopback-only test. HTTPS with Secure cookies is required before any hosted use. A separate HTTPS startup mode is available for local production rehearsals as described below.

## Database and recovery

Data lives in `server/data/pilot.sqlite` with SQLite WAL sidecars. Use the local recovery script below while the pilot is running. Do not copy just a live main database while ignoring its WAL.

From the **server** folder, in Windows PowerShell with Node 24 on the path:

```powershell
.\local-recovery.ps1 Backup
.\local-recovery.ps1 List
.\local-recovery.ps1 Restore -BackupId '<BaseName from List>'
```

Backup captures committed SQLite data, removes sign-in sessions from the copy only, checks integrity and foreign keys, and encrypts the archive with Windows CurrentUser data protection. Keep the archive private: it contains school records and account password hashes. Archives are stored in `server/recovery/archives`, outside the web server's public assets.

Restore authenticates and decrypts the selected archive and checks it before placing a separate plaintext SQLite database in `server/recovery/restored`. It does not switch the pilot or overwrite its live database. Protect or remove the restored file after inspection. Signing in again would be required if a restored copy were used. No automatic schedule is installed.

This is local recovery under the same Windows user profile. It is not an off-device disaster recovery plan: loss of the profile's decryption keys or of the disk can prevent recovery. Verify the operator workflow with `node test-recovery.cjs` (PowerShell 7 for the test harness); it uses disposable sample data, including a committed WAL transaction and a corrupted archive.

The original static preview must continue serving only `dist`, never the project root or server directory. No migration imports or silently trusts browser data.

## Validation

Run `node server/test.cjs`. Tests use an isolated in-memory database and a temporary disk database. They cover 576 HTTP/API assertions plus password salts, hashed tokens, audit events and restart persistence: unauthenticated access, invalid credentials/origin/CSRF, role and school isolation, guessed records, assignment revocation, missing curriculum entitlement, immutable attempts, stale reviews, logout/disable/pause expiry and membership switching. A temporary directory is removed only after verifying its resolved path under the OS temp directory.

Browser walkthrough verified a student submission, assigned-teacher feedback, and linked-parent access. The sample activity remains in the pilot database for review.

## Remaining production work

- Production email delivery and verification, privileged/shared-identity recovery and MFA/identity-provider choice.
- Remaining course builder features, remaining exports and existing data migration. The original demo still owns these workflows.
- Durable distributed throttling, operational monitoring, full audit policy, tested encrypted backups/recovery, migrations, production database choice and hosting.
- HTTPS, secret management, privacy/retention review, independent security review, real billing and country/currency decisions. No real billing or authentication provider has been connected.

References: [Node SQLite documentation](https://nodejs.org/docs/latest-v24.x/api/sqlite.html), [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

## Create accounts and manage assignments

Sign in as `admin@sprout.test` and open Accounts. Choose Create account, enter a unique test email and name, then select Student, Parent, or Teacher. Students receive a new profile and the selected course enrolments; parents receive selected child links; teachers receive selected student and course assignments. Both teacher selections must match for work to be visible.

A random test password is displayed once after creation. Save it before closing; it is not recoverable from this screen. No invitation email is sent and these accounts are for local testing. New Admin or Platform Owner accounts cannot be created here. Existing emails are rejected, not silently attached to another school.

Use Edit assignments on an existing account to change access. Empty selections remove access; saved attempts and feedback remain in the database. Changes apply on the next request. Stale assignment forms are rejected; close and reopen to load current choices. Disable account immediately ends its sessions.

Assignment revisions use an additive `assignment_versions` table, created idempotently without rewriting existing memberships. The account form preserves input on errors and remains open while switching browser focus. API checks include new-account login, linked-parent visibility, assigned-teacher review, cross-school rejection, duplicate email rejection and stale saves.

Browser verification also covered teacher account creation, saved assignments, removal of assignments, disabling the synthetic test account, and a 390px mobile form without horizontal overflow. The disabled Taylor Test Teacher account remains as a test record.

## Subscription capacity (local pilot)

Platform Owner → Schools now offers Starter (50 students / 5 teachers), Growth (200 / 15), and Scale (500 / 40), plus 0–1000 extra teacher seats. Existing schools default to Starter without changing any saved accounts. The curriculum add-on remains independent. No payment is taken and prices are not configured.

School Admin → Accounts shows current usage and remaining seats. Student usage counts distinct school student profiles with an active login, plus profiles that have no student login yet. Disabling every student login for a profile releases its seat. Teachers count distinct active user identities with active teacher membership. Parent and Admin accounts do not consume either type of seat. Pausing a school does not erase usage.

Creation and reactivation enforce limits inside the same database transaction as the account write. Concurrent creations cannot take the same final seat. Failed changes roll back the new profile, identity, membership, assignments and audit event together. Existing data is never deleted to fit a plan; an already over-capacity school must increase its plan or disable unused accounts. Existing profiles without logins still count; archive-profile controls are not yet in this pilot.

Only Platform Owner can change capacity. Updates are versioned to reject stale saves; downgrade and extra-seat reductions below current usage are rejected without altering the previous settings. Subscription settings persist in an additive school-scoped table. API tests cover exact limits, concurrent creation, reactivation, rollback, free parent accounts, extra seats, upgrades, stale updates and school isolation.

## Create a school and first admin

Sign in as Platform Owner, open Schools, and choose Create school. Enter the school name, admin name and a unique test email, then choose Starter/Growth/Scale, extra teacher seats and optional curriculum access. Creation saves the school, subscription and first admin in one transaction. Existing users are not silently linked to new schools. A school name is a display label; internal school IDs are unique.

Save the generated admin password from the confirmation before closing it. Sign out and enter that email and password manually on the same pilot sign-in page. New accounts are not added to the public sample-account selector. The new admin can create Student, Parent and Teacher accounts under Accounts. New schools start empty: no other school's students, work, courses or assignments are copied. Enabling curriculum access does not import content; curriculum import migration is still pending.

Creation is Platform Owner only, rate-limited, protected by CSRF and rechecks the owner session after password hashing. Duplicate-email races leave just one school. Failed creation does not leave partial school records. No emails, payments or deployment are performed. Password recovery is still pending.

## Build a school course

School Admin → Courses → Create course starts an unpublished draft. Manage course opens its title/publication settings and ordered lessons. Add each lesson with a title, goal, valid Tivlumi starter code and model solution; the server validates both programs. New lessons are appended; use Move up / Move down to save a different order. Unsubmitted lessons can be edited while the course is a draft. Lessons with any saved student work cannot be changed: add a new lesson for a revised exercise. Deletion, video uploads and advanced exercise types are not included in this slice.

Publish using the Published checkbox and Save course. At least one lesson is required. Under Accounts → Edit assignments, enrol students in the course and assign both students and the course to teachers. Enrolled students can open published lessons and submit; assigned teachers review attempts in Activities, and linked parents see their children's work. The server omits model solutions from student responses. Returning a course to draft blocks new student access but retains saved attempts and feedback.

School Admins create courses and control titles and publication. Assigned teachers can add and edit lessons in draft school-created courses. Curriculum packs cannot be edited or have their licensing removed through the builder. Writes use school-scoped checks and optimistic course versions; stale saves are rejected. The database gains an additive course_versions table. The original local demo remains unchanged.

## Teacher course authoring

An admin assigns a course to a teacher through Accounts → Edit assignments. Teacher → Courses shows every assigned course, even before students are assigned or enrolled. Manage lessons opens the builder. In a draft, teachers can append lessons and edit lessons without saved attempts. Published courses remain read-only until an admin returns them to draft. Teachers cannot create courses, rename courses, publish/unpublish, enrol students, or change curriculum packs.

Student work remains separately scoped to assigned students AND assigned courses. Giving a course author access does not reveal unassigned students or their attempts. Removing a course assignment immediately blocks further builder reads and writes, including stale open forms. Concurrent edits use the same course version as admin edits. Existing attempted lessons remain immutable. Tests cover teacher creation/editing of lessons, no-student course visibility, attempted-lesson rejection, admin-only controls, stale saves, cross-school denial and assignment revocation.

## Teacher review requests and admin decisions

Teacher → Courses → Manage lessons → Submit for admin review submits the saved draft and an optional note. At least one lesson is required. The request records its course version and locks all course/lesson edits while pending. School Admins see Awaiting admin review on the course card. In Manage course, inspect each lesson's instructions and expand View exercise code to inspect starter/model programs. Choose Request changes with required feedback, or Approve and publish with optional feedback.

Request changes unlocks the draft. Teachers read the feedback, save revisions and submit again. Approve and publish atomically approves that exact pending version and publishes it for enrolled students. Duplicate, stale, wrong-school and unauthorized decisions are rejected. Once a course has entered this workflow, publishing from draft requires a fresh review; the ordinary Published checkbox cannot bypass a change request. Admin-created courses with no review history retain direct publishing.

Review history retains request notes, requested versions, decision feedback, actor names and timestamps. It is a decision history, not a full content snapshot of old lesson versions. Removing teacher assignments blocks further access; admins can still resolve pending reviews. Existing submitted lessons remain immutable. No email notifications are sent in this slice.

Browser verification: Review practice — Local test was submitted by the sample teacher and approved by the sample admin. It remains published locally with no student enrolments, and its review history is available for inspection.

## Course review notifications

Teachers and School Admins have a Notifications section with an unread count. Admins see school course review requests; the submitting teacher sees approval/change-request decisions and feedback while still assigned to that course. Other teachers, students, parents and platform owners do not receive these review alerts.

Open course opens the current builder and marks that notification read. Mark as read/unread works independently for each membership and is saved in SQLite. Refresh notifications loads new events; returning focus to the window refreshes when no form is being edited. There is no background polling, push notification or email service.

Alerts are derived from committed review records, so existing review history is included and duplicate failed requests do not create alerts. Request alerts show the current review status, including already-resolved requests. Read markers are stored separately in notification_reads. Access is rechecked on list, open and mark actions; removing teacher course assignments hides those alerts, and reassigning restores their saved read state. Tests cover role/school/recipient scope, CSRF, read/unread persistence and revocation.

## Lesson ordering

Admins and assigned teachers can move lessons up or down in draft school-created courses. Each move saves immediately; save other unfinished form edits first. Published courses and pending reviews are locked. First/last boundary buttons are disabled, and keyboard focus follows the moved lesson.

The additive lesson_order table stores positions without changing lesson IDs, submissions or feedback. Existing lessons keep insertion order until reordered; new lessons append. Students receive the saved order after publication. Requests validate the complete unique lesson list, school ownership, assignment and course version. The 263-check suite covers invalid lists, stale writes, pending review locks, preserved attempts and student ordering. Browser verification confirmed immediate saving, persisted dashboard order and mobile fit. The unpublished Lesson order — Local test draft has no student enrolments.

## Lesson calendar (one-off sessions)

Open Calendar from Student, Parent, Teacher or School Admin. The desktop month grid supports selecting a day; the agenda lists dates, times, course, teacher and visible students. Mobile uses the month agenda with the same month controls. All times are shown and entered in the device time zone, named above the calendar and form; UTC timestamps are saved in SQLite. Refresh or return focus to load changes.

Admins and assigned teachers can schedule a published lesson for selected enrolled students. The selected teacher must be active and assigned both the course and every selected student. Teachers can manage only sessions allocated to themselves in currently assigned courses. Choose a future start and end, with a duration from 5 minutes to 8 hours. Overlapping teacher or student bookings are rejected; adjacent lessons are allowed. Upcoming sessions can be rescheduled or cancelled with stale-version protection. Cancellation retains the session and roster as a visible cancelled record, with no deletion of learning work. Past sessions cannot be changed here.

Students see only sessions they were selected for in their currently enrolled published courses. Parents see only their linked children and never classmates' names. Teacher roster names are restricted to current student assignments and enrolments. Admins see the whole school. Cross-school access, guessed session IDs, role changes and stale form saves are checked on the server. Curriculum entitlement is required to create/edit licensed sessions; calendar metadata stays available when the add-on is paused.

The additive scheduled_lessons and scheduled_students tables retain IDs for future attendance/recurring-series work. This slice does not send reminders, create weekly series or mark attendance. Existing browser schedules are not imported. The suite now has 319 checks, including calendar permissions, time validation, conflict rejection, cancellations, roster privacy and assignment revocation. Browser verification covered admin scheduling/rescheduling, parent visibility and mobile form/navigation fit. One sample Say hello lesson for Alex is saved for October 27, 2026, 17:00–18:00 Europe/Moscow.

## Weekly lesson series

In Calendar → Schedule a lesson, choose Every week and 2–24 sessions (including the first). The form previews the first/last dates. The same lesson, teacher, selected students and duration repeat weekly. The server generates dates in the device time zone recorded with the series, preserving local start time across daylight-saving changes. A missing or ambiguous clock time is rejected with the affected session number; choose another start time.

Series creation is atomic: every session is checked for permissions, enrolment and teacher/student conflicts. A conflict on any date rolls back all sessions, roster rows, series metadata and audit entries. Retrying an already-created series encounters the normal conflict checks. Existing one-off lessons are unchanged. Additive lesson_series and lesson_series_sessions tables retain the relationship, original session count, time zone and ordinal.

Calendars label each occurrence as Weekly series · Session N of M. Students and linked parents see only sessions allowed by their current access. Edit and Cancel affect only the selected upcoming occurrence; other occurrences remain unchanged. Use Manage weekly series for bulk changes (see below). Reminders and attendance are still pending.

Validation now includes 357 checks, covering spring/fall clock changes, invalid recurrence inputs, cross-school access, late-conflict rollback, parent/student visibility and independent occurrence edits/cancellation. Browser and mobile checks verified a four-session series for sample Alex, Wednesdays 17:00–18:00 Europe/Moscow, October 28 through November 18, 2026.

## Manage weekly series

On an upcoming weekly occurrence, choose Manage weekly series. Select This and later sessions (by original session number), or All upcoming sessions in the series. Past, in-progress and cancelled occurrences are excluded. The form lists the affected session numbers/current dates and gives an explicit count on its save/cancel button.

Change weekly dates and times sets the new first affected start/end using the displayed device time zone. Selected occurrences return to a weekly cadence in the series' stored time zone, preserving original ordinal gaps for skipped past/cancelled positions. This replaces individual timing exceptions among the selected sessions. Existing lesson content, teacher assignments, roster, IDs and student work are retained. To change a single occurrence's roster or teacher, use its individual edit control instead.

Cancel selected sessions retains them as cancelled calendar records. Both actions validate every affected session's current version and teacher/course access. Rescheduling revalidates every roster, course publication and entitlement and checks external schedule conflicts. Targeted old positions do not falsely block moves; proposed sessions remain weekly and cannot overlap each other. All changes and audit entries commit together or roll back. A concurrent edit, changed scope, inaccessible occurrence, invalid date or booking conflict leaves the whole group unchanged.

396 automated checks cover both scopes/actions, stale or duplicate version lists, tenant/role boundaries, moving onto another targeted occurrence's old position, later conflict rollback, assignment revocation and preserved past/cancelled records. Browser verification moved all four sample weekly classes to 18:00–19:00 Europe/Moscow, then cancelled sessions 3 and 4 only. October 28 and November 4 remain scheduled; November 11 and 18 remain visible as cancelled. The mobile form fits without horizontal scrolling. Lesson-change notifications are the next step; no email or push alerts are sent.

## Calendar notifications

Every school role now has Notifications. Students receive calendar alerts; parents also receive absence alerts; assigned teachers and school admins also retain course-review alerts. Upcoming scheduled lessons produce a reminder during the 24 hours before their start. Reminders stop appearing once a session starts, moves outside that window, or is cancelled.

The latest saved change for each session appears for 30 days after its update: Lesson schedule updated or Lesson cancelled. These are current-state alerts, not a complete change-history log. Existing modified sessions are included. Series updates create scoped alerts for each changed occurrence. New sessions beyond the reminder window have no alert until due. Dates, teacher and visible students are displayed with a link to the correct calendar day.

Read/unread markers persist separately for each membership. IDs include session version, so another schedule change replaces an older alert and starts unread. Mark/open actions recheck current school, role, enrolment, teacher assignment and parent–child links. Alerts never reveal classmates to parents or students. Failed/rolled-back writes produce no changes to alerts. Removing access hides related notifications; old version IDs cannot be marked.

Alerts are calculated on refresh, sign-in or returning window focus; there is no background scheduler, email or push delivery. View in calendar marks the current alert read and selects its date. Existing course-review alert behavior is retained. 443 tests plus browser checks cover due windows, cancelled/farther-away reminders, latest-version alerts, 30-day expiry, isolated read state, link/assignment revocation, and calendar navigation. Mobile layout checked at 390px.

## Attendance tracking

Teachers and School Admins can mark each saved roster student Present, Absent or Unmarked once a scheduled lesson starts. Open Mark attendance on a started Calendar session, or Attendance → Update attendance. Save each student's status independently. Upcoming/cancelled sessions cannot be marked. Unmarked clears the current status while retaining its version and update timestamp. Stale saves are rejected rather than overwriting another marker's update.

Attendance history is available to school roles with month and status filters. Month totals count student-session records before the status filter; each visible roster student has one record per started, non-cancelled session. Unmarked includes both never-marked students and explicitly reset marks. Parents see only linked children, students only themselves, teachers only their assigned sessions/students and current course enrolments, and admins the whole school. As with calendars, current enrolment and publication affect parent/student visibility. Existing history is retained when access is removed. Curriculum entitlement is not required to mark attendance for a previously scheduled lesson.

The additive attendance table references each saved session/student roster pair and stores status, version, marker and timestamp. Schedule versions and change alerts do not change when attendance is marked. Audit actions record updates. Attendance notifications are described below; report exports remain pending.

480 automated checks cover role and tenant access, lesson start/cancellation guards, roster ownership, stale teacher/admin updates, read scoping, link/enrolment revocation, reset-to-unmarked and preserved session versions. Browser checks verified teacher marking, parent history, absence filtering and mobile layout. A single past local fixture (attendance-practice-local, Say hello for Alex on October 25, 2026) is saved as Present so the workflow can be tested immediately.


## Attendance notifications

Parents receive an in-app alert for each linked child marked Absent in a started, non-cancelled lesson. View attendance history marks it read and opens that month with the Absent filter. Correcting the mark to Present or Unmarked clears the alert. A later absence mark starts a new unread alert.

Assigned teachers receive one reminder per finished lesson with visible unmarked students. Mark attendance opens that lesson directly. Completing all marks clears the reminder; partially marking or resetting attendance updates it with a new unread state. In-progress, upcoming and cancelled sessions do not produce these reminders.

Alerts respect current school, parent links, teacher assignments and enrolments. Read states are saved per membership. Refresh, sign-in or returning window focus loads changes; no email, push or background delivery is used. Unresolved attendance alerts have no age expiry.

Validation: 534 API checks passed, including recipient privacy, correction/reset behavior, read persistence, stale alert rejection and revoked access. Browser checks verified teacher reminder-to-marking, parent absence-to-history, and mobile fit. The local Alex fixture on October 25 is now Absent for previewing the parent alert. Everything remains local.


## Attendance reports and downloads

Teachers and School Admins can open Reports. Choose Student, Course, Month and Attendance status, then Apply filters. Clear Month or Reset filters for all months. Totals apply to every selected filter, including status. Records count each visible student per started, non-cancelled lesson; upcoming/cancelled sessions are excluded and Unmarked is distinct from Absent. Times and month boundaries use the named device time zone.

Download CSV and Download PDF save the exact loaded filtered snapshot, including filter labels and totals, without a print dialog or external service. Downloads recheck current server access and attendance; if records changed, refresh before retrying. CSV quotes fields, includes UTF-8 BOM and guards spreadsheet formula prefixes. PDFs use the existing local paginated renderer, preserving Unicode names as rendered text images (not searchable text). Empty reports can be downloaded with zero totals and an explicit empty message.

The report endpoint permits parents, teachers and admins and derives records/options from the existing school-scoped calendar. Teachers see their assigned sessions/students and current enrolments; admins see their school. Unknown or inaccessible student/course filters return no records. Invalid status, month and time zone inputs are rejected. Filters are kept only in memory per membership.

Validation: 558 API checks passed, including combined filters, empty results, tenant/role separation and assignment revocation. Browser verification covered teacher/admin reports, applied filters, empty state and mobile fit. CSV contents were inspected; a downloaded PDF was rendered and visually verified. Everything remains local.


## Parent attendance reports

Parents now have Reports with Child, Course and Month filters. All linked children is the default; choose one child to download an individual report. A blank month includes all months. Apply filters updates the records and present/absent/unmarked totals. Parents have a direct PDF download using the same local renderer and applied snapshot, without teacher controls or CSV actions. The PDF includes child/course/month labels, totals and lesson records.

Only current linked children with visible calendar records appear in rows and filter options. School boundaries, enrolments and publication rules are enforced through the server calendar scope. Unlinked children and classmates cannot be exposed by supplying guessed filter IDs. Removing a link removes the child's records/options on refresh and blocks downloading an outdated report. Empty reports remain available with zero totals.

Validation: 576 API checks passed, including one/multiple/no linked children, cross-school guessing, month/course filtering and link revocation. Browser checks verified parent navigation, child/course filtering, direct PDF download and mobile fit; the PDF was rendered and visually inspected. All data and files remain local.

## Monthly progress reports for parents

Open Reports, then Monthly progress. Select a currently linked child and month and apply the filters. Course progress counts first successful lesson submissions through that month against the current published outline and current enrolments; activities list first completions during the month. Feedback is grouped by the latest saved review date. Attendance shows present, absent and unmarked totals for started, non-cancelled lessons. Download progress PDF rechecks the family link and current report before saving all four sections locally. Past months are computed from current records, not frozen snapshots.

## Saved family progress reports

Under Parent → Reports → Monthly progress, apply the child and month filters, then choose Save snapshot for that month. The pilot stores one immutable copy per school, child and month in the local SQLite database. A current-month snapshot captures progress so far. A past month saved today reflects the records available today; its save date is recorded. Saving is manual and cannot overwrite an existing snapshot.

With at least two saved months, choose an earlier and later month to compare completed/available lessons, activities, feedback and all three attendance totals. Download a month’s PDF from its saved entry to use the original content, including the original feedback and attendance. Any currently linked parent of that child can access the saved history. Links are checked again for each list, save and download.


## Curriculum pack imports

In an add-on school, sign in as School Admin and open Curriculum. Browse Robot Rescue v1 or Story Studio v1 and expand the lesson outline. Import as draft copies the licensed lessons into this school and pins the version. Importing the same version again returns the original course. Choose an active school teacher, select Assign teacher, then Publish course. Enrol learners under Accounts; publishing alone grants no student access. Assigned teachers can preview individual lessons in Courses. Licensed pack content is read-only; schools can build and edit their own courses separately.

Pausing the add-on hides the library and denies pack imports, assignment/publication through the library, lesson reads and submissions. The school retains its imported courses and learning records. Bundles are stored server-side and are not served as static assets. Run node server/test-curriculum.cjs for the isolated two-school checks.


## Exercise notifications

Students and their linked parents see the latest teacher feedback on each reviewed attempt. View feedback opens that attempt under Activities. Editing feedback replaces its alert with a new unread version. An assigned teacher sees Review submission for each unreviewed retry (attempt 2 or later); saving a review clears it. Opening an alert marks it read only for the current membership. Refresh Notifications or return to the window to load updates. No email or push service is used. Access is checked against school, enrolment and current family or teacher assignments. The two-school browser test opens all three role-specific links and checks the focused attempt and read state.

## Filter and export school accounts

School Admin → Accounts: search names, emails, linked student names or courses and optionally choose a role and account status. Apply filters updates the account cards and active/disabled counts by role. Reset filters shows the full school list. Download CSV and Download PDF include the applied filter labels, counts and matching accounts with linked profiles and courses. Exports recheck the signed-in school admin and current account data. If records changed, refresh before downloading.

## Family progress charts

In Parent → Reports → Monthly progress, apply a child and use the charts under Saved monthly reports. Choose a course and inclusive start/end months; the charts show only saved months, ordered by month. Learning is completed versus available lessons. Attendance uses a common count scale across displayed months. Download trends PDF includes the selected charts, activity and review counts, and capture dates. Downloads recheck current parent access. Older snapshots without per-course attendance remain usable in All courses; the course-specific chart explains skipped older months. No saved snapshot is rewritten.

The trends panel includes Summary by course for the selected inclusive month range and course filter. Counts are grouped by stable course ID across saved months; matching course totals appear on the trends PDF. Months with an incomplete course breakdown are identified and their missing figures are not counted as zero.

The previous-period comparison in Parent trends uses the immediately preceding equal number of calendar months and the same child/course selection. Counts are grouped by course ID. Missing snapshots or unavailable course breakdowns are named; affected totals and deltas are unavailable rather than treated as zero. The comparison is included in Download trends PDF.

## School setup

An admin signing into a school with no courses lands on School setup. Existing admins can open School setup from their dashboard. Choose a setup course to track six steps using current school data: choose or create a course, assign an active teacher, publish with a lesson, enrol an active student, link that student to a teacher assigned to the same course, and schedule a non-cancelled lesson. Curriculum import is offered only with the add-on. The checklist opens the existing forms with role and course preselected where appropriate; it never creates accounts, publishes courses or schedules lessons automatically.

## Portable encrypted backups

Use this option when the archive should be recoverable without the Windows profile that created it. Run the following in PowerShell from the server folder with Node 24 installed:

```powershell
.\portable-recovery.ps1 Backup
.\portable-recovery.ps1 Restore -Archive 'D:\Backup\your-archive.sproutpack'
```

Backup asks for a new passphrase twice using hidden input, takes a consistent online database copy and removes sign-in sessions from that copy. Use a long, unique passphrase (minimum 16 characters) and keep it separately in a password manager. There is no reset or recovery key. The command prints the local archive path under recovery/portable. Nothing is uploaded, copied off the machine, or scheduled. To protect against disk loss, copy the encrypted .sproutpack file to separately stored media yourself.

To rehearse recovery, use a compatible Tivlumi installation and the restore command above with the archive's actual path. Enter the original passphrase. Restore verifies the archive authentication, database integrity, schema and references, then prints the path to a separate plaintext SQLite copy under recovery/restored. It does not replace the installation's active database. Keep that copy private. The same-profile Windows backup remains available through local-recovery.ps1; the formats are separate.

Format v1: scrypt with a random 16-byte salt (N=131072, r=8, p=1), AES-256-GCM with a random 12-byte nonce and authenticated format header. The encrypted format is independent of the Windows profile. This in-memory pilot utility supports database copies up to 256 MiB and temporarily stages plaintext in the local recovery directory. Use a trusted device with sufficient memory, disk space and protected storage. Abrupt process or machine failure may leave staging files. Run node test-portable-recovery.cjs for a local transfer drill using synthetic data.

## Automatic local backups (Windows)

Run **backup-schedule.ps1** from the server folder in PowerShell without arguments for the frequency/time/retention prompts. You can re-run it to change the same schedule. Alternatively:

```powershell
.\backup-schedule.ps1 Configure -Frequency Daily -At 18:00 -Keep 7
.\backup-schedule.ps1 Configure -Frequency Weekly -Day Friday -At 18:00 -Keep 4
.\backup-schedule.ps1 Configure -Frequency Hourly -EveryHours 6 -Keep 12
.\backup-schedule.ps1 Status
.\backup-schedule.ps1 RunNow
.\backup-schedule.ps1 Disable
```

The installed Windows task is scoped to the current user and pilot folder. Daily/weekly times follow Windows local time. Hourly starts about one minute after configuration. Runs require the computer to be on and the same user signed in (a locked session is fine); missed starts are requested when available. Neither the website nor Codex needs to be open. Status includes the next start, last start and Windows result code (0 after a successful run). Disable stops future triggers without removing files.

Only generated encrypted archives in **recovery/scheduled-archives** are rotated. After a new capture passes database checks and the saved ciphertext decrypts successfully, the oldest qualifying scheduled copies beyond the limit are removed. Manual backups, portable archives and restored files are kept separately. Lowering the limit takes effect after the next successful capture. There is no network transfer. To list or recover a scheduled copy:

```powershell
.\local-recovery.ps1 List -Scheduled
.\local-recovery.ps1 Restore -Scheduled -BackupId '<BaseName from List>'
```

The schedule uses same-Windows-profile encryption. Use portable backups separately for disk loss or migration. Run `node test-scheduled-backup.cjs` to exercise rotation and failure handling in a disposable database.


## Invitations and account recovery

School Admin → Accounts → Invite teacher or parent creates a local account with the selected assignments and reserves a teacher seat if applicable. Copy the private invitation and open the entire URL on the same computer. The link lasts 48 hours. The recipient sets a password (12–256 characters) and signs in with the invited email. No password is given to the admin and no email is sent. Existing emails cannot be claimed by invitation.

Use Replace invitation link for an outstanding invitation. For an existing eligible account choose Create recovery link; this link lasts 30 minutes. Recovery is admin-assisted, not an anonymous email lookup. Treat links as private: whoever has one can set the account password. A replacement invalidates the prior link; successfully changing the password revokes all sessions for that identity. Closing or refreshing the recipient form requires reopening the original URL. Admins, owners, disabled users and identities with multiple memberships cannot be recovered by a school admin. Disabling the account or pausing its school invalidates outstanding links.

Only a SHA-256 token digest is stored. The local URL carries the secret in its fragment; the recipient form clears it from the visible address and submits it by same-origin POST. Validation and consumption are rechecked together after password hashing. Recovery copies strip outstanding links along with sessions. Test with node server/test-access-links.cjs and the two-school browser drill.

## Invitation status in Accounts

The invited teacher or parent’s account card shows Pending with the local expiry time, Expired, Revoked, or Accepted with the acceptance date. Accepted means the recipient set a password, not that they attended a lesson or subsequently signed in. Ordinary accounts have no invitation badge. A password reset does not erase acceptance. Refresh Accounts to fetch the latest state.

Revoke invitation cancels the currently displayed unused link; it does not disable the account or remove assignments. A stale revocation cannot cancel a replacement link. Choose Create new invitation after expiry or revocation. Disabling an invited account or pausing its school invalidates its unused link. An invited account still occupies its normal seat until disabled.

Admin Accounts also filters by Invitation status: Pending, Expired, Accepted or Revoked. Apply filters combines it with search, role and account status. Any invitation status includes accounts that were never invited; a specific invitation status excludes them. The role summary and local CSV/PDF exports use the same matching accounts. Reset filters clears every filter.

## Teaching desk

Teacher → Overview is the default teacher landing screen. It shows the earliest assigned non-cancelled lesson that has not ended (including an in-progress one), with a link to its calendar day. The review queue includes every unreviewed attempt in the teacher’s activity scope, oldest first, and labels retries. Review opens that exact submission; saving feedback removes it from the queue. Reviewed work stays under Activities.

## Family overview

Parents land on Overview. Use Child when multiple children are linked. Each view shows the selected child’s next non-cancelled lesson (or current lesson), their most recently reviewed exercise, and distinct completed lessons across their enrolled published courses. Read feedback opens the specific attempt. Monthly progress opens the selected child’s report. With no linked child, the overview explains how to request a link.

## Student overview

Student → Overview opens My learning. Start lesson opens the next unfinished exercise in an available course. Continue lesson prioritizes an unfinished exercise with a saved attempt and restores its most recent submitted code. Next class opens the scheduled day. Teacher feedback shows the latest review; Improve my code opens that specific reviewed attempt, even when a later attempt exists. Run & submit attempt saves a new attempt and preserves the original. Reviewed work remains in Activities; a new retry appears on the assigned teacher’s Teaching desk.

## Student lesson workspace

The lesson dialog shows the exercise goal and the feedback for the source attempt beside the code editor (stacked on mobile). Previous attempts lets a learner explicitly load an earlier submitted version and its feedback. Run & submit / Run & resubmit creates a new attempt; progress and teacher queues refresh after saving. Unsent changes prompt before closing, pressing Escape, replacing the editor contents or leaving the page. The result area distinguishes a saved attempt from a goal-completing attempt; command output is shown when available.

## Rehearse a clean production installation

Run the existing server entry point with Node 24 and the following environment variables. The HTTPS listener binds to loopback on the port in the configured origin (443 by default). Keep the HTTP demo and its database separate.

| Variable | Value |
|---|---|
| NODE_ENV | production |
| SPROUT_ORIGIN | Canonical HTTPS origin, e.g. https://localhost:4443 |
| SPROUT_DATABASE | Absolute path to a new SQLite file in an existing private, writable directory |
| SPROUT_TLS_KEY and SPROUT_TLS_CERT | Absolute paths to PEM files for the configured hostname |
| SPROUT_OWNER_EMAIL | Private platform owner email, first startup only |
| SPROUT_OWNER_PASSWORD_FILE | Path to a private UTF-8 file containing a unique 16–256 character password, first startup only |

Restrict the TLS key, database directory and bootstrap password file to the operator and service account. Run `node server.cjs` from this directory. Sign in as the owner and use Schools to create the first school and its administrator. Remove the bootstrap password file and unset the two owner settings after successful initialization. Restarts use the existing production database. A prototype or pilot database is rejected.

Run `node test-production.cjs` for an isolated clean-install drill. OpenSSL must be on PATH or supplied through OPENSSL_BIN. The drill uses a temporary certificate, generated password and disposable database. Running the drill does not initialize the live installation.

### Authenticator setup for privileged accounts

Production mode also requires SPROUT_MFA_KEY_FILE, an absolute path to a private file containing exactly 32 random bytes encoded as 64 hex characters. For example, run the following once in the private service configuration directory:

    node -e "require('node:fs').writeFileSync('mfa.key',require('node:crypto').randomBytes(32).toString('hex'),{flag:'wx',mode:0o600})"

On Windows, restrict the file ACL to the service account and authorized operators. Keep a protected backup of this key separate from database backups and restore both together. Retain the same key across restarts. Keep the service clock synchronized.

The first production login for a platform owner or a user with an active admin membership requires adding the displayed key to an authenticator (time based, SHA-1, six digits, 30 seconds). Confirm a code and store the eight single-use recovery codes privately. Later logins require a password and either a fresh authenticator code or a recovery code. A challenge lasts five minutes and allows five guesses. Starting another password sign-in cancels earlier pending challenges for that user. Password recovery does not remove MFA. There is no self-service factor reset if all codes and the authenticator are lost.

For the production recovery rehearsal, run `node test-mfa-browser.cjs --restore` from this directory with local Playwright, Chrome, OpenSSL and Poppler's pdftoppm available. It creates a temporary production-mode school, backs up the database into a passphrase-protected portable archive, and saves the MFA key separately. It stops the source and restores the archive and key into a fresh application directory with no bootstrap credentials. The checks cover stale sessions, fresh owner/admin authenticator sign-ins, and a linked parent's saved PDF before and after restore. Both exports use the same browser clock for comparison because PDFs print their generation time. The drill uses synthetic records and discards the temporary installation.

### Back up or restore the configured production database

From the server directory, use a private local destination outside the application tree. The backup reads SPROUT_DATABASE, checks the production database identifier, and creates a passphrase-encrypted archive. PowerShell prompts for the passphrase.
  
    .\portable-recovery.ps1 -Production -Action Backup -RecoveryDirectory C:\CodeSproutRecovery

Use the archive path printed by Backup when restoring:

    .\portable-recovery.ps1 -Production -Action Restore -Archive C:\CodeSproutRecovery\portable\YOUR-ARCHIVE.sproutpack -RecoveryDirectory C:\CodeSproutRestored

Restore verifies the archive and writes a uniquely named SQLite copy. Point SPROUT_DATABASE at the returned restoredCopy and supply the separately backed-up SPROUT_MFA_KEY_FILE before startup. Recovered users sign in again. Keep the archive passphrase and MFA key available to the recovery operator. This portable archive format supports SQLite files up to 256 MiB.

### Schedule production backups and local alerts on Windows

Set SPROUT_DATABASE to the existing production database. Choose a private local recovery directory for this installation, then run the following from the server directory as the Windows operator who will run the tasks:

    .\production-backup-schedule.ps1 Configure -RecoveryDirectory C:\CodeSproutRecovery -EveryHours 24 -Keep 7
    .\production-backup-schedule.ps1 Status -RecoveryDirectory C:\CodeSproutRecovery

Configure prompts for an archive passphrase on first use and protects the scheduler credential with the current Windows user’s DPAPI. Keep an independent copy of that passphrase and a separate backup of the MFA key. Reconfigure with the same directory to change the interval (1–168 hours) or retention (1–365 verified archives). The first trigger is about one minute after configuration. Use Run for an immediate capture or Disable to stop both tasks.

Each run decrypts and verifies the saved archive before pruning older scheduled copies. A failed run keeps the last verified timestamp. An independent hourly task checks for failure or a backup more than 30 minutes past its interval and displays a local desktop warning while the issue persists. Status shows both failure and overdue information. Both tasks run under the signed-in Windows operator; use an always-on service and an independent monitor before unattended hosting. An offline machine cannot raise its own alert. Restore a scheduled .sproutpack using the production Restore command above.

### Private local test inbox

In the HTTP pilot, school admins can open Test inbox after creating an invitation or password recovery link in Accounts. Messages use the school name and the website origin, and remain in the local SQLite database. The inbox is visible only to admins of the message's school. It simulates delivery without an external mail service.

Use Simulate delivery failure before issuing a link to test a failed delivery. Clear the setting to allow the next automatic retry, or select Retry delivery immediately. Retries preserve the original single-use token and expiry; revoked, expired, replaced or used links cannot be delivered again. A delivered message is not duplicated on retry. While the local server is running it checks for due messages every five seconds. Automatic retries run after delays of 30 seconds, two minutes and ten minutes. Due times survive restarts. After three unsuccessful retries, admins can retry manually. The inbox shows the next retry time, delivery time or reason delivery stopped.

The production HTTPS rehearsal enables this feature only when SPROUT_TEST_INBOX=1 and the configured origin is loopback. It is disabled by default in production mode. Test inbox content includes private access links, so use fictional records for rehearsals. Database recovery clears the test inbox together with old account links.

Run test-local-mail.cjs with local Playwright and Chrome available for browser checks of delivery failure, retry, invitations and password recovery, plus access denial across schools and invalid link handling.

## Hosted deployment preparation

The Linux single-server deployment is documented in [deploy/README.md](../deploy/README.md). Set SPROUT_TRANSPORT=loopback-proxy only behind the supplied local Caddy proxy. SPROUT_PORT selects the internal loopback port; the public SPROUT_ORIGIN remains HTTPS. Direct TLS remains the default. Production now drains requests on SIGTERM/SIGINT, checks database availability in its health endpoint and sends HSTS. Run node server/test-deployment.cjs for the proxy and lifecycle checks.

## Courses beyond programming (local platform)

In Admin → Courses, create a draft or open Manage course. In Add a lesson, choose a lesson type. Assigned teachers can edit drafts through Manage lessons and request admin review as before. Publishing, student enrolment, teacher assignments, school isolation, calendars and reports use the existing controls.

- Coding exercise: existing command playground and server-checked model solution. Existing lessons keep this type automatically.
- Reading: plain-text content up to 30,000 characters; students acknowledge completion.
- Video or audio: upload an MP4/WebM video or MP3/WAV/OGG audio file, up to 10 MB per lesson. A transcript or accessible lesson notes are required. Files are stored in the local SQLite database, included in database backups, and served only to authorized lesson viewers. No external streaming or email service is used. Students acknowledge completion; viewing time is not measured.
- Multiple-choice quiz: one question with two to six unique choices per lesson. The correct answer is private and grading happens on the server. Add several quiz lessons for more questions.
- Written assignment: students submit up to 4,000 characters and can revise/resubmit. Assigned teachers choose Request changes or Approve as complete when sending feedback. Only approved attempts count toward progress. The approval date determines the completion month; editing feedback does not move that date.

Submitted work is immutable: lessons with attempts cannot be rewritten or changed to another type. Add a new lesson instead. Saved monthly snapshots remain frozen. Automatic course conversion, document uploads, assignment file attachments, rich-text editing, and multi-question quizzes are not part of this release.

Run `node server/test-lesson-types.cjs` for the mixed-subject and school-isolation checks.

## Languages

The sign-in, password and classroom pages are available in French, Arabic and English. The picker is in the page header and is shared with the school office. Until a person chooses, pages use French, then the language set in the school's office settings.

Write page text in English inside `` Tr`…` `` or `Tr('…')` and add the French and Arabic wording to `server/public/app-text.js`. Values such as names are placed after translation and never change. Run `node server/test-language.cjs`: it fails when a text has no translation.

## Import PDF and Word materials locally

Admin → Courses → Import PDF / Word opens an upload and preview wizard. Upload a text-based PDF, .docx, or ZIP course pack (5 MB maximum), edit the course title and each extracted section, choose Reading, Written assignment, Coding exercise, or Quiz per section, split/combine/reorder/remove sections, and select Save course as draft. Embedded JPEG, PNG, GIF, and WebP images in Word documents are extracted, shown in the preview, and displayed with the saved lesson. A ZIP pack groups Word files by lesson folder and attaches matching Scratch `.sb3` files for download. Tivlumi does not execute or edit Scratch projects. No curriculum add-on is required. Publishing and assigning teachers/students remain separate actions. Assigned teachers can then edit the imported draft in the regular builder.

The separate Scratch import database can be opened on port 4191 with `node server/scratch-import-pilot.cjs`. It uses only `server/data/scratch-import.sqlite` and stays bound to `127.0.0.1`.

PDF pages become separate sections so page boundaries are visible during review. Single Word files use Heading 1–3 styles and outline levels as lesson boundaries; explicit page breaks stay marked within their section. ZIP lesson folders become one lesson per Word document, preserving internal headings as labels in the lesson text. Matching `.sb3` Scratch archives are validated as data and stored as lesson downloads. Embedded raster pictures are validated, stored within the school's local database, and served only to users who can open that lesson. Pictures are capped at 12 per Word file, 1 MB each, and 5 MB total across a course import; Scratch projects and pictures together are capped at 5 MB. Tables remain in their original position in the extracted flow and are flattened to text. Long sections split near paragraph boundaries when possible. Maximum: 100 PDF pages, 50 resulting lessons, 200,000 extracted characters, and 25 MB expanded package contents. Scanned PDFs require OCR elsewhere; encrypted PDFs and legacy .doc files are rejected. Equations, reading order, and layout may need manual review. No AI, external conversion service, or document macros are used.

The original document is stored in the local SQLite database and can be downloaded from the course builder by authorized admins/assigned teachers. Students and other schools cannot download it. An upload preview is tied to the school and admin account, expires in one hour, and can be saved once. Expired uploads are removed on the next import or server start; starting another preview replaces that admin's previous preview. Original sources for saved courses remain with the course and are included in database backups.

The importer requires Python 3.10+ and the pinned PDF dependency:

```powershell
python -m pip install -r server/requirements-import.txt
```

Set `TIVLUMI_PYTHON` to the interpreter containing that dependency. The local Windows development runtime is detected when available; otherwise the importer uses python (Windows) or python3. DOCX extraction uses Python's standard-library ZIP/XML tools. The worker runs without a shell, has a 20-second timeout, bounded upload/extraction sizes, and a two-worker concurrency limit. Run `node server/test-course-import.cjs` to verify extraction, drafts, permissions, downloads and replay prevention.
