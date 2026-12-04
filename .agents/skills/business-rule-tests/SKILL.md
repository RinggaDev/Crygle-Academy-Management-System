---
name: business-rule-tests
description: Use when writing or changing business rules (billing, payments, month lock, student status, duration, attendance, schedule conflicts, registration limits) and their tests.
---

# Business rule tests

## Where

- Rules: `src/features/<module>/rules.ts`, pure functions with no database or network access.
- Tests: `src/features/<module>/rules.test.ts` (Vitest).
- Database behavior (constraints, functions, RLS): `supabase/tests/` (see the `db-migration` skill).

## Steps

1. Pick the check IDs from `SPEC.md` (ADM-3, STU-9) and the rules from `03-rules-and-roles.md`.
2. Write the failing test first. Name it after the ID: `ADM-3 same registration sent twice is saved once`.
3. Write the smallest rule that passes.
4. Add edge cases (below).
5. Run `pnpm test`.

## Must-have tests

| Area | Cases |
| --- | --- |
| Money | Whole rupiah only. 0, negative and above 1.000.000.000 are refused |
| Billing | One regular bill per enrollment per month. Generating twice creates nothing new. Skips no-fee, pending, inactive and future-start enrollments |
| Payments | Part payments add up. Overpay refused. Same `request_id` twice saves once. Void needs a reason. Void reopens the balance. `settled_at` set and cleared correctly |
| Bill amount edit | Reason required. Cannot go below what was paid. Optional fee update |
| Month lock | Locked after the month ends. Writes dated in a locked month are refused. Reopen needs the Founder and a reason |
| Student status | Allowed changes only. Graduated needs class group and finish date. History row on every change |
| Dates | Registered <= started <= finished. Wrong order refused |
| Duration | Every row of the duration table in `SPEC.md` section 2 |
| Attendance | Unchecked is not absent. Flag at 2 or more absences, or under 75% with at least 3 recorded meetings. Only submitted journals count |
| Schedule | Same normalized class name overlapping on the same date refused. Different names allowed. Touching times (end equals next start) allowed |
| Registration | Dedupe by normalized name + phone + program. 11th submission in an hour from one IP hash refused |
| Mentor access | A mentor never receives fee, bill or guardian phone fields. A mentor sees only own classes |
| Time zone | A moment at 23:30 UTC on the last day of a month belongs to the next month in Asia/Jakarta |

## Rules for tests

- Use invented data only.
- Pass "today" into functions as a parameter. Never read the clock inside a rule.
- A bug fix starts with a test that fails for that bug.
