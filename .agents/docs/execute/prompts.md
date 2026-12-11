# Crygle Academy: prompts for every task

Put this file at `.agents/docs/execute/prompts.md`. It holds the prompt to paste for Task 1 to Task 12, and a few reusable prompts.
Task 0 has its own prompt (in the Task 0 execute file). Start here after Task 0 is approved.

## How to use

1. Do one task at a time. Open a **new chat/session** for each task, so the agent starts with a clean context and reads the documents again.
2. Create the Git branch first (the prompt names it). Merge only after your review.
3. Paste the prompt. Let the agent work. When it sends the report, review it with `05-quality.md` (Part 1.4 below is a short version).
4. If something fails, use the **Fix prompt** (Part 1.2). If it is good, merge, tag, and go to the next task.

## Things this file decides (the agent records them in `decisions.md`)

- **Audit log table** is created in Task 2, not later, because user management and Task 3 already need it.
- **The first bill** at approval (ADM-5) and after fee entry (STU-7) cannot be built before the bills table exists. In Tasks 3 and 4 the enrollment becomes active without a bill. In Task 5 a repeat-safe "generate bills" action creates every missing bill for active enrollments with a fee. Then ADM-5 and STU-7 are complete.
- **The Excel import** is a dashboard screen with preview and confirm (`SPEC.md` 1.4), parsed on the server with one Node library (`exceljs`, reused later for the Excel export). Python is not used. This replaces the Python idea in `02-architecture.md` and the `student-import` skill. The agent updates those two files in Task 4.
- **Hosting** is not chosen yet. Task 12 asks you to choose.

---

# Part 1. Reusable prompts

## 1.1 Standard footer (already included in every task prompt)

```
Rules for every task:
- Follow AGENTS.md and .agents/README.md. Stay inside the scope in 01-scope.md.
- Do not invent business rules. If a rule is missing or two documents disagree, stop and ask me.
- Add only the libraries named in this prompt. Ask before adding any other.
- Use fake data only. Never commit secrets, .env.local, private-data/ or reference/.
- Work on the named branch, in small commits.
- Update .agents/docs/progress.md at the end, and decisions.md for every decision or assumption.
- Send the report in this format, then stop and wait for my approval:
  Report: every "Done when" ID with pass or fail (and the evidence for any fail);
  versions or libraries added; choices you made that were not in the files;
  problems and how you fixed them; files changed outside the expected list;
  anything I must decide before the next task.
```

## 1.2 Fix prompt (when a check fails)

```
Task review result for <task name>: these checks failed or are not good enough:
<paste the IDs and what you saw>

Fix only these points, on the same branch. Do not add anything else.
Run the full checks again (pnpm lint, pnpm typecheck, pnpm test, and supabase db reset if the database is involved).
Send a short report: which IDs you fixed, how, and which tests prove it. Then stop.
```

## 1.3 "Detail the outline" prompt (before Tasks 5, 6, 7 and 8)

Use the "Part A" prompt of those tasks. They follow this pattern: the agent writes the detailed spec, you read and edit it, then you approve, then "Part B" builds it.

## 1.4 PM review in short

1. Run: `pnpm install`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `supabase db reset` (when the database changed).
2. Open the screens as each role. Forbidden actions must fail, not only be hidden.
3. Try wrong input: empty field, zero, wrong date order, a double click.
4. `git ls-files` shows no secrets, no `reference/`, no `private-data/`, no `.xlsx`.
5. `package.json` has no library you did not approve.
6. `progress.md` and `decisions.md` are current.
7. Merge and tag: `git merge <branch>`, `git tag task-N-done`.

---

# Part 2. Task prompts

---

## Task 1: Core tables

Branch: `task-1-core-tables`

