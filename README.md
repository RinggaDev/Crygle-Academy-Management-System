# Crygle Academy

A lightweight academy management system: admissions, student data, monthly bills and payments, class schedule, attendance, and cash reports.

---

## 1. Local development setup

1. Install **Node.js (>= 22)**, **pnpm**, **Docker Desktop**, and the **Supabase CLI**.
2. Install dependencies:
   ```bash
   pnpm install
   ```
3. Copy `.env.example` to `.env.local` and fill in your local Supabase values.
4. Start local Supabase, apply migrations + fake seed, and create local demo users:
   ```bash
   pnpm db:start
   pnpm db:reset
   pnpm db:seed-users
   ```
   Local demo logins (`founder@crygle.local`, `admin@crygle.local`, `mentor@crygle.local`) are for local dev only—never create them in production.
5. Start the dev server:
   ```bash
   pnpm dev
   ```

Useful commands: `pnpm dev`, `pnpm build`, `pnpm start`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm db:test`.

---

## 2. Production deployment

> **Hosting status:** Hosting provider is pending PM selection (see [docs/hosting-options.md](./docs/hosting-options.md)). Host-specific config will be added once chosen.

### Step A — Supabase production setup
1. Create a production Supabase project in **Singapore (`ap-southeast-1`)** under the client's own Supabase account.
2. Enable **automatic daily backups** (Supabase Dashboard -> **Database -> Backups**, available on Pro plan).
3. Configure **Authentication**:
   - Disable public email sign-ups (**Authentication -> Providers -> Email -> Allow new users to sign up = OFF**). Users are created only by the Founder inside `/dashboard/users`.
   - Set **Site URL** to your production domain (e.g., `https://app.crygleacademy.com`).
4. Apply all database migrations (which also create tables, RLS policies, functions, and private Storage buckets `payment-proofs` and `reports`):
   ```bash
   supabase link --project-ref <production-project-ref>
   supabase db push
   ```
5. Create the initial **Founder** account in Supabase Auth (`Authentication -> Users -> Add user`) and insert/update their row in `public.profiles` with `role = 'founder'` and `is_enabled = true`.

### Step B — Application environment variables
Set these variables in the chosen hosting provider (never commit `.env.local` or secrets to Git):

| Variable | Description |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Production Supabase project URL (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production Supabase `anon` / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase `service_role` secret key (never expose to browser) |
| `REGISTRATION_IP_SALT` | Random 64-char hex string for hashing registration IPs |
| `APP_TIMEZONE` | `Asia/Jakarta` |

### Step C — Deploy & domain setup
1. Connect the client's GitHub repository to the chosen host and deploy `main` (`pnpm build` -> `pnpm start`).
2. Attach the production domain (e.g., `app.crygleacademy.com`) and verify HTTPS.
3. Verify the standalone public registration URL (`/daftar`, e.g., `https://app.crygleacademy.com/daftar`) opens without login and submits cleanly.
4. Follow [docs/runbook-cutover.md](./docs/runbook-cutover.md) on cutover day.

---

## 3. Apply future database migrations

When new SQL files are added under `supabase/migrations/`:
```bash
supabase link --project-ref <production-project-ref>
supabase db push
```
Never edit tables or policies manually in the Supabase Table Editor.

---

## 4. Restore a backup

See the full step-by-step guide in [docs/runbook-restore.md](./docs/runbook-restore.md):
- **Automatic backups:** Supabase Dashboard -> **Database -> Backups**.
- **Client-owned copy:** Download periodic `.sql` / `.dump` backups to the client's private cloud drive.
- **Rule:** Always test-restore into a scratch Supabase project or local Postgres first before touching production.

---

## 5. Rotate keys and passwords

1. **Rotate `REGISTRATION_IP_SALT`:** Generate a new 64-char random hex string, update it in the host's environment variables, and redeploy. (Only affects hourly IP rate-limit hashes for `/daftar`.)
2. **Rotate Supabase keys:** In Supabase Dashboard -> **Project Settings -> API**, rotate the `anon` or `service_role` key, update `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` in the host's environment variables, and redeploy immediately.
3. **Reset a user's password:** Supabase Dashboard -> **Authentication -> Users** -> select user -> **Send password recovery** (or reset password).

---

## 6. Manage users, audit log, and monthly close

- **Add or disable users (Founder only):** Open `/dashboard/users` (**Pengguna & peran**). Create new Admin/Mentor accounts or toggle `is_enabled` off to immediately block access.
- **Read the audit log (Founder & Admin):** Open `/dashboard/audit` (**Audit log**). Filter by entity, action, or date to inspect changes to payments, bills, students, expenses, and settings (including written reasons).
- **Monthly close (Founder only):**
  1. Reconcile payments and expenses in `/dashboard/payments` and `/dashboard/finance`.
  2. Open `/dashboard/exports` (**Ekspor laporan**), select the month (`YYYY-MM`), and click **Bekukan ringkasan bulan** to freeze the month snapshot and lock edits.
  3. Download the monthly PDF summary, `.xlsx` report, and attendance CSV for the client's archive.

---

## 7. Accounts the client owns

The client owns and pays directly for:
1. **GitHub** (source code repository)
2. **Supabase** (Postgres database, Auth, Storage)
3. **Next.js Hosting** (chosen from [docs/hosting-options.md](./docs/hosting-options.md))
4. **Domain & DNS**
5. **Private backup storage** (client's own cloud drive for periodic `.sql` copies and exported reports)
