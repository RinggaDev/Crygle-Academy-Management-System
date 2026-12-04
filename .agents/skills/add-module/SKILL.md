---
name: add-module
description: Use when building or extending a feature module (admissions, students, payments, schedule, teaching, finance, audit, exports). Gives the steps from spec to finished, tested module.
---

# Add a module

## Before you start

1. Read the module's section in `.agents/docs/SPEC.md`.
2. If the section is only an outline, stop. Write the detailed version (stories, screens, rules, "Done when" IDs) and ask the PM to confirm it. Do not build from an outline.
3. Read `03-rules-and-roles.md` for the permissions, and `04-data-model.md` for the tables.

## Steps

1. **Tables.** If a table or function is missing, use the `db-migration` skill first.
2. **Rules first.** Put the business rules in `src/features/<module>/rules.ts` as pure functions (no database, no network). Write their tests first with the `business-rule-tests` skill.
3. **Queries and actions.**
   - `queries.ts`: read functions that select named columns only.
   - `actions.ts`: server actions. Each one checks the role, validates input on the server, calls the database function or query, and writes an audit row in the same transaction.
4. **UI.** Use the `prototype-to-ui` skill for each screen.
5. **Verify.** For each "Done when" ID, confirm a passing test or write a manual check. Run `pnpm lint`, `pnpm typecheck`, `pnpm test`.
6. **Close.** Update `docs/progress.md`. Add `docs/decisions.md` rows for any decision.

## Do not

- Add a feature, field or screen that is not in the SPEC. Ask the PM.
- Add a new dependency or service without asking (see `02-architecture.md`, principle 1).
- Check permissions only in the UI.
- Put business rules inside React components.
- Use floats for money.