```
TASK 1: Core database tables.

Branch: create task-1-core-tables from main.

Read in this order:
1. AGENTS.md and .agents/README.md
2. .agents/docs/00-project-brief.md, 01-scope.md, 02-architecture.md, 05-quality.md
3. .agents/docs/04-data-model.md (the main source for this task)
4. .agents/docs/03-rules-and-roles.md (roles and permission matrix)
5. .agents/docs/06-kickoff.md (Task 1 section)
6. .agents/skills/db-migration/SKILL.md (follow it exactly)
7. .agents/skills/business-rule-tests/SKILL.md (for the SQL test style)

Build, as SQL migrations in supabase/migrations/, following 04-data-model.md:
- Extensions (btree_gist) and all enums.
- Tables: profiles, app_settings, programs, students, registrations, registration_attempts,
  class_groups, enrollments, enrollment_status_history.
- All columns, types, defaults, foreign keys, unique indexes (including the partial ones),
  check constraints and indexes exactly as in the data model.
- The trigger that writes enrollment_status_history on insert and on status change.
- The trigger that blocks update and delete on enrollment_status_history.
- Row level security ON for every table, with policies for founder, admin and mentor from the RLS
  table in 04-data-model.md. No policy for anon. A disabled profile (is_enabled = false) gets no access.
- A helper function to read the current user's role from profiles, used by the policies.
- supabase/seed.sql: the 4 programs, one app_settings row, and FAKE demo data
  (invented names only): 3 class groups, about 12 students, enrollments in every status.
  Also 3 fake local login users (one founder, one admin, one mentor) for local development only,
  with a comment that they must never exist in production.
- SQL tests in supabase/tests/ (pgTAP or plain SQL, your choice, record it) that prove:
  each constraint, each trigger, and RLS for founder, admin, mentor, a disabled user and anon.
- Add a pnpm script "db:test" that runs the SQL tests.

Not in this task: bills, payments, sessions, journals, expenses, audit_log, month tables,
storage buckets, any app screen, any login code. Do not create tables that are not listed above.

Allowed new libraries: none.

Do not: use floats for money; skip RLS on any table; edit an applied migration (add a new one);
put real data anywhere.

Done when:
- T1-1 supabase db reset runs clean from zero.
- T1-2 Every table listed has RLS on (a test lists tables without RLS and finds none).
- T1-3 The unique rules work: same student + same class group refused twice; status graduated without
  class group or finish date refused; wrong date order refused; phone not 9 to 15 digits refused;
  fee below 0 or above 1.000.000.000 refused; dedupe_key and source_key unique.
- T1-4 Changing an enrollment status writes a history row. Updating or deleting a history row fails.
- T1-5 RLS as each role matches the matrix: mentor reads no students or enrollments; admin cannot
  change app_settings; anon reads and writes nothing; a disabled user gets nothing.
- T1-6 pnpm db:test, pnpm lint, pnpm typecheck and pnpm test pass.
- T1-7 04-data-model.md is updated if you had to differ from it (and I approved it in the report).

Then use the standard rules and report format from AGENTS.md / the footer I gave in prompts.md part 1.1,
and stop and wait for my approval.
```

---

## Task 2: Login and roles

Branch: `task-2-login-roles`

```
TASK 2: Login, roles, user management, audit log table.

Branch: create task-2-login-roles from main (after Task 1 is merged).

Read in this order:
1. AGENTS.md and .agents/README.md
2. .agents/docs/00-project-brief.md, 01-scope.md, 02-architecture.md, 05-quality.md
3. .agents/docs/03-rules-and-roles.md (permission matrix)
4. .agents/docs/04-data-model.md (profiles, audit_log, RLS)
5. .agents/docs/SPEC.md section 7 and the "How to use this file" part
6. Skills: .agents/skills/add-module/SKILL.md, db-migration/SKILL.md,
   business-rule-tests/SKILL.md, prototype-to-ui/SKILL.md
7. The prototype for the look of the login and the app shell: reference/prototype/ (look only)

Build:
1. Migration: audit_log (insert-only, with the trigger), and a database function write_audit(...)
   used by every later action, in the same transaction as the change. RLS: founder and admin read, nobody updates.
2. Supabase Auth login (email + password) in the Next.js app, with session handling in the
   server (use the official @supabase/ssr pattern). Login page in Indonesian.
3. src/lib/permissions.ts: the permission matrix from 03-rules-and-roles.md as pure functions
   (can(role, action)), with tests. Every server action will use it.
4. src/lib/auth: get the current user and role on the server; a guard that refuses disabled users.
5. Route protection: (dashboard) routes need login. (public) routes stay open and do not import any auth code.
6. App shell for the dashboard: sidebar with only the items the role may use (items for modules
   not yet built are hidden or marked "coming soon"). Mentor sees a different menu.
7. User management screen (Founder only): list users, create a user with a role (founder, admin,
   mentor), enable or disable a user, edit a mentor profile (name, email). Creating a user uses
   the Supabase admin API on the server only (service key, never in the browser).
   Every change writes an audit row.
8. In SPEC.md section 7, write the detailed version with check IDs AUTH-1 and up (replace the outline).
   List them in your report so I can confirm.

Allowed new libraries: @supabase/supabase-js, @supabase/ssr, zod.

Not in this task: registration page, students, anything about money, schedule or teaching.

Do not: check permissions only in the UI; expose the service key to the browser; let the (public) group import auth code.

Done when (add the AUTH IDs you write in SPEC.md; these must be covered):
- AUTH-1 A user can log in and out. Wrong password shows a clear Indonesian message.
- AUTH-2 Pages under the dashboard redirect to login when there is no session.
- AUTH-3 A disabled user cannot log in, and an already logged-in disabled user loses access.
- AUTH-4 Menus show only what the role may use. A tested direct request to a forbidden page or action is refused by the server for Admin and Mentor.
- AUTH-5 Only the Founder can open user management and create, enable or disable users. Admin and Mentor are refused on the server.
- AUTH-6 Creating a user, changing a role and disabling a user each write an audit row (who, when, what).
- AUTH-7 The permission matrix tests cover every row of the matrix in 03-rules-and-roles.md.
- AUTH-8 The service key appears only in server-only files (a check, for example a grep test, proves it).
- AUTH-9 pnpm lint, typecheck, test, db:test and build pass.

Then use the standard rules and report format (prompts.md part 1.1) and stop for my approval.
```

---

## Task 3: Registration and acceptance

Branch: `task-3-registration`

