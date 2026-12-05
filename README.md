# Crygle Academy

A lightweight academy management system: admissions, student data, monthly bills and payments, class schedule, attendance and cash reports.

This README becomes the handoff guide for the client. Keep it current. Fill each section as the project grows.

## For agents and developers

Start with `AGENTS.md` and `.agents/README.md`.

## Setup (local)

1. Install Node.js (LTS, see `.nvmrc`), pnpm, Docker Desktop, and the Supabase CLI.
2. `pnpm install`
3. Copy `.env.example` to `.env.local` and fill it in.
4. `pnpm db:start`, `pnpm db:reset` (runs migrations and the fake seed), then `pnpm db:seed-users` (creates the 3 local demo login users: `founder@crygle.local`, `admin@crygle.local`, `mentor@crygle.local`).
5. `pnpm dev`

Commands: `pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`.

## Deploy (to write at the first deployment)

- Where the app runs, and which account owns it.
- How to apply database migrations to the client's Supabase project.
- Environment variables to set (see `.env.example`).

## Restore a backup (to write)

- Where automatic backups are, and the steps to restore one.
- Where the periodic copy is kept in the client's own storage.

## Change keys and passwords (to write)

- How to rotate the Supabase keys and `REGISTRATION_IP_SALT`.
- How to reset a user's password and disable a user.

## Accounts the client owns

Hosting, database, domain and file storage. The client pays for these directly.
