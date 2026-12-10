# Backup & Restore-Test Guide

Test database restore into a **scratch** Supabase project or local Postgres before go-live (and periodically after). Never restore a backup over a live production project without first verifying it in a scratch environment.

## 1. Where backups live

1. **Supabase automatic daily backups:** Supabase Dashboard -> Project -> **Database -> Backups** (point-in-time or daily logical backups on the client's hosting plan).
2. **Client-owned periodic copy:** Exported `.sql` / `.dump` backup stored in the client's own private cloud drive / bucket, plus exported monthly reports in the private `reports` Storage bucket (`monthly/YYYY-MM/`).

## 2. Create a scratch restore target

Option A — **Local scratch Postgres (recommended for fast verification):**
```bash
pnpm db:start
```

Option B — **Dedicated scratch Supabase project:**
Create a temporary `crygle-academy-restore-test` project in `ap-southeast-1` and get its direct Postgres connection string (`POSTGRES_SCRATCH_URL`).

## 3. Restore a backup into the scratch database

If restoring a `.sql` / `.sql.gz` dump downloaded from Supabase Backups or `pg_dump`:

```bash
# Decompress if gzipped
gunzip crygle-backup-YYYY-MM-DD.sql.gz

# Restore into local scratch DB (port 54322) or $POSTGRES_SCRATCH_URL
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f crygle-backup-YYYY-MM-DD.sql
```

If restoring a custom-format `.dump` file (`pg_dump -Fc`):

```bash
pg_restore --clean --if-exists --no-owner -d "postgresql://postgres:postgres@127.0.0.1:54322/postgres" crygle-backup-YYYY-MM-DD.dump
```

## 4. Verify the restored database

Run these checks against the scratch database:

```sql
-- 1. Core tables populated and RLS enabled
select count(*) as tables_without_rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;
-- Expected: 0

-- 2. Record counts match pre-backup expectations
select
  (select count(*) from public.profiles) as profiles_count,
  (select count(*) from public.students) as students_count,
  (select count(*) from public.enrollments) as enrollments_count,
  (select count(*) from public.bills) as bills_count,
  (select count(*) from public.payments where voided_at is null) as active_payments_count,
  (select count(*) from public.expenses where cancelled_at is null) as active_expenses_count,
  (select count(*) from public.month_summaries) as frozen_months_count,
  (select count(*) from public.audit_log) as audit_rows_count;

-- 3. Spot-check bill_balances view & opening cash
select * from public.opening_balances;
select count(*) as unpaid_or_partial_bills from public.bill_balances where status <> 'paid';
```

Also run the automated test suite against local scratch if migrations match:
```bash
pnpm db:test
```

## 5. Clean up scratch target

- Local scratch: run `supabase stop` (or `pnpm db:reset` to return to fake seed data).
- Cloud scratch project: delete the temporary `crygle-academy-restore-test` project once verified.