```
TASK 3: Standalone registration page and the acceptance pages in the dashboard.

Branch: create task-3-registration from main (after Task 2 is merged).

Read in this order:
1. AGENTS.md and .agents/README.md
2. .agents/docs/00-project-brief.md, 01-scope.md, 02-architecture.md
   (especially "Standalone registration page"), 05-quality.md
3. .agents/docs/SPEC.md section 1 (Admissions) and the "Words used here" part
4. .agents/docs/03-rules-and-roles.md and .agents/docs/04-data-model.md
   (registrations, registration_attempts, students, enrollments)
5. Skills: add-module, business-rule-tests, prototype-to-ui, db-migration (only if you need a migration)
6. The prototype, for the look and the labels of the registration page and the inbox: reference/prototype/

Build (SPEC.md section 1, parts 1.1 to 1.3 and the rules; NOT the Excel import, that is Task 4):
1. The public registration page at /daftar, in src/app/(public)/, with its own layout.
   Fields and required rules exactly as in SPEC 1.1. The server checks consent and required fields.
   It must not import any dashboard, auth or session code.
2. One server route (or action) for the submit, using the service key, that only inserts into
   registrations and registration_attempts (and creates the student and the pending enrollment
   as SPEC says). It cleans the phone to digits, builds the dedupe key from normalized name + phone
   + program, ignores a duplicate, hashes the IP with REGISTRATION_IP_SALT (never store the raw IP),
   and refuses the 11th submission within one hour per IP hash.
3. A thank-you state and clear Indonesian error messages on the public page.
4. Dashboard registration inbox (Founder and Admin): table, newest first, live status, status filter,
   detail view with the original answers (read-only).
5. Approve dialog: class group, monthly fee (whole rupiah above 0), start month. It finds or creates
   the student (name + phone), makes the enrollment active, and writes the status history.
   Approving twice changes nothing. Reject sets the status to rejected and keeps the row in the inbox.
6. Every approve and reject writes an audit row.
7. A small admin screen or form to create class groups (name, program, mentor, optional WhatsApp group URL),
   because the approve dialog needs a class group to choose. Keep it minimal, SPEC section 4 will grow it later.
8. Rules in src/features/admissions/rules.ts as pure functions with tests (normalize, dedupe key,
   phone cleaning, fee rules, rate limit decision).

Important change: the first bill in ADM-5 depends on the bills table, which is built in Task 5.
In this task, approve makes the enrollment active and creates no bill. Write this as a note
in SPEC.md under ADM-5 and in decisions.md. Task 5 completes it.

Allowed new libraries: none (use zod, already added).

Not in this task: Excel import, bills or payments, student list screens (Task 4).

Do not: let the public page read any dashboard table; store a raw IP address; edit the registration answers after submit.

Done when:
- ADM-1, ADM-2, ADM-3, ADM-4 pass.
- ADM-5 passes except the first bill (noted as completed in Task 5).
- ADM-6, ADM-7, ADM-8, ADM-11 pass.
- T3-1 A Mentor cannot open the inbox, and the server refuses it.
- T3-2 /daftar works with the dashboard code deleted from the page's import tree (a check or a clear import list proves it).
- T3-3 Audit rows exist for approve and reject.
- T3-4 pnpm lint, typecheck, test, db:test and build pass.
- T3-5 The page and the inbox match the prototype's look and Indonesian labels.

Then use the standard rules and report format (prompts.md part 1.1) and stop for my approval.
```

---

## Task 4: Student data and Excel import

Branch: `task-4-students`

```
TASK 4: Student data pages and the Excel import.

Branch: create task-4-students from main (after Task 3 is merged).

Read in this order:
1. AGENTS.md and .agents/README.md
2. .agents/docs/00-project-brief.md (the Excel file section), 01-scope.md, 02-architecture.md, 05-quality.md
3. .agents/docs/SPEC.md section 2 (Student data) and section 1.4 (Excel import)
4. .agents/docs/03-rules-and-roles.md and 04-data-model.md (enrollments, status history, "Excel import mapping")
5. Skills: add-module, business-rule-tests, prototype-to-ui, student-import
6. The prototype: the "Data siswa" screens, reference/prototype/app/page.tsx, app/domain.ts, app/student-lifecycle.ts

Build:
1. Student list (Founder and Admin): columns, search by name or WhatsApp, filters (status, class group,
   program, needs review), server-side pagination.
2. Add student and edit forms with all validations of SPEC 2.2 (WhatsApp 9 to 15 digits, class group and fee
   rules for Aktif and Lulus, date order, fee range). Same name in the same class group refused.
3. Status change with history: every change adds a history row with a time; history is shown in the form.
   Default finish date to today on rejected, graduated and stopped.
4. "Needs review" list for active enrollments with fee 0 or no class group, and a way to fix them.
5. Duration text rules (table in SPEC section 2) as pure functions with tests for every case.
6. Excel import screen (Founder and Admin) following SPEC 1.4 and the student-import skill, with these
   changes: it runs as a dashboard screen (upload, preview, confirm), parsed on the server with ONE
   Node library (exceljs). Keep the parsing and mapping as pure functions in
   src/features/students/import/ with tests. Dry run is the preview. Nothing is saved before confirm.
   Mapping, skipped rows and warnings exactly as in the skill and the data model. Safe to run twice.
   Never log names or phone numbers.
   Use a FAKE test file with the same shape as the real one (empty rows, bad phones, siblings with
   the same phone, repeated student in two programs, every status, "UI/UX Design Advance").
7. Update .agents/skills/student-import/SKILL.md and 02-architecture.md so they say the import is a
   dashboard feature using exceljs and Python is not used. Record it in decisions.md.
8. Every create, edit, status change and import writes an audit row.
9. Note: the "bill for the start month" part of STU-7 depends on Task 5. In this task a student
   leaves "needs review" when fee and class group are filled. Task 5 adds the bill. Write this in SPEC.md under STU-7.

Allowed new libraries: exceljs.

Not in this task: bills, payments, schedule, teaching.

Do not: use a phone number as an ID; save anything before the import confirm; commit any real file.

Done when:
- STU-1 to STU-6, STU-8, STU-9, STU-10 pass.
- STU-7 passes except the bill (completed in Task 5).
- ADM-9 and ADM-10 pass (preview with reasons, cancel saves nothing, same file twice makes no duplicates).
- T4-1 Admin and Founder can use the pages. A Mentor is refused on the server.
- T4-2 The fake import file test covers every case listed in point 6.
- T4-3 Audit rows exist for create, edit, status change and import.
- T4-4 pnpm lint, typecheck, test, db:test and build pass.
- T4-5 The screens match the prototype's look and Indonesian labels.

MILESTONE: after my approval I will show the client registration and student data.

Then use the standard rules and report format (prompts.md part 1.1) and stop for my approval.
```

