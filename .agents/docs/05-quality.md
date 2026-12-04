# 05 Quality: tests and definition of done

## Test layers

| Layer | Tool | What it covers | Where |
| --- | --- | --- | --- |
| Business rules | Vitest | Pure functions in `rules.ts`: money, dates, duration, attendance flag, billing, schedule conflicts | `src/features/<module>/rules.test.ts` |
| Database | SQL tests run against local Supabase | Constraints, triggers, functions, RLS for each role | `supabase/tests/` |
| Flows | Playwright (add when the first module is built) | One happy path per module, in the browser | `e2e/` |

Name each test after the check ID it proves, for example `ADM-3 same registration sent twice is saved once`.

## Definition of done (every task)

- [ ] Inside the scope (`01-scope.md`). No extra features.
- [ ] Every "Done when" check of the task has a passing test or a written manual check.
- [ ] Rules touched by the change have tests.
- [ ] Permissions are enforced on the server and by RLS. A test proves a forbidden role is refused.
- [ ] Every new UI element has real data, a real action and a permission behind it.
- [ ] Changes to payments, students and settings write an audit row.
- [ ] `pnpm lint`, `pnpm typecheck` and `pnpm test` pass.
- [ ] No secrets and no real student data in Git.
- [ ] `docs/progress.md` updated. `docs/decisions.md` updated if a decision was made.

## Review checklist for the PM

1. Open `SPEC.md`, find the "Done when" IDs for the task.
2. For each ID, find the test or the manual check the agent reported.
3. Try the screen with each role (Founder, Admin, Mentor). A forbidden action must fail, not only be hidden.
4. Try a wrong input (empty field, 0 fee, wrong date order). The message must be clear.
5. Check `progress.md` says what is done and what is next.

## Security basics

- The service key is only used in server code and the import script.
- Uploads: check type and size on the server (image or PDF, max 5 MB).
- Never log phone numbers, proof files or raw IP addresses.
- Use `select` lists that name columns. Never `select *` in code a Mentor can reach.
