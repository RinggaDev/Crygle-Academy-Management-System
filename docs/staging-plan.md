# Staging Environment Plan (Fake-Data Rehearsal)

Rehearse [runbook-cutover.md](./runbook-cutover.md) on a **dedicated staging Supabase project** (Singapore region `ap-southeast-1`) using **fake data only**. Never connect staging to the client's production database or production Storage buckets.

## 1. Provision isolated staging resources

1. Create a separate Supabase project named `crygle-academy-staging` in region `ap-southeast-1` (Singapore).
2. Create a separate Vercel Preview / staging environment (or run `pnpm build && pnpm start` locally pointing to staging env vars).

## 2. Environment variables (staging)

Set these in staging `.env.local` or hosting environment settings (never commit `.env.local`):

```env
NEXT_PUBLIC_SUPABASE_URL=https://<staging-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<staging-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<staging-service-role-key>
REGISTRATION_IP_SALT=<random-64-char-hex-string>
APP_TIMEZONE=Asia/Jakarta
```

## 3. Exact commands to push schema & seed fake users

```bash
# 1. Install dependencies
pnpm install

# 2. Link CLI to the STAGING project (verify project-ref is staging, NOT production!)
supabase link --project-ref <staging-project-ref>

# 3. Push all SQL migrations to staging
supabase db push

# 4. (Optional) Seed fake demo users (founder@crygle.local, admin@crygle.local, mentor@crygle.local)
pnpm db:seed-users

# 5. Build and run staging check
pnpm build
pnpm start
```

## 4. Rehearsal checklist (with fake `.xlsx`)

1. Run [runbook-cutover.md](./runbook-cutover.md) Steps 0–7 on staging using a fake `.xlsx` file (matching the shape in `src/features/students/import/import.test.ts`).
2. Confirm `/dashboard/settings` (**Pengaturan**) displays and updates Programs (`is_active`) and academy details (`app_settings`).
3. Confirm dry-run preview skips empty rows, flags bad phones, maps `UI/UX Design Advance`, and saves nothing until confirmed.
4. Confirm `Needs review` drops to `0` after filling class groups and fees.
5. Confirm opening bills total `Rp 15.450.000`, opening cash = `Rp 3.400.000`, and monthly bill generation is repeat-safe.
6. Confirm `/dashboard` (**Ringkasan** — 4 Founder stat cards and donut chart) matches the opening cash and bills totals.
7. Wipe/reset staging before or after rehearsal; never reuse staging credentials in production.