---

## Task 5, Part A: Detail the payments spec

Branch: `task-5-payments-spec` (docs only)

```
TASK 5A: Write the detailed spec for Class payments and invoices. No code in this step.

Branch: create task-5-payments-spec from main (after Task 4 is merged).

Read: AGENTS.md, .agents/README.md, 00, 01, 02, 03, 04, SPEC.md (sections 1, 2 and 3),
decisions.md (especially "Assumptions in force" about proof of payment, invoices and month lock),
and the prototype: reference/prototype/app/ (look for bills, payments, invoices, payment windows,
communications and reminders; also the tests folder).

Task: replace the outline of SPEC.md section 3 with a detailed spec in the same style as sections 1 and 2:
user stories, screens with fields, rules, and numbered "Done when" checks with IDs PAY-1 and up.
Cover:
- Bill list and bill detail for Founder and Admin (filters by month, class, status).
- Generate bills: a repeat-safe action. Also finishes ADM-5 and STU-7 (bill for the start month).
- Accept payment form (amount, date, method, note). No file upload (decided).
- Part payments, no overpay, retry-safe (request id), void with a reason (Founder only), bill amount edit with
  reason (Founder only unless I change it), the optional fee update, the settled time.
- Payment windows per class and month, due date default.
- Opening bills at cutover (fake data now), and the opening cash balance entry.
- PDF invoice (only when fully paid), the invoice number format.
- wa.me message for an invoice and for a reminder: number cleaning, message text, button behavior.
- What the Mentor must never see.
- Month lock effects on payments (use the assumption in decisions.md).
- Audit rows for each action.
Also list the table and function changes this needs, comparing with 04-data-model.md (bills, payments,
bill_amount_changes, payment_windows, opening_balances, record_payment, void_payment, change_bill_amount,
is_month_locked, bill_balances view). Do not change the data model yet; list differences only.
Also list any questions where the prototype and our documents disagree.

Allowed to edit: SPEC.md section 3 only, progress.md, decisions.md.
No code, no migrations.

Done when:
- PAY checks are specific and testable (each one can pass or fail).
- Every rule from 03-rules-and-roles.md about billing appears in at least one check.
- A list of open questions for me is at the end of your report.

Report: a short summary of the section, the open questions, and the list of data model differences. Then stop.
```

I review the new section, answer the questions, and then run Part B.

## Task 5, Part B: Build payments and invoices

Branch: `task-5-payments`

```
TASK 5B: Build Class payments and invoices.

Branch: create task-5-payments from main.

Read in this order:
1. AGENTS.md and .agents/README.md
2. .agents/docs/00, 01, 02, 03, 04, 05
3. .agents/docs/SPEC.md section 3 (the detailed version I approved) and decisions.md
4. Skills: db-migration, add-module, business-rule-tests, prototype-to-ui
5. The prototype's bill, payment and invoice screens: reference/prototype/

Build, in this order, one commit group each:
1. Migrations: payment_windows, bills (with the partial unique indexes and is_opening), bill_amount_changes,
   payments (with the void constraint and the trigger that blocks delete and other edits), opening_balances,
   the bill_balances view, the functions record_payment, void_payment, change_bill_amount, is_month_locked
   (and month_reopenings if the function needs it). Functions follow the db-migration skill
   (security definer, search_path, role check, row lock, audit in the same transaction). RLS for each table as in 04.
   SQL tests for constraints, functions and RLS for each role.
2. Rules in src/features/payments/rules.ts (pure) with tests, using the business-rule-tests list (money, billing,
   payments, bill amount edit, month lock, invoice number, wa.me number cleaning and message).
3. Generate-bills action (repeat-safe). Finish ADM-5 and STU-7: approving a registration, or filling fee and class group,
   makes the bill for the start month. A "generate this month" button creates the missing bills for all eligible enrollments.
4. Screens: bill list, bill detail, accept payment form, void (Founder), bill amount edit (as the spec says),
   payment windows per class and month.
5. Invoice PDF (only when fully paid) with the academy data from app_settings. Choose ONE PDF library and record it.
6. wa.me button for invoice and reminder as the spec says. The system sends nothing by itself.
7. Opening bills and the opening cash entry for the cutover (works with fake data now).
8. Audit rows for every money action. A Mentor sees no bill, fee or parent phone anywhere.

Allowed new libraries: one PDF library (your choice, ask me if unsure, record in decisions.md).

Not in this task: proof upload, expenses, monthly reports, schedule, teaching.

Do not: delete payments; use floats for money; calculate balances in the app when the view or function should do it;
skip the row lock in record_payment.

Done when:
- Every PAY check in SPEC.md passes.
- ADM-5 and STU-7 are now fully passing, including the bill.
- T5-1 Two payments sent at the same time for one bill cannot overpay (a test proves it).
- T5-2 The same request id sent twice saves one payment.
- T5-3 Void reopens the balance and clears the settled time; a voided payment stays visible and marked.
- T5-4 The invoice PDF opens, shows the right numbers, and is blocked until the bill is fully paid.
- T5-5 The wa.me link has the right international number (leading 0 becomes 62) and the encoded message.
- T5-6 Admin cannot void; Mentor cannot open any money page (server refuses).
- T5-7 pnpm lint, typecheck, test, db:test and build pass.

Then use the standard rules and report format (prompts.md part 1.1) and stop for my approval.
```

