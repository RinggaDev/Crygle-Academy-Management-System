# Progress

The agent updates this file at the end of every task. Keep it short and current.

## Status

Phase: Task 12 Part 1 (Hosting options, README, role guides, handoff & after-launch docs) complete on `task-12-deploy`. Waiting for PM host choice (T12-1) before host-specific config.

## Done

- [x] Task 12 (Part 1): Deployment plan & handoff docs (`docs/hosting-options.md`, `README.md`, `docs/guides/{founder,admin,mentor}.md`, `docs/handoff-checklist.md`, `docs/after-launch.md`) — T12-2..T12-5 ready; T12-1 pending PM host choice
- [x] Task 14: Repository Health & Security Audit (`.gitignore` updated with `*.zip`, `Thumbs.db`, `desktop.ini`; removed 3 tracked `.zip` files and `.agents/artifact/` from Git index; verified zero secrets in current tree & history, zero real client data, `.agents/` & `docs/` tracked, `pnpm install --frozen-lockfile` clean, `lint`, `typecheck`, `test` (94), `db:test` (230), `build` pass) — T14-1..T14-5 pass

- [x] Task 13: UI Audit Fixes & Dashboard Overhaul (shadcn `select`/`calendar`/`popover`/`checkbox` + `MonthPicker`/`DatePicker`/`SelectField` replacing all native controls across all forms, `wa.me` Course Technical Overview button on approved registrations in `/dashboard/admissions`, Founder-only `/dashboard/settings` with Programs `is_active` toggle + `app_settings` editor + audit rows, `/dashboard` Ringkasan overhaul with 4 cards for Founder / 3 for Admin / simple welcome for Mentor + pure SVG donut + Perlu perhatian + follow-up table with `Catat bayar` / `Ubah nominal`) — T13-1..T13-6 pass
- [x] Task 11: Cutover preparation (`docs/runbook-cutover.md`, `docs/runbook-compare-month.md`, `docs/staging-plan.md`, `docs/runbook-restore.md`, `checkOpeningBillsReconciliation`, `countNeedsReviewEnrollments` + unit tests) — T11-1..T11-5 pass
- [x] Task 10: Security & audit review (`/dashboard/audit` read-only paginated viewer for Founder/Admin, `11_security_and_audit_matrix.test.sql` audit coverage + full RLS matrix across Founder/Admin/Mentor/Disabled/Anon, `security-role-matrix.test.ts` server actions + API routes + secret boundary checks, dependency & Git history audit) — T10-1..T10-7 pass
- [x] Task 9: Schedule PDF (`/api/schedule/pdf` + `pdf-lib` + `pdf.test.ts` + `Unduh PDF jadwal` button), `loading.tsx`/`error.tsx` coverage across all dashboard routes (`dashboard`, `admissions`, `users`, `students`, `payments`, `schedule`, `my-classes`, `journals`, `teaching`, `finance`, `exports`), side-by-side prototype comparison & mobile width audit — T9-1..T9-5 pass
- [x] Task 8B: Finance & exports (`20261209000001_finance_and_exports.sql` `expense_categories`, `expenses`, `expense_history`, `month_summaries`, private `reports` bucket, Founder-only RLS, month lock, atomic RPCs, pure rules, `pdf-lib` & `exceljs` & recap CSV exports, `/dashboard/finance`, `/dashboard/exports`) — FIN-1..FIN-8, EXP-1..EXP-5, T8-1..T8-6 pass
- [x] Task 8A: Detailed `SPEC.md` section 6 (Finance & exports `FIN-1..FIN-8`, `EXP-1..EXP-5`) on `task-8-finance-spec`

