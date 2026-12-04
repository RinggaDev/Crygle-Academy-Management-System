---
name: db-migration
description: Use for any change to the database: new table, column, constraint, index, trigger, function, view, policy or storage bucket. Keeps migrations safe and consistent with 04-data-model.md.
---

# Database migration

## Rules

- One SQL file per change in `supabase/migrations/`, named `YYYYMMDDHHMMSS_short_description.sql`.
- Never edit a migration that has been applied or committed. Add a new one.
- Never change the database by hand. Everything goes through migrations.
- No real student data in a migration or seed.

## Steps

1. Read the table in `.agents/docs/04-data-model.md`. If you must differ from it, stop and ask the PM, then update the file in the same change.
2. Write the migration:
   - Table, columns, types and defaults exactly as in the data model (money is `bigint`, months are first-of-month `date`).
   - Constraints: primary and foreign keys, unique indexes (including partial ones), checks, enums.
   - Indexes for common filters (month, enrollment, status, foreign keys you join on).
   - `enable row level security` on the table, then its policies for founder, admin and mentor (see the RLS table in the data model). No policy for `anon`.
   - Insert-only tables (payments except the void columns, status history, audit log, amount changes, expense history, journal revisions): add a trigger that blocks update and delete.
3. For database functions (`record_payment`, `void_payment`, `change_bill_amount`, `is_month_locked`):
   - `security definer` with `set search_path = public`.
   - Check the caller's role inside the function.
   - Lock the row you change (`for update`) when money is involved.
   - Write the audit row in the same transaction.
4. Test locally: `supabase db reset` must run clean from zero.
5. Write SQL tests in `supabase/tests/` for each constraint, trigger and function, and for RLS as each role (founder, admin, mentor, anon). Prove forbidden actions fail.
6. Update `04-data-model.md` if anything changed, and add a `decisions.md` row.

## Checklist

- [ ] RLS is on and every role is tested.
- [ ] Unique and check constraints match the data model.
- [ ] Money columns are `bigint` with range checks.
- [ ] Insert-only tables are protected by triggers.
- [ ] `supabase db reset` runs clean.
- [ ] Data model doc is up to date.
