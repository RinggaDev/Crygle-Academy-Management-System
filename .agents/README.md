# .agents index

This folder holds the documents and skills an AI agent needs to work on Crygle Academy.
The PM owns the *what* and *why*. The agent decides the *how*.

## Reading order

| When | Read |
| --- | --- |
| Every task | `docs/00-project-brief.md`, `docs/01-scope.md`, `docs/02-architecture.md` |
| Anything about permissions, bills, payments, attendance, months | `docs/03-rules-and-roles.md` |
| You create or change tables, queries or database functions | `docs/04-data-model.md` |
| You build or change a feature | `docs/SPEC.md` (the section for that module) |
| You are unsure whether something was decided | `docs/decisions.md` |
| You start a task, or finish one | `docs/progress.md` |
| Definition of done, tests, security basics | `docs/05-quality.md` |
| First tasks and their order | `docs/06-kickoff.md` |
| A repeatable workflow applies | `skills/<name>/SKILL.md` |

## Priority when documents disagree

1. `docs/01-scope.md`
2. `docs/03-rules-and-roles.md` and `docs/02-architecture.md`
3. `docs/SPEC.md` and `docs/04-data-model.md`
4. The UI prototype

## Before you finish a task

- [ ] The change is inside the scope.
- [ ] Business rules touched by the change have tests.
- [ ] Every UI element you added has real data, a real action and a permission behind it.
- [ ] No secrets and no real student data in Git.
- [ ] `docs/progress.md` is updated.
- [ ] `docs/decisions.md` is updated if a decision was made.

## Growing the specs

Split a module out of `SPEC.md` into `docs/features/` only when its section is longer than about 150 lines.

## Skills

| Skill | Use when |
| --- | --- |
| `add-module` | Building or extending a feature module |
| `db-migration` | Any database change |
| `prototype-to-ui` | Building a screen from the prototype |
| `business-rule-tests` | Writing or changing business rules and their tests |
| `student-import` | The one-time Excel import |

## Reference prototype

Unzip the UI prototype into `reference/prototype/` (ignored by Git). It may contain real student names in `app/seed.json`. Read it, do not copy its data or storage.