---

## Task 6, Part A: Detail the schedule spec

Branch: `task-6-schedule-spec` (docs only)

```
TASK 6A: Write the detailed spec for Class schedule. No code in this step.

Branch: create task-6-schedule-spec from main (after Task 5 is merged).

Read: AGENTS.md, .agents/README.md, 00, 01, 02, 03, 04, SPEC.md (sections 1, 2, 3, 4),
and the prototype schedule code and tests: reference/prototype/app/ (look for schedule, sessions,
recurring generator, holidays, conflicts, PDF).

Task: replace the outline of SPEC.md section 4 with a detailed spec in the same style, check IDs SCH-1 and up:
- Class groups screen (name, program, mentor, WhatsApp group URL, active), now full (Task 3 made a minimal one).
- Recurring generator: month, weekdays, times, holiday dates to skip, mentor, room, mode. Repeat-safe.
- Calendar or list view by week and month, filters by class and mentor.
- Conflict rules (database and app, as in 04-data-model.md).
- Per-session reschedule and cancel (state cancelled keeps the row).
- Which parts are "basics" (build in Task 6B) and which are "polish" (Task 9): schedule PDF and nicer views.
- Permissions: Founder and Admin manage; Mentor reads own sessions only.
- Audit rows.
List table and constraint differences against 04-data-model.md, and the questions where the prototype and our documents disagree.

Allowed to edit: SPEC.md section 4 only, progress.md, decisions.md. No code, no migrations.

Report: summary, open questions for me, data model differences. Then stop.
```

## Task 6, Part B: Build the schedule basics

Branch: `task-6-schedule`

```
TASK 6B: Build the Class schedule basics.

Branch: create task-6-schedule from main.

Read in this order: AGENTS.md, .agents/README.md, .agents/docs/00, 01, 02, 03, 04, 05,
SPEC.md section 4 (the version I approved), decisions.md.
Skills: db-migration, add-module, business-rule-tests, prototype-to-ui.
The prototype schedule screens: reference/prototype/

Build "basics" only (the SCH checks marked basics in SPEC.md):
1. Migration: class_sessions with the exclusion constraint (btree_gist), RLS (Founder and Admin full, Mentor read own),
   SQL tests.
2. Rules in src/features/schedule/rules.ts (pure, with tests): the recurring generator, holiday skipping,
   conflict detection (same normalized class name overlapping on the same date refused; different names allowed;
   touching times allowed), time zone handling (Asia/Jakarta).
3. Screens: class groups (full), the generator, the session list or calendar, reschedule, cancel.
4. Audit rows for generate, reschedule and cancel.

Not in this task: schedule PDF, polish views (Task 9), journals and attendance (Task 7).

Allowed new libraries: none, unless a calendar view needs one: ask me first.

Do not: delete sessions (cancel keeps the row); generate duplicates when run twice.

Done when: every basics SCH check passes, plus
- T6-1 Generating the same month twice creates no duplicate sessions.
- T6-2 Overlap rules behave as written, including touching times and different class names.
- T6-3 A Mentor sees only own sessions; the server refuses writes.
- T6-4 pnpm lint, typecheck, test, db:test and build pass.

Then use the standard rules and report format (prompts.md part 1.1) and stop for my approval.
```

---

## Task 7, Part A: Detail the teaching spec

Branch: `task-7-teaching-spec` (docs only)

