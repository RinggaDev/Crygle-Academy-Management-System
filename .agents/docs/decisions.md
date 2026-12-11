# Decisions log

Add a row when a decision is made. Newest first. Do not delete rows. If a decision changes, add a new row.

| Date | Decision | Reason or note |
| --- | --- | --- |
| 2026-12-10 | Self-hosted `src/app/fonts/InterVariable.woff2` with `next/font/local` and mapped `--font-inter` to Tailwind v4 `--font-sans` | Eliminates build-time `fonts.googleapis.com` network dependency without adding `@fontsource/inter` |
| 2026-12-10 | Implemented shadcn `select`, `popover`, `checkbox` (`@base-ui/react`) and pure-React `calendar` + `pickers.tsx` (`DatePicker`, `MonthPicker`, `SelectField`) with zero new npm packages, and built the Ringkasan `% Lunas` donut with pure SVG `<circle>` | `ui.shadcn.com` timed out in the environment and Task 13 forbids adding `date-fns`, `react-day-picker`, `recharts`, or any new npm packages |
| 2026-12-09 | Finance & exports decisions for Task 8: `month_summaries` is frozen only via explicit Founder button ("Bekukan ringkasan bulan"), never lazily on page load; once frozen, `month_summaries` stays immutable even if the month is later reopened (live numbers update, historical snapshot remains); include monthly attendance recap CSV export in `/dashboard/exports` | PM confirmed for Task 8A (`SPEC.md` section 6, plus Task 7A deferred recap export) |
| 2026-12-08 | Teaching (`jp`) & scope decisions for Task 7: `teaching_hours` stays free text (max 20 chars); skip Owner/Founder mentor-preview switcher (`/dashboard/teaching` monitoring is sufficient); defer Recap CSV export to Task 8; cancelled sessions with existing draft journals stay read-only and cannot be submitted | PM confirmed for Task 7A (`SPEC.md` section 5): different programs use different JP lengths |
| 2026-12-08 | Implement `class_sessions_no_group_overlap` `btree_gist` exclusion constraint via `IMMUTABLE` SQL helper `public.session_tsrange(date, time, time)` combining `session_date + start_time` and `session_date + end_time` into `tsrange` | PM decision for Task 6B: Postgres rejects non-immutable inline `tsrange` expressions in index predicates/exclusion constraints; `session_tsrange` keeps the DB-level overlap guarantee (`where (state = 'scheduled')`) |
| 2026-12-08 | Repeat-safe recurring session generator skips identical scheduled sessions idempotently and errors on partial overlap; cancelling a session sets `state = 'cancelled'` (never deletes) | PM decision for Task 6A/6B: preserves cancelled session history while keeping `04-data-model.md` as source of truth over prototype deletion |
| 2026-12-07 | Use `pdf-lib` (`1.17.1`) on the server to generate invoice PDFs (and later schedule / monthly summary PDFs) | PM confirmed: pure TypeScript/JS with zero native or font-file path bundling issues in Next.js webpack |
| 2026-12-07 | Both Founder and Admin may edit a single bill amount (`bills:edit_amount` / `change_bill_amount`) with a required written reason; voiding a payment (`payments:void` / `void_payment`) stays Founder only | PM decision for Task 5 (updated `03-rules-and-roles.md`, `04-data-model.md`, `SPEC.md`, and `permissions.ts`) |
| 2026-12-07 | No payment proof file upload in Task 5 (`payments.proof_path` stays nullable in Postgres for a later phase); PDF invoice available only when fully paid; `wa.me` uses manual PDF attachment with no public download link | PM confirmed for Task 5 (`SPEC.md` section 3 `PAY-5`, `PAY-12`, `PAY-13`) |
| 2026-12-07 | Run student Excel import as a dashboard feature (`/dashboard/students/import`) parsed on the server with `exceljs` (`4.4.0`) in `src/features/students/import/`; Python is not used | Replaces the earlier Python script idea in `02-architecture.md` and `student-import/SKILL.md`; `exceljs` is also reused later for the monthly `.xlsx` export |
| 2026-12-07 | Defer start-month bill creation in `STU-7` to Task 5; in Task 4 filling class group and monthly fee (> 0) removes the enrollment from `needs_review` and writes an audit row | `bills` table is built in Task 5 (`SPEC.md` `STU-7` note); Task 5 adds repeat-safe bill generation to complete `ADM-5` and `STU-7` |
| 2026-12-07 | Scope `enrollments_graduated_requires_class_and_finish` check constraint to `source <> 'import'` (updated `04-data-model.md`); manual and form `Lulus` still require class group + finish date (`STU-4`) | PM confirmed: historical Excel `Graduated` rows lack class group and finish date |
| 2026-12-07 | Excel import skips rows with invalid/missing WhatsApp numbers with a visible preview warning/reason (keeping `students.phone ~ '^[0-9]{9,15}$'`), and defaults missing `guardian_name` to `"-"` and `start_month` to current Jakarta month | PM confirmed: satisfies `student-import` warning visibility and `ADM-9` without weakening database phone/not-null constraints |
| 2026-12-07 | Enforce `03-rules-and-roles.md` status transitions on edits (`pending -> active \| rejected`, `active -> graduated \| stopped`), while allowing any valid initial status on manual student creation | PM confirmed: keeps status lifecycle strict on edits while allowing manual historical or active entry |
| 2026-12-07 | Use `security_invoker = true` view `public.student_enrollment_list` + `authenticated` `security definer` RPCs (`create_student_enrollment_with_audit`, `update_student_enrollment_with_audit`, `import_students_batch_with_audit`) | Enables server-side SQL search/filter/pagination under caller RLS and guarantees atomic status-history + audit writes (`student.create`, `student.update`, `student.status_change`, `student.import`) with counts-only import auditing |
| 2026-12-05 | Defer first-bill creation in `ADM-5` (and `STU-7`) to Task 5; in Task 3 approval sets enrollment `active` without creating a bill | `bills` table does not exist until Task 5; Task 5 adds `bills` and repeat-safe bill generation to complete `ADM-5` |
| 2026-12-05 | `/daftar` imports only `constants.ts` (zero DB reads on `GET`) and submits via `POST /api/daftar` (`HMAC-SHA256` IP hash + `service_role` RPC `submit_public_registration`) | Guarantees zero dashboard/auth/session/Supabase imports in `/daftar` (`T3-2`) and exposes zero dashboard data to public visitors |
| 2026-12-05 | Enforce `registrations_immutable` trigger and run dashboard approve, reject, and class-group creation via `authenticated` `security definer` RPCs | Guarantees `ADM-8` at DB level and writes `enrollment_status_history` (`changed_by = auth.uid()`) + `audit_log` atomically in one transaction (`T3-3`) |
| 2026-12-05 | Host the minimal class group creation modal and list inside `/dashboard/admissions` (and Approve dialog shortcut) | Gives Approve dialog real class groups now while keeping `Jadwal kelas` marked `Segera hadir` until Task 6 (`SPEC.md` section 4) |
| 2026-12-05 | Seed local demo auth users via `pnpm db:seed-users` (`scripts/seed-users.ts`, GoTrue admin API) instead of raw SQL in `supabase/seed.sql` | GoTrue's internal cache does not reliably recognize users inserted via raw SQL into `auth.users` |
| 2026-12-05 | Use `src/proxy.ts` instead of `src/middleware.ts` for Next.js 16 route protection | Next.js 16.4.6 deprecates `middleware.ts` in favor of `proxy.ts` |
| 2026-12-05 | Restrict `write_audit`, `create_profile_with_audit`, and `update_profile_with_audit` to `service_role` | Ensures audit rows cannot be forged by `authenticated`/`anon` directly and profile mutations + audit writes execute in one Postgres transaction |
| 2026-12-04 | Use pgTAP via `supabase test db` (`pnpm db:test`) for SQL tests in `supabase/tests/` | Built into Supabase CLI 3.5.0 (`pg_prove:3.36`); each test file runs inside a `BEGIN ... ROLLBACK` transaction |
| 2026-12-04 | `public.current_user_role()` is `security definer` and requires `is_enabled = true`; all RLS policies target `to authenticated` | Prevents RLS recursion on `profiles`, blocks disabled users across all tables, and leaves zero policies for `anon` |
| 2026-12-04 | Mentor has no RLS policy on `app_settings`; `registration_attempts` has RLS enabled with no policies | `04-data-model.md` "read own row" applies to `profiles` (`03-rules-and-roles.md`: settings Mentor = no); `registration_attempts` is `service_role` only |
| 2026-12-04 | Enforce `phone ~ '^[0-9]{9,15}$'` on `registrations`, `whatsapp_group_url` regex check on `class_groups`, and `for all` RLS + `BEFORE UPDATE OR DELETE` trigger on `enrollment_status_history` | Matches `SPEC.md` 1.1 and `04-data-model.md`; `for all` ensures Founder/Admin updates/deletes hit `prevent_mutation()` and fail loudly instead of silently updating 0 rows |
| 2026-12-04 | Upgraded to Tailwind CSS `4.3.5` + `@tailwindcss/postcss` `4.3.5` (removed `tailwind.config.js` and `autoprefixer`) | PM decision to match prototype (`tailwindcss` v4); `shadcn@4.23.1` uses `@base-ui/react` `1.9.0` instead of Radix by default |
| 2026-12-04 | Removed `next/font/google` (`Inter`) from `src/app/layout.tsx` | `fonts.googleapis.com` timed out (`ETIMEDOUT`); plan: self-host the font in Task 9 |
| 2026-12-04 | Keep `next dev --webpack` and `next build --webpack` | Turbopack panicked on `PostCssTransformedAsset` on Windows even with Tailwind 4 |
| 2026-12-04 | Keep `supabase/config.jsonc` (`project_id = "crygle-academy"`) instead of `config.toml` | Supabase CLI `3.5.0` generates `config.jsonc` by default |
| 2026-12-04 | Added `!.agents/` and `!.agents/**` to `.gitignore` | `.gitignore` had `.agents` at line 33, excluding agent docs and skills |
| 2026-12-04 | Moved production app, `supabase/`, `scripts/`, `e2e/` from `crygle-academy/` to repo root | PM reversed subfolder instruction to match `task-0-scaffold.md` |
| 2026-12-03 | Production Next.js app lives in `crygle-academy/` (with `supabase/`, `scripts/`, `e2e/` inside it) | PM decision to reuse `crygle-academy/` instead of repo root |
| 2026-12-03 | Tool versions for Task 0: Node v22.14.0, pnpm 12.10.1, Next 16.4.6, React 19.3.1, Tailwind 3.4.19, shadcn 4.23.1 (default style, `button` wrapped in `Link`), Vitest 5.1.2, ESLint 10.16.0 | Latest stable / existing in `crygle-academy/` |
| 2026-12-03 | Use `eslint .` for `pnpm lint` and `next build --webpack` for `pnpm build` | Next 16 removed `next lint`, and Turbopack panicked on `PostCssTransformedAsset` on Windows |
| 2026-12-02 | Build priority: 1) standalone registration page and acceptance page, 2) student data, 3) payments, proof form and invoices (wa.me, PDF), 4) schedule (polish later). Then teaching, finance and exports | PM priority |
| 2026-12-02 | Custom expense categories added by the Founder are in version 1 | Left to the developer to decide. Small feature. |
| 2026-12-02 | Real student data is entered manually after development, before deployment | No real list is available yet |
| 2026-12-02 | Mentor profiles (email, enabled switch) are in version 1 | Client answer |
| 2026-12-02 | Mentor Broadcast tab (group report to copy into WhatsApp) is in version 1 | Client answer |
| 2026-12-02 | Editing a single bill amount with a written reason is in version 1 | Client answer |
| 2026-12-02 | Status `stopped` is kept, separate from `rejected` | "Terminated" exists in the Excel file |
| 2026-12-02 | Fee and class group deadline is set later, but the entry feature is built | Client answer |
| 2026-12-02 | Unpaid bills of Rp 15.450.000 become opening bills (fake data in mock and prototype) | Students owe this money |
| 2026-12-02 | Cutover is per month. Opening cash balance is Rp 3.400.000 | Client answer |
| 2026-12-02 | "UI/UX Design Advance" is entered as UI/UX Design | Client answer |
| 2026-12-02 | Stack: Next.js (App Router) + TypeScript, Supabase (Singapore), Python only for import | Mid-lightweight, easy to hand off |
| 2026-11-28 | Roles: Founder, Admin, Mentor. Student later | Scope Boundary |
| 2026-11-28 | Admin does daily operations. Only Founder: expenses, cash reports, void payments, exports, users, settings, reopen month | Scope Boundary |
| 2026-11-28 | Month is locked after it ends. Founder can reopen with a written reason | Scope Boundary |
| 2026-11-28 | Programs: Illustration, UI/UX Design, Web Programming, 3D Design | Scope Boundary |
| 2026-11-28 | Reports as PDF and Excel (.xlsx) | Scope Boundary |
| 2026-11-28 | Payments by manual transfer, proof uploaded inside the payment form | Scope Boundary |
| 2026-11-28 | Public registration page separate from the dashboard, for new students | Scope Boundary |
| 2026-11-28 | Existing and past students imported once from Excel. Payment history is not imported | Scope Boundary |
| 2026-11-28 | Client owns and pays for the hosting accounts | Scope Boundary |
| 2026-11-28 | No support after handoff in version 1 | Scope Boundary |

