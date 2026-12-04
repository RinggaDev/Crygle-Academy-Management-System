# Progress

The agent updates this file at the end of every task. Keep it short and current.

## Status

Phase: Task 0 (scaffold) complete at repo root on branch `task-0-scaffold`; waiting on local `supabase start` Docker image pulls (T0-6) and PM approval before Task 1.

## Done

- [x] Task 0: Scaffold at repo root (Next.js, TypeScript, Tailwind, shadcn/ui button, Vitest, folder layout, placeholders, Git branch `task-0-scaffold`, README setup) — pending `supabase start` / `db reset` (T0-6)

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
| 2026-12-04 | Tracked `.agents/` in Git (`!.agents/`), upgraded to Tailwind CSS `4.3.5` + `@tailwindcss/postcss`, removed leftover `crygle-academy/`, verified `pnpm lint`, `typecheck`, `test`, `build`, and `dev` (`/`, `/daftar`, `/dashboard` -> 200); `supabase start` failed pulling Docker images (`T0-6` not verified yet) |
| 2026-12-04 | Moved app from `crygle-academy/` to repo root, initialized Git (`main` + `task-0-scaffold`), fixed `page.tsx` links, initialized Supabase (`config.jsonc` + `seed.sql`), verified `/`, `/daftar`, `/dashboard` return 200; `supabase start` stalled on Docker image pull (T0-6 not verified yet) |
| 2026-12-03 | Task 0 scaffolded in `crygle-academy/`: lint, typecheck, 6 money tests, and webpack build pass; Supabase local (T0-6) not verified yet |
| 2026-12-02 | Created the starter documents, SPEC.md and the data model |