```
TASK 7A: Write the detailed spec for Teaching. No code in this step.

Branch: create task-7-teaching-spec from main (after Task 6 is merged).

Read: AGENTS.md, .agents/README.md, 00, 01, 02, 03, 04, SPEC.md (sections 1 to 5),
and the prototype teaching code and tests: reference/prototype/app/teaching.ts, the mentor screens,
the Broadcast tab, and the attendance and journal tests.

Task: replace the outline of SPEC.md section 5 with a detailed spec, check IDs TCH-1 and up:
- Mentor home: own classes and sessions.
- Session journal: fields (material, submaterial, indicator, obstacle, solution, note, teaching hours), draft and submit rules.
- Attendance: roster rules (who is on the roster), values, draft then submit, unchecked is not absent.
- After submit: edit needs a reason, journal_revisions snapshot.
- Monthly recap and the flag rule (2 or more absences, or under 75% with at least 3 recorded meetings, submitted journals only).
- Broadcast tab: the copy-ready group report text and the class WhatsApp group link.
- The mentor_class_students view: exactly which columns the Mentor may see.
- Founder and Admin monitoring screens.
- Permissions and audit.
List data model differences and questions where the prototype and our documents disagree.
Include my open point: what "teaching hours" (jp) means and whether it should be a number.

Allowed to edit: SPEC.md section 5 only, progress.md, decisions.md. No code, no migrations.

Report: summary, open questions for me, data model differences. Then stop.
```

## Task 7, Part B: Build teaching

Branch: `task-7-teaching`

```
TASK 7B: Build Teaching.

Branch: create task-7-teaching from main.

Read in this order: AGENTS.md, .agents/README.md, .agents/docs/00, 01, 02, 03, 04, 05,
SPEC.md section 5 (the version I approved), decisions.md.
Skills: db-migration, add-module, business-rule-tests, prototype-to-ui.
The prototype's mentor screens: reference/prototype/

Build:
1. Migrations: session_journals, attendance_records, journal_revisions (insert-only), the view
   mentor_class_students, RLS so a Mentor reads and writes only their own classes. SQL tests for every role.
2. Rules in src/features/teaching/rules.ts (pure, with tests): roster eligibility, submit rules, attendance
   percent and flag, recap, group report text.
3. Mentor screens: own classes, journal form, attendance, submit, edit after submit with reason, monthly recap,
   Broadcast tab. Founder and Admin monitoring screens.
4. Audit rows for submit and edit after submit.
5. A Mentor never sees a fee, bill or parent phone: prove it with tests on the view and the screens.

Allowed new libraries: none.

Do not: count an unchecked student as absent; let a submitted roster change; give a Mentor select access to students or enrollments.

Done when: every TCH check in SPEC.md passes, plus
- T7-1 Mentor sees only own classes; another mentor's data is refused by RLS (SQL test) and by the server.
- T7-2 A student with 2 absences, and one under 75% with at least 3 meetings, are flagged; one with fewer than 3 meetings is not.
- T7-3 Submit is refused with a missing indicator or a missing attendance value or a future session date.
- T7-4 pnpm lint, typecheck, test, db:test and build pass.

Then use the standard rules and report format (prompts.md part 1.1) and stop for my approval.
```

---

## Task 8, Part A: Detail finance and exports

Branch: `task-8-finance-spec` (docs only)

```
TASK 8A: Write the detailed spec for Finance and exports. No code in this step.

Branch: create task-8-finance-spec from main (after Task 7 is merged).

Read: AGENTS.md, .agents/README.md, 00, 01, 02, 03, 04, SPEC.md (sections 3 and 6),
decisions.md (month lock assumption), and the prototype finance code and tests: reference/prototype/app/
(expenses, categories, monthly summary, reports).

Task: replace the outline of SPEC.md section 6 with a detailed spec, check IDs FIN-1 and up (expenses) and EXP-1 and up (exports):
- Expenses list and form, categories (Founder adds), edit, cancel and restore with a reason, history.
- Monthly summary numbers: billed, unpaid, received, expenses, mentor honor, net cash, opening cash, closing cash.
  Say exactly how each is calculated (received by payment date, voided and cancelled excluded).
- Month lock, reopen with a reason, close again; what is blocked when a month is locked (use the assumption, list every action).
- The frozen month_summaries row, when it is created (at month end, how: a scheduled job or on first open), and that it never changes.
- Exports: monthly PDF and Excel layout (fixed layout), file names, storage in the reports bucket, Founder only.
- All-time summary on demand.
- Audit rows.
List data model differences and the questions where the prototype and our documents disagree.

Allowed to edit: SPEC.md section 6 only, progress.md, decisions.md. No code, no migrations.

Report: summary, open questions for me, data model differences. Then stop.
```

## Task 8, Part B: Build finance and exports

Branch: `task-8-finance`