## Assumptions in force until the PM decides

The agent follows these defaults and does not wait for an answer.

| # | Topic | Default |
| --- | --- | --- |
| 1 | Admin edits a single bill amount | Founder only |
| 2 | Where the status lives | On the enrollment, not the student |
| 3 | Imported active students with fee 0 | Allowed for import only. Shown as needs review |
| 4 | Invoice PDF | Only when the bill is fully paid (as in the prototype) |
| 5 | Required fields on the public form | Student name, guardian, WhatsApp, program, consent |
| 6 | Month lock | Blocks new, edited and voided payments and expenses dated in a closed month, and bill edits for closed months, until the Founder reopens it |
| 7 | Opening bills | One per enrollment, cutover month, flagged `is_opening` |
| 8 | Same student across programs | Matched on normalized name + phone |
| 9 | Mentors | Login users (profiles) created by the Founder |
| 10 | Teaching hours field | Free text (prototype `jp`) |
| 11 | Proof of payment | Uploaded by staff in the payment form. Parent upload is a change request |
| 12 | Sending invoices | wa.me link with prepared text. Staff send it and attach the PDF by hand. No private download link |
| 13 | Package manager and test tools | pnpm, Vitest, Playwright, Tailwind and shadcn/ui (as in the prototype) |

## Open questions

- Can Admin edit a single bill amount, or only the Founder? (Default: Founder only.)
- Confirm the SPEC choices listed under "Points for the PM" in `SPEC.md`.
- Confirm the choices listed under "Points for the PM" in `04-data-model.md`.