- [x] Task 7B: Teaching (`20261208000002_teaching_journals_attendance.sql` `session_journals`, `attendance_records`, `journal_revisions` insert-only, `mentor_class_students` view, RLS + `save_session_journal_with_audit` RPC, pure rules & tests, `/dashboard/my-classes`, `/dashboard/journals`, `/dashboard/teaching`) — TCH-1..TCH-10, T7-1..T7-4 pass
- [x] Task 7A: Detailed `SPEC.md` section 5 (Teaching `TCH-1..TCH-10`) on `task-7-teaching-spec`

- [x] Task 6B: Class schedule basics (`20261208000001_class_sessions_schedule.sql` `session_tsrange` + `class_sessions` + `btree_gist` exclusion + soft-cancel trigger + atomic RPCs, 20 pgTAP tests, pure schedule rules + actions tests, `/dashboard/schedule` UI with class groups, recurring generator, month/week calendar, list view, reschedule, soft-cancel, and Mentor read-only own sessions) — SCH-1..SCH-10, T6-1..T6-4 pass
- [x] Task 6A: Detailed `SPEC.md` section 4 (Class schedule) on `task-6-schedule-spec`, approved and merged into `main`

- [x] Task 5B: Class payments & invoices (`20261207000002_payments_and_billing.sql` tables, `bill_balances` view, `record_payment`, `void_payment`, `change_bill_amount`, `is_month_locked`, `ADM-5`/`STU-7` first-bill completion, pure billing/invoice/`wa.me` rules, `pdf-lib` server PDF route `/api/invoices/[billId]/pdf`, `/dashboard/payments` UI with cutover saldo awal) — PAY-1..PAY-14, ADM-5, STU-7, T5-1..T5-7 pass
- [x] Task 4: Student data pages & Excel import (`/dashboard/students` list with server-side search/filters/pagination, add/edit student modal with status history, needs-review quick fix, `/dashboard/students/import` upload/preview/confirm using `exceljs`, `20261207000001_students_and_import_rpcs.sql`, updated `02-architecture.md`, `04-data-model.md`, `SPEC.md` `STU-7` note, and `student-import/SKILL.md`) — STU-1..STU-10, ADM-9..ADM-10, T4-1..T4-5 pass
- [x] Task 3: Standalone registration & dashboard acceptance (`/daftar` standalone public page + `POST /api/daftar`, `20261205000002_admissions_rpcs.sql` atomic RPCs + `registrations_immutable`, `/dashboard/admissions` inbox, read-only detail view, approve & reject with audit rows, minimal class group creator) — ADM-1..ADM-8, ADM-11, T3-1..T3-5 pass
- [x] Task 2: Login, roles, user management, audit log (`audit_log` + `write_audit` migration, `@supabase/ssr` auth, `permissions.ts`, `auth.ts` + `proxy.ts` guards, Indonesian `/login`, role-filtered dashboard shell, Founder-only `/dashboard/users`, `SPEC.md` section 7 `AUTH-1..AUTH-9`)
- [x] Task 1: Core database tables (3 SQL migrations in `supabase/migrations/`, `supabase/seed.sql` with demo data + 3 local dev auth users, 67 pgTAP SQL tests in `supabase/tests/`, `pnpm db:test`) — T1-1 to T1-7 pass
- [x] Task 0: Scaffold at repo root (Next.js, TypeScript, Tailwind 4, shadcn/ui button, Vitest, Supabase local, folder layout, placeholders, Git branch `task-0-scaffold`, README setup) — T0-1 to T0-11 all pass

- [x] Scope Boundary v1.1 written and agreed
- [x] Project context documents for the agent (this folder)
- [x] UI prototype received (reference only)
- [x] Quality doc, kickoff plan, five skills, `.env.example`, `.gitignore`, README
- [x] `docs/04-data-model.md`: full database design, PM points pending
- [x] `docs/SPEC.md`: Admissions and Student data detailed, other modules outlined

## Next

- [ ] PM answers the open points (see `decisions.md`). Defaults apply until then.
- [x] Task 0 to Task 5 in `docs/06-kickoff.md`
- [x] Task 6: Detail `SPEC.md` section 4 (Class schedule) and build basics (Task 6B complete; schedule PDF & polish in Task 9)