```
TASK 8B: Build Finance and exports.

Branch: create task-8-finance from main.

Read in this order: AGENTS.md, .agents/README.md, .agents/docs/00, 01, 02, 03, 04, 05,
SPEC.md section 6 (the version I approved), decisions.md.
Skills: db-migration, add-module, business-rule-tests, prototype-to-ui.
The prototype finance screens: reference/prototype/

Build:
1. Migrations: expense_categories (seed Honor mentor, Operasional, Lainnya), expenses, expense_history (insert-only),
   month_reopenings (if not created in Task 5), month_summaries, the reports storage bucket (private, Founder only).
   RLS: Founder only for all finance tables. SQL tests for every role.
2. Month lock: use is_month_locked in the write functions of payments, expenses and bill edits (finish what Task 5 started),
   with tests.
3. Rules in src/features/finance/rules.ts (pure, with tests): net cash, summary numbers, month boundaries in Asia/Jakarta.
4. Screens (Founder only): expenses, categories, month summary, close and reopen with a reason.
5. Frozen summary creation, as the spec says.
6. Exports: monthly PDF and Excel (.xlsx, use exceljs). Fixed layout. Stored in the reports bucket. Download buttons.
7. All-time summary on demand.
8. Audit rows for every finance action.

Allowed new libraries: none (exceljs and the PDF library already exist).

Do not: let Admin or Mentor read any finance table; change a frozen summary; count voided payments or cancelled expenses.

Done when: every FIN and EXP check in SPEC.md passes, plus
- T8-1 Net cash = payments received minus expenses for the month, in a test with voids and cancels.
- T8-2 A locked month refuses new, edited and voided payments and expenses and bill edits; the Founder can reopen it with a reason.
- T8-3 The frozen summary stays the same after a later correction in the current month.
- T8-4 The Excel and PDF open and show the same numbers as the screen.
- T8-5 Admin and Mentor are refused on the server for all finance and export actions.
- T8-6 pnpm lint, typecheck, test, db:test and build pass.

Then use the standard rules and report format (prompts.md part 1.1) and stop for my approval.
```

---

## Task 9: Polish

Branch: `task-9-polish`

```
TASK 9: Polish: schedule PDF, schedule views, and all screen states.

Branch: create task-9-polish from main (after Task 8 is merged).

Read: AGENTS.md, .agents/README.md, 00, 01, 02, 05, SPEC.md (all sections),
the "polish" checks of section 4 in SPEC.md, skill prototype-to-ui, and the prototype: reference/prototype/

Build:
1. Schedule PDF and the nicer schedule views marked as polish in SPEC.md section 4.
2. Go through EVERY screen of the app. For each one, make sure it has: loading, empty, error and no-permission states,
   clear Indonesian messages, working buttons (no dead buttons), and server-side pagination on every list.
3. Compare each screen side by side with the prototype. Write a table in your report: screen, matches prototype yes/no,
   differences, and whether each difference is a decision I must confirm.
4. Check small screens (phone width) for the pages staff are likely to use on a phone: the registration page,
   the inbox, the payments screens.
5. Basic accessibility: labels on fields, keyboard use, readable contrast.

Allowed new libraries: none.

Not in this task: any new feature. If you find something missing, list it for me instead of building it.

Done when:
- T9-1 The schedule PDF opens and matches the schedule shown on screen.
- T9-2 Every screen has the four states (checked by the table in your report).
- T9-3 No button or link does nothing.
- T9-4 The phone width check passes for the three named areas.
- T9-5 pnpm lint, typecheck, test, db:test and build pass.

Then use the standard rules and report format (prompts.md part 1.1) and stop for my approval.
```

---

## Task 10: Audit and security review

Branch: `task-10-security`

```
TASK 10: Audit and security review.

Branch: create task-10-security from main (after Task 9 is merged).

Read: AGENTS.md, .agents/README.md, 00, 02, 03, 04, 05 (security basics), and all migrations, actions and routes in the code.

Also add a simple read-only audit log viewer at /dashboard/audit (Founder and Admin can read, Mentor refused). Paginated table with filters by date and action type. No new libraries.

Do:
1. Audit coverage: list every action that changes payments, students, enrollments, bills, expenses, settings, users or months.
   For each, show the audit row it writes (who, when, what, reason). Add the missing ones. Add a test that fails when a
   write action has no audit row.
2. RLS review: for EVERY table and EVERY role (founder, admin, mentor, disabled, anon) write a test matrix from
   03-rules-and-roles.md. All forbidden actions must fail.
3. Role-by-action test on the server: every server action and route is called as each role. Forbidden ones are refused.
4. Secrets: confirm the service key is only in server-only files, .env.local is not in Git, no secret in the history
   (check git history), and the registration salt is not exposed.
5. Inputs and uploads: all inputs validated on the server (zod), no raw SQL built from user text, error messages show no internals.
6. Logs: no phone numbers or raw IP addresses in logs.
7. Dependencies: run the audit command, list known problems and fix or explain each.
8. Public page abuse: confirm the rate limit, dedupe and consent checks work, and the page cannot read dashboard data.

Do not: add features. Fix problems, add tests, and report.

Allowed new libraries: none (a test helper only if I approve).

Done when:
- T10-1 The audit coverage test exists and passes.
- T10-2 The RLS matrix test covers every table and role and passes.
- T10-3 The server role-by-action test passes.
- T10-4 No secret in Git or its history. No service key in client code.
- T10-5 The dependency audit has no unexplained high or critical problem.
- T10-6 A written findings list: what you found, fixed, and what I must decide.
- T10-7 pnpm lint, typecheck, test, db:test and build pass.

Then use the standard rules and report format (prompts.md part 1.1) and stop for my approval.
```

---

## Task 11: Real data and rehearsal

Branch: `task-11-cutover`

