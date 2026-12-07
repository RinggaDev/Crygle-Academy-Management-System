# 02 Architecture

## Stack (decided)

- **Next.js** (App Router) with **TypeScript**. The backend lives inside Next.js (server actions and route handlers). There is no separate API service.
- **Supabase**: Postgres, Auth and Storage, in the Singapore region.
- **exceljs** (Node.js) on the server for the dashboard Excel student import and the monthly Excel export. Python is not used.

## Principles

1. **Mid-lightweight.** One app, one database, one file storage. No microservices, queues or extra services unless a real need appears. Ask the PM before adding one.
2. **Scalable by structure.** Relational tables with foreign keys. Indexes on common filters (month, enrollment, status). Pagination on every list. Stateless server code. Files in storage, not in the database.
3. **The UI is fully implementable.** Every screen, button and field in the prototype needs real data, a real action and a permission behind it. No fake or hard-coded data in production code. If the prototype shows something with no clear backing, ask.
4. **Permissions on the server.** Enforce roles in server code and in the database (row-level security). Hiding a button is never enough.
5. **Money is whole rupiah.** Store and calculate as integers, never floats.
6. **Audit what matters.** Every change to payments, students and settings writes an audit row: who, when, what, and the reason.
7. **Ready for later, not built for later.** See "Future phases" in `01-scope.md`.

## Proposed code layout

This is a proposal. Adjust it when the project starts, then record the change in `decisions.md`.

```
src/
  app/                 routes: (public) registration, (dashboard) by role
  features/            one folder per module: admissions, students, payments,
                       schedule, finance, teaching, audit, exports
    <module>/
      actions.ts       server actions (write)
      queries.ts       read functions
      rules.ts         pure business rules, no I/O, easy to test
      components/      UI for this module
  lib/                 shared: db client, auth, permissions, money, dates, pdf, xlsx
supabase/migrations/   SQL migrations, one file per change
scripts/               local dev utility scripts (student Excel import is in src/features/students/import/)
```

Keep business rules in `rules.ts` as pure functions. Test them first.

## Auth and permissions

- Supabase Auth for login. Each user has one role: founder, admin or mentor.
- A permission check runs in every server action, and row-level security protects the tables.
- A mentor only reads rows for their own classes, and never fee, bill or parent phone columns.

## Files

- Payment proofs (image or PDF) go to Supabase Storage in a private bucket. The database keeps the file path.
- Generated PDFs and .xlsx files are produced on demand from database data.

## Conventions (defaults, change with a decision)

- Time zone for dates and month boundaries: Asia/Jakarta. Store timestamps in UTC.
- A month is a calendar month. Month locking is described in `03-rules-and-roles.md`.
- UI text follows the prototype (Indonesian labels). Code, comments, commits and docs are in English.
- Migrations only, never manual changes to the database.

## Deployment and ownership

The client owns the hosting, database, domain and storage accounts and pays for them. Build in the client's accounts from the start.
Secrets live in environment variables, never in Git.