- [ ] Make each outlined module in `SPEC.md` detailed before building it
- [ ] Project scaffold: Next.js + Supabase, migrations, auth and roles

## Build order

1. Login and roles
2. Registration (standalone page) and the acceptance page in the dashboard
3. Student data (past and current), then the Excel import
4. Class payments, proof form and invoices (wa.me, PDF)
5. Class schedule (basics first, polish later)
6. Teaching
7. Finance and exports
8. Audit review, data entry, deployment

## Log

| Date | What was done |
| --- | --- |
| 2026-12-11 | Task 11 Update on `task-11-cutover-update`: updated `docs/runbook-cutover.md` and `docs/staging-plan.md` to reference `/dashboard/settings` (`Pengaturan` for Programs & `app_settings`) and `/dashboard` (`Ringkasan` 4 stat cards + donut chart) |
| 2026-12-11 | Task 12 (Part 1) complete on `task-12-deploy`: wrote `docs/hosting-options.md` (Vercel vs Railway vs Singapore VPS), updated `README.md` for client handoff, added Indonesian 1-page guides in `docs/guides/{founder,admin,mentor}.md`, wrote `docs/handoff-checklist.md` and `docs/after-launch.md`; awaiting PM host choice for host-specific config |
| 2026-12-11 | Task 14 complete: updated `.gitignore` (`*.zip`, `Thumbs.db`, `desktop.ini`), untracked 3 `.zip` files and `.agents/artifact/` from Git index (`git rm --cached`), verified zero secrets in current tree and Git history (`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `REGISTRATION_IP_SALT`, `sb_secret_`, `sb_publishable_`), verified zero real client data in code or `supabase/seed.sql`, verified `.agents/` & `docs/` tracked and `package.json` dependencies clean (`pnpm install --frozen-lockfile`); verified `lint`, `typecheck`, `test` (94), `db:test` (230), and `build` |
| 2026-12-10 | Task 13 fix round complete: added shadcn `:root` + `@theme inline` CSS variables to `src/app/globals.css` (fixing transparent `bg-popover`/`bg-background`/`border-input`/`bg-primary` on Calendar, MonthPicker, Select, and Checkbox); fixed `DatePicker`/`MonthPicker` dialog footer overlap via `@base-ui/react` `Popover` (`positionMethod="fixed"`, `z-[100]`, viewport `collisionBoundary`, dialog-aware `top`/`bottom` flip, `Hari ini`/`Hapus`/`Bulan ini` actions); updated Ringkasan banner to prototype gradient + tilted `Jadwal terorganisir` & `Semua terhubung` cards + orbits + sparkles + white CTA; self-hosted `InterVariable.woff2` via `next/font/local`; simplified `Data siswa` student cell to Name + School only; verified `lint`, `typecheck`, `test`, and `build` |
| 2026-12-10 | Task 13 complete: added shadcn `select`, `popover`, `checkbox`, and pure-React `calendar` + `pickers.tsx` (`DatePicker`, `MonthPicker`, `SelectField`) with zero new npm packages; replaced all native `<select>`, `type="month"`, `type="date"`, and `type="checkbox"` controls across all forms; added approved-only `wa.me` Course Technical Overview button in `/dashboard/admissions`; built Founder-only `/dashboard/settings` (`programs` `is_active` toggle + `app_settings` editor + `write_audit`); overhauled `/dashboard` Ringkasan (4 cards Founder / 3 Admin / welcome Mentor, pure SVG donut, attention list, follow-up table with `Catat bayar` & `Ubah nominal`); verified `lint`, `typecheck`, `test` (94), `db:test` (230), and `build` |
| 2026-12-10 | Task 11 complete: wrote `docs/runbook-cutover.md`, `docs/runbook-compare-month.md`, `docs/staging-plan.md`, `docs/runbook-restore.md`; added `checkOpeningBillsReconciliation` and `countNeedsReviewEnrollments` with tests; verified `lint`, `typecheck`, `test`, and `build` |
| 2026-12-09 | Task 10 complete: added `/dashboard/audit` read-only viewer (`navigation.ts`, `audit/queries.ts`, `audit-log-viewer.tsx`), `11_security_and_audit_matrix.test.sql` (`T10-1`, `T10-2`), `security-role-matrix.test.ts` (`T10-3`, `T10-4`), audited secrets/logs/dependencies (`pnpm audit`); verified `lint`, `typecheck`, `test`, `db:test`, and `build` |
| 2026-12-09 | Task 9 complete: added Schedule PDF (`src/features/schedule/pdf.ts`, `/api/schedule/pdf`, `pdf.test.ts`, `Unduh PDF jadwal` button), added `loading.tsx`/`error.tsx` to `dashboard`, `admissions`, and `users` so every route has all 4 states, audited mobile (`375px`) & accessibility & prototype parity; verified `lint`, `typecheck`, `test`, `db:test`, and `build` |
| 2026-12-09 | Task 8B complete: built `20261209000001_finance_and_exports.sql` (`expense_categories`, `expenses`, `expense_history`, `month_summaries`, private `reports` bucket, Founder-only RLS, month lock, atomic RPCs), `10_finance_and_exports.test.sql` (20 pgTAP tests), pure rules + export tests (`rules.test.ts`, `exports.test.ts`), `/dashboard/finance`, `/dashboard/exports`, `/api/exports/[month]/{pdf,xlsx,attendance}`; verified `lint`, `typecheck`, `test`, `db:test`, and `build` |
| 2026-12-09 | Task 8A complete: detailed `SPEC.md` section 6 (`FIN-1..FIN-8`, `EXP-1..EXP-5`) on `task-8-finance-spec`; waiting for PM answers on open points before Task 8B |
| 2026-12-08 | Task 7B complete: built `20261208000002_teaching_journals_attendance.sql` (`session_journals`, `attendance_records`, `journal_revisions` insert-only, `mentor_class_students` view, RLS, `save_session_journal_with_audit`), `09_teaching.test.sql` (18 pgTAP tests), pure rules + actions tests (`rules.test.ts`, `actions.test.ts`), `/dashboard/my-classes`, `/dashboard/journals`, and `/dashboard/teaching`; verified `lint`, `typecheck`, `test`, and `build` |
| 2026-12-08 | Task 7A complete: detailed `SPEC.md` section 5 (Teaching `TCH-1..TCH-10`) on `task-7-teaching-spec`; waiting for PM answers on open points before Task 7B |
| 2026-12-08 | Task 6B complete: built `20261208000001_class_sessions_schedule.sql` (`session_tsrange` `IMMUTABLE` helper, `class_sessions` with `btree_gist` overlap exclusion, delete-block trigger, RLS, atomic RPCs `update_class_group_with_audit`, `generate_class_sessions_with_audit`, `reschedule_class_session_with_audit`, `cancel_class_session_with_audit`), 20 pgTAP SQL tests, pure rules + actions tests, `/dashboard/schedule` UI (class groups, recurring generator, month/week calendar, list view, filters, reschedule, soft-cancel, Mentor read-only own sessions); verified `lint`, `typecheck`, `test`, `db:test`, and `build` |
| 2026-12-08 | Task 6A complete: detailed `SPEC.md` section 4 (`SCH-1..SCH-10`, Task 6B basics vs Task 9 polish) on `task-6-schedule-spec`; waiting for PM confirmation before Task 6B |
| 2026-12-08 | Task 5B complete: detailed `SPEC.md` section 3 (`PAY-1..PAY-14`), added `pdf-lib` (`1.17.1`), built `20261207000002_payments_and_billing.sql` (`payment_windows`, `bills`, `bill_amount_changes`, `payments`, `opening_balances`, `month_reopenings`, `bill_balances` view, `record_payment` row-locked + `request_id` idempotent, `void_payment` Founder-only, `change_bill_amount`, `is_month_locked`, `ADM-5`/`STU-7` first-bill completion), pure rules + `pdf-lib` `/api/invoices/[billId]/pdf`, `/dashboard/payments` UI (`wa.me` composer, cutover saldo awal); verified `lint`, `typecheck`, `test` (65), `db:test` (160), and `build` |
| 2026-12-07 | Task 4 complete: built `20261207000001_students_and_import_rpcs.sql` (`student_enrollment_list` view, `create_student_enrollment_with_audit`, `update_student_enrollment_with_audit`, `import_students_batch_with_audit`, imported `graduated` constraint adjustment), pure student & duration rules (`STU-2..STU-9`), pure `exceljs` parser/mapper + fake `.xlsx` test suite (`ADM-9`, `ADM-10`, `T4-2`), `/dashboard/students` + needs-review fix + `/dashboard/students/import`, updated `02-architecture.md`, `04-data-model.md`, `SPEC.md` (`STU-7` note), and `student-import/SKILL.md`; verified `lint`, `typecheck`, `test` (55), `db:test` (125), and `build` |
| 2026-12-05 | Task 3 complete: built standalone `/daftar` + `POST /api/daftar` (`HMAC-SHA256` IP rate limit, dedupe key), `20261205000002_admissions_rpcs.sql` (`registrations_immutable`, `submit_public_registration`, `approve_registration_with_audit`, `reject_registration_with_audit`, `create_class_group_with_audit`), `/dashboard/admissions` inbox + read-only detail + approve/reject + minimal class group creator, noted `ADM-5` first bill deferred to Task 5; verified `lint`, `typecheck`, `test` (35), `db:test` (101), and `build` |
| 2026-12-05 | Task 2 complete: added `audit_log` + `write_audit()` + atomic profile/audit RPCs (`20261205000001_audit_log.sql`), `SPEC.md` section 7 (`AUTH-1..AUTH-9`), `permissions.ts`, `auth.ts` + `proxy.ts` guards, Indonesian `/login`, role-filtered dashboard shell, Founder-only `/dashboard/users`; verified `lint`, `typecheck`, `test` (21), `db:test` (80), and `build` |
| 2026-12-04 | Task 1 complete: added migrations 1-3 (btree_gist, 8 enums, 9 core tables, constraints, triggers, RLS, `current_user_role()`), demo `supabase/seed.sql`, 67 pgTAP tests in `supabase/tests/`, and `pnpm db:test`; verified `supabase db reset`, `pnpm db:test`, `pnpm lint`, `pnpm typecheck`, `pnpm test` |
| 2026-12-04 | Task 0 complete: PM verified `supabase start`, `supabase db reset`, `supabase stop` (T0-6 pass); all T0-1..T0-11 checks pass |
| 2026-12-04 | Tracked `.agents/` in Git (`!.agents/`), upgraded to Tailwind CSS `4.3.5` + `@tailwindcss/postcss`, removed leftover `crygle-academy/`, verified `pnpm lint`, `typecheck`, `test`, `build`, and `dev` (`/`, `/daftar`, `/dashboard` -> 200); `supabase start` failed pulling Docker images (`T0-6` not verified yet) |
| 2026-12-04 | Moved app from `crygle-academy/` to repo root, initialized Git (`main` + `task-0-scaffold`), fixed `page.tsx` links, initialized Supabase (`config.jsonc` + `seed.sql`), verified `/`, `/daftar`, `/dashboard` return 200; `supabase start` stalled on Docker image pull (T0-6 not verified yet) |
| 2026-12-03 | Task 0 scaffolded in `crygle-academy/`: lint, typecheck, 6 money tests, and webpack build pass; Supabase local (T0-6) not verified yet |
| 2026-12-02 | Created the starter documents, SPEC.md and the data model |