```
TASK 11: Cutover preparation and rehearsal. You prepare; I handle all real data myself.

Branch: create task-11-cutover from main (after Task 10 is merged).

Read: AGENTS.md, .agents/README.md, 00 (data and cutover, Excel file), 01, 02, 04, 05, SPEC.md sections 1.4, 2, 3 and 6,
and README.md.

Rule: you never see, read, import or ask for real student, payment or cash data. I run the real steps myself.

Do:
1. Write docs/runbook-cutover.md with numbered steps for me to follow, for the first day of the chosen month:
   (a) set the opening cash balance, (b) import the real student file (dry run first, read the preview, then confirm),
   (c) fill fee and class group for every "needs review" student, (d) enter the opening bills (the student list and
   amounts must add up to the unpaid total), (e) generate the first month's bills, (f) create the user accounts,
   (g) check lists for each step with the expected numbers.
2. Write docs/runbook-compare-month.md: how to compare one old month from the spreadsheet with the same month in the
   system (billed, received, expenses, net cash), and how to read the differences.
3. Prepare a staging environment plan: a separate Supabase project with FAKE data so I can rehearse the runbook. List the
   exact commands and environment variables. Do not use the client's production project.
4. Add small helpers if the runbook needs them (for example a "needs review" counter, a check that opening bills add up to a
   given total), with tests. No new features beyond that.
5. Write a restore-test guide: how to restore a backup into a scratch project and check it.

Allowed new libraries: none.

Do not: ask for real data; connect to any production service; skip the dry run in the runbook.

Done when:
- T11-1 The runbook has numbered steps and an expected number or check for each step.
- T11-2 I could follow the rehearsal on staging with the fake file without asking you anything (your report says what you tested).
- T11-3 The compare-month runbook has a worked example with fake numbers.
- T11-4 The restore guide is complete.
- T11-5 pnpm lint, typecheck, test, db:test and build pass.

Then use the standard rules and report format (prompts.md part 1.1) and stop for my approval.
```

After this task, I (PM) do the rehearsal on staging myself, then the real cutover with the real file.

---

## Task 12: Deployment and handoff

Branch: `task-12-deploy`

```
TASK 12: Deployment plan and handoff package.

Branch: create task-12-deploy from main (after Task 11 is merged and I finished the rehearsal).

Read: AGENTS.md, .agents/README.md, 00 (handoff), 01, 02 (deployment and ownership), 05, README.md, docs/runbook-cutover.md.

Rule: the hosting is not chosen. Do NOT choose it and do NOT deploy anything. You write; I decide and deploy.

Do:
1. Compare 2 or 3 hosting options for a Next.js app that fit a small client in Indonesia: monthly cost estimate,
   region, how deploys work, how easy the handoff to the client's own account is, limits that could matter
   (for example file size, build time, cron jobs). Put it in docs/hosting-options.md with your recommendation and the risks.
2. After I choose, prepare the configuration for that host (and only that), the environment variable list for production,
   the domain setup steps for the app and for the standalone registration URL, and the Supabase production setup steps
   (region, backups on, auth settings, storage buckets, running migrations).
3. Finish README.md for the client: how to deploy, how to apply migrations, how to restore a backup, how to change keys
   and passwords, how to add and disable users, how to read the audit log, and how to do the monthly close.
4. Write a one-page guide per role (Founder, Admin, Mentor) in Indonesian, in docs/guides/.
5. Write docs/handoff-checklist.md: the client's accounts, who pays what, what the client receives (source code, README,
   guides), the trial-period plan (old spreadsheet next to the new system), and the sign-off list per module.
6. Write docs/after-launch.md: how to report a problem, what is a bug and what is a change request, and the note that
   support after handoff is not part of version 1.

Allowed new libraries: none.

Do not: deploy; create accounts; put any secret in any file; promise support that the scope excludes.

Done when:
- T12-1 hosting-options.md exists and I chose an option.
- T12-2 A person who has never seen the project can deploy by following README.md (your report lists what you checked).
- T12-3 Guides for the three roles exist in Indonesian and are one page each.
- T12-4 The handoff checklist covers accounts, payments for plans, deliverables, the trial period and the sign-off list.
- T12-5 No secret in any file or in Git.

Then use the standard rules and report format (prompts.md part 1.1) and stop for my approval.
```

After this task I deploy with the agent's guide, run the trial period, get the sign-off, and hand over.

---

# Part 3. Quick map

| Task | Branch | Needs from you before | You check after |
| --- | --- | --- | --- |
| 0 | task-0-scaffold | Tools, Docker | T0-1 to T0-11 |
| 1 | task-1-core-tables | Task 0 merged | RLS and constraints tests |
| 2 | task-2-login-roles | Task 1 merged | Role refusal on the server |
| 3 | task-3-registration | Task 2 merged | Public page and inbox |
| 4 | task-4-students | Task 3 merged | Student pages and import with a fake file |
| 5A, 5B | task-5-payments-spec, task-5-payments | Answer the spec questions | Money tests, invoice, wa.me |
| 6A, 6B | task-6-schedule-spec, task-6-schedule | Answer the spec questions | Conflict rules |
| 7A, 7B | task-7-teaching-spec, task-7-teaching | Answer the questions (teaching hours) | Mentor sees only own data |
| 8A, 8B | task-8-finance-spec, task-8-finance | Answer the questions | Net cash, month lock, exports |
| 9 | task-9-polish | Task 8 merged | The screen table |
| 10 | task-10-security | Task 9 merged | The matrix tests |
| 11 | task-11-cutover | Client's real cutover month | You rehearse on staging |
| 12 | task-12-deploy | Hosting choice, client accounts | You deploy and hand over |
