# 06 Kickoff: first tasks

Do these in order. One task at a time. Finish a task (see `05-quality.md`) before the next.
Agent decisions for tools not yet decided go into `decisions.md` with the reason.

## Task 0: Scaffold

- Next.js (App Router) + TypeScript, Tailwind, shadcn/ui, ESLint, Vitest, pnpm.
- The prototype uses Tailwind and shadcn/ui components. Reuse that look unless the PM says otherwise.
- `supabase init`, the folder layout from `02-architecture.md`, `.env.example` as given.
- Done when: `pnpm dev`, `pnpm lint`, `pnpm typecheck`, `pnpm test` and `supabase start` all run clean on an empty app.

## Task 1: Core tables

- Skill: `db-migration`.
- Migrations 1 to 3 from `04-data-model.md` (extensions, enums, profiles, settings, programs, students, registrations, class groups, enrollments, status history).
- Seed: programs, one settings row, fake demo data (invented names only).
- Done when: `supabase db reset` works, constraints and triggers have SQL tests, RLS is on for every table.

## Task 2: Login and roles

- Supabase Auth login. Founder creates users and mentor profiles. A disabled user cannot get in.
- Route guards by role. Navigation shows only what the role may use. The server still checks every action.
- Done when: SPEC section 7 login points pass, and tests prove a Mentor and an Admin are refused where the matrix says no.

## Task 3: Admissions

- Skills: `add-module`, `prototype-to-ui`, `business-rule-tests`.
- Build `SPEC.md` section 1: the standalone public registration page, then the dashboard inbox and approve or reject. The Excel import comes after Task 4.
- The public page must be built so it can have its own URL (see `02-architecture.md`, "Standalone registration page").
- Done when: ADM-1 to ADM-8 and ADM-11 pass.

## Task 4: Student data

- Build `SPEC.md` section 2. Then the Excel import (skill: `student-import`).
- Done when: STU-1 to STU-10 and ADM-9, ADM-10 pass.

## Priority from the PM

1. Registration form as a standalone page with its own URL, plus the registration acceptance page in the dashboard.
2. Student data pages (past and current students).
3. Payments, including the proof form connected to the dashboard, and invoices (sent to the parent through wa.me, PDF).
4. Class schedule. Polish comes later.

Teaching, finance and exports come after these four.

## Task 5: Class payments and invoices

- Make the Payments outline in `SPEC.md` section 3 detailed first, and let the PM confirm it. Then build it.
- Skills: `db-migration` (bills, payments, functions), `add-module`, `business-rule-tests`, `prototype-to-ui`.
- Includes: bills, payment form with the proof file, void, bill amount edit, payment windows, PDF invoice, WhatsApp message through a wa.me link, and the opening bills.
- Done when: the checks written in the detailed section pass.

## Task 6: Class schedule (basic first)

- Make `SPEC.md` section 4 detailed, then build the basics: class groups, recurring generator, conflict check, reschedule or cancel.
- Polish (schedule PDF, nicer views) comes in a later pass.

## After Task 6

Stop and report to the PM. Then detail and build, in this order: Teaching, Finance and exports, Audit review.

## First message to give the agent

```
Read AGENTS.md and .agents/README.md, then 00, 01, 02 and 06-kickoff.md.
Do Task 0 only. When it is done, update progress.md and tell me what you did.
Do not start Task 1 before I confirm.
```
