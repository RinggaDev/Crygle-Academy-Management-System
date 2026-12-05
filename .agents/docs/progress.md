# Progress

The agent updates this file at the end of every task. Keep it short and current.

## Status

Phase: Task 2 (login, roles, user management, audit log) complete (AUTH-1 to AUTH-9). Waiting for PM approval before Task 3.

## Done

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
- [ ] Task 0 to Task 4 in `docs/06-kickoff.md`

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
| 2026-12-05 | Task 2 complete: added `audit_log` + `write_audit()` + atomic profile/audit RPCs (`20261205000001_audit_log.sql`), `SPEC.md` section 7 (`AUTH-1..AUTH-9`), `permissions.ts`, `auth.ts` + `proxy.ts` guards, Indonesian `/login`, role-filtered dashboard shell, Founder-only `/dashboard/users`; verified `lint`, `typecheck`, `test` (21), `db:test` (80), and `build` |
| 2026-12-04 | Task 1 complete: added migrations 1-3 (btree_gist, 8 enums, 9 core tables, constraints, triggers, RLS, `current_user_role()`), demo `supabase/seed.sql`, 67 pgTAP tests in `supabase/tests/`, and `pnpm db:test`; verified `supabase db reset`, `pnpm db:test`, `pnpm lint`, `pnpm typecheck`, `pnpm test` |
| 2026-12-04 | Task 0 complete: PM verified `supabase start`, `supabase db reset`, `supabase stop` (T0-6 pass); all T0-1..T0-11 checks pass |
| 2026-12-04 | Tracked `.agents/` in Git (`!.agents/`), upgraded to Tailwind CSS `4.3.5` + `@tailwindcss/postcss`, removed leftover `crygle-academy/`, verified `pnpm lint`, `typecheck`, `test`, `build`, and `dev` (`/`, `/daftar`, `/dashboard` -> 200); `supabase start` failed pulling Docker images (`T0-6` not verified yet) |
| 2026-12-04 | Moved app from `crygle-academy/` to repo root, initialized Git (`main` + `task-0-scaffold`), fixed `page.tsx` links, initialized Supabase (`config.jsonc` + `seed.sql`), verified `/`, `/daftar`, `/dashboard` return 200; `supabase start` stalled on Docker image pull (T0-6 not verified yet) |
| 2026-12-03 | Task 0 scaffolded in `crygle-academy/`: lint, typecheck, 6 money tests, and webpack build pass; Supabase local (T0-6) not verified yet |
| 2026-12-02 | Created the starter documents, SPEC.md and the data model |
