# Execute Task 0: Scaffold (first execution)

Put this file at `.agents/docs/execute/task-0-scaffold.md`.
Goal: an empty but working project that proves the agent follows our documents. No features yet.

Audience: you (PM) before and after, and the agent during.

---

## Part A. PM preflight (before you message the agent)

Do these once. Tick each box.

- [ ] Project folder exists, and `crygle-agents-starter.zip` is unzipped in it. You can see `AGENTS.md`, `README.md`, `.env.example`, `.gitignore` and `.agents/`.
- [ ] `git init` done. First commit made with the files above. Commit message: `docs: add agent pack`.
- [ ] The prototype is unzipped to `reference/prototype/`. Check with `git status`: this folder must **not** appear (it is ignored).
- [ ] Tools installed. Check each command prints a version:
  - `node -v` (Node.js LTS)
  - `pnpm -v`
  - `supabase --version`
  - `docker --version`, and Docker Desktop is **running**
- [ ] Create the branch: `git checkout -b task-0-scaffold`.

If you do not have a Supabase project of your own yet: not needed. Task 0 runs locally only.

---

## Part B. What to give the agent

### B1. Files the agent must read (in this order)

| # | File | Why |
| --- | --- | --- |
| 1 | `AGENTS.md` | Hard rules |
| 2 | `.agents/README.md` | Reading order, skills, finish checklist |
| 3 | `.agents/docs/00-project-brief.md` | What we build |
| 4 | `.agents/docs/01-scope.md` | The limits |
| 5 | `.agents/docs/02-architecture.md` | Stack, principles, folder layout |
| 6 | `.agents/docs/05-quality.md` | Definition of done |
| 7 | `.agents/docs/06-kickoff.md` | Task list (only Task 0 now) |
| 8 | This file | The exact steps |

Not needed yet: `SPEC.md`, `03-rules-and-roles.md`, `04-data-model.md`, skills. Do not read them for Task 0.

### B2. Message to paste

```
Read these files in order: AGENTS.md, .agents/README.md,
.agents/docs/00-project-brief.md, 01-scope.md, 02-architecture.md,
05-quality.md, 06-kickoff.md, and .agents/docs/execute/task-0-scaffold.md.

Do Task 0 only, following the execute file step by step.
Work on the branch task-0-scaffold. Do not start Task 1.
Do not add any library that the execute file does not list. If you think one is needed, stop and ask me.
When finished, update .agents/docs/progress.md and send me the report in the format
given in Part E of the execute file.
```

---

## Part C. Agent instructions

### C1. Rules for this task

- Stay inside Task 0. No database tables, no login, no real pages, no business logic.
- Do not edit `AGENTS.md`, `.agents/docs/00` to `04`, `SPEC.md` or any skill file.
- You may edit: `.agents/docs/progress.md`, `.agents/docs/decisions.md`, and only the "Setup (local)" section of `README.md`.
- Never commit secrets, `.env.local`, `private-data/` or `reference/`.
- Use the latest stable version of each tool at the time of work. Write the versions you used into `decisions.md`.
- If a step fails, fix the cause. Do not skip a check.

### C2. Allowed dependencies

| Group | Packages |
| --- | --- |
| App | `next`, `react`, `react-dom`, `typescript`, `@types/node`, `@types/react`, `@types/react-dom` |
| Style | `tailwindcss` and what `create-next-app` adds for it, plus what the `shadcn` CLI adds (`clsx`, `tailwind-merge`, `class-variance-authority`, `lucide-react`, and the Radix package for the one component you add) |
| Quality | `eslint`, `eslint-config-next`, `vitest`, `vite-tsconfig-paths` |

Not now: Supabase client libraries, zod, Playwright, any form or table library, any date library. They come with their tasks.

### C3. Steps

#### Step 1. Create the Next.js app

The repo root already holds `AGENTS.md`, `README.md` and `.gitignore`, so do not run the generator in place. Generate in a temporary folder, then move the result in.

```
pnpm create next-app@latest tmp-app --ts --app --src-dir --tailwind --eslint --import-alias "@/*" --use-pnpm --no-turbopack
```

If the generator asks a question, choose: TypeScript yes, ESLint yes, Tailwind yes, `src/` directory yes, App Router yes, import alias `@/*`.

Move everything from `tmp-app/` into the repo root, with these rules:

- Keep our `AGENTS.md` and `README.md`. If the generator made its own, delete the generated one.
- Merge `.gitignore`: keep every line of ours, and add any extra lines from the generated file.
- Then delete `tmp-app/`.

Check: `pnpm install` finishes, and `pnpm dev` shows a page at `http://localhost:3000`.

#### Step 2. TypeScript and package settings

- `tsconfig.json`: `"strict": true` (keep the alias `@/*` to `src/*`).
- `package.json`:
  - `"packageManager"` field set to the pnpm version in use.
  - `"engines": { "node": ">=<LTS major you use>" }`.
  - Scripts (exactly these names):

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "db:start": "supabase start",
    "db:stop": "supabase stop",
    "db:reset": "supabase db reset"
  }
}
```

If `next lint` no longer exists in the Next version you installed, use `eslint .` for `lint` and write the change in `decisions.md`.

- Add `.nvmrc` with the Node major version.

#### Step 3. Folder layout

Create exactly this (from `02-architecture.md`). Empty folders get a `.gitkeep`.

```
src/
  app/
    layout.tsx                    (generated, set title "Crygle Academy")
    page.tsx                      (placeholder, see Step 4)
    globals.css                   (generated)
    (public)/
      layout.tsx                  (own layout, no dashboard code)
      daftar/
        page.tsx                  (placeholder)
    (dashboard)/
      layout.tsx                  (own layout, placeholder)
      dashboard/
        page.tsx                  (placeholder)
  features/
    admissions/.gitkeep
    students/.gitkeep
    payments/.gitkeep
    schedule/.gitkeep
    finance/.gitkeep
    teaching/.gitkeep
    audit/.gitkeep
    exports/.gitkeep
  lib/
    money.ts
    money.test.ts
    utils.ts                      (added by shadcn)
  components/
    ui/                           (added by shadcn)
supabase/
  config.toml                     (from supabase init)
  seed.sql                        (empty, one comment line)
  migrations/.gitkeep
  tests/.gitkeep
scripts/.gitkeep
e2e/.gitkeep
```

#### Step 4. Placeholder pages

Each placeholder is a few lines of plain text. No data, no logic, no styling work.

| File | Shows |
| --- | --- |
| `src/app/page.tsx` | "Crygle Academy" and two links: `/daftar` and `/dashboard` |
| `src/app/(public)/daftar/page.tsx` | "Pendaftaran (placeholder)" |
| `src/app/(dashboard)/dashboard/page.tsx` | "Dashboard (placeholder)" |

The `(public)` and `(dashboard)` layouts must not import from each other. Add a one-line comment at the top of each layout saying why (see `02-architecture.md`, "Standalone registration page").

#### Step 5. Tailwind and shadcn/ui

```
pnpm dlx shadcn@latest init
pnpm dlx shadcn@latest add button
```

- Choose defaults unless the prompt needs a decision. Write what you chose in `decisions.md`.
- Use the `button` on `src/app/page.tsx` for the two links, so we know the components work.
- Do not add other components now.

#### Step 6. Vitest

Create `vitest.config.ts`:

- test environment: `node`
- include: `src/**/*.test.ts`
- use `vite-tsconfig-paths` so `@/` imports work in tests

Create the first rule and its test, to prove the pipeline.

`src/lib/money.ts`: one exported function `isValidRupiah(value: number): boolean`. It returns true only for a whole number from 0 up to 1.000.000.000.

`src/lib/money.test.ts`, test names in this style:

- `money: accepts 0`
- `money: accepts 1000000000`
- `money: refuses 1000000001`
- `money: refuses negative numbers`
- `money: refuses decimals such as 1500.5`
- `money: refuses NaN and Infinity`

#### Step 7. Supabase local

```
supabase init
```

- Keep the generated `supabase/config.toml`. Set `project_id = "crygle-academy"`.
- Make sure `[db.seed]` points to `./seed.sql`, and create `supabase/seed.sql` with one comment line: `-- Fake demo data only. Never real student data.`
- Do not create any migration. Tables start in Task 1.
- Run `supabase start`, check it works, then `supabase stop` at the end.

#### Step 8. Environment

- Do not create `.env.local` in Git. `.env.example` already exists. Leave it as it is.
- Do not read any environment variable in code yet.

#### Step 9. README "Setup (local)"

Edit only that section so the steps are correct for what you built. Keep the other sections as they are.

#### Step 10. Run every check

Run these, in this order. All must pass with no errors:

```
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm build
supabase start
supabase db reset
supabase stop
```

Then `pnpm dev` and open `/`, `/daftar` and `/dashboard` in the browser.

#### Step 11. Close the task

- `.agents/docs/progress.md`: tick Task 0 and log the date.
- `.agents/docs/decisions.md`: one row per choice you made (versions, shadcn style, lint command).
- Commit on the branch in small commits, for example:
  - `chore: scaffold next.js app`
  - `chore: add folder layout and placeholders`
  - `chore: add shadcn button and vitest`
  - `chore: init supabase`
  - `docs: update progress and decisions`

---

## Part D. Done when (acceptance checks)

| ID | Check | How to verify |
| --- | --- | --- |
| T0-1 | The app installs and starts | `pnpm install`, `pnpm dev`, open `http://localhost:3000` |
| T0-2 | Lint passes | `pnpm lint` shows no errors |
| T0-3 | Types pass | `pnpm typecheck` shows no errors |
| T0-4 | Tests pass | `pnpm test` shows the 6 money tests passing |
| T0-5 | Production build works | `pnpm build` ends without errors |
| T0-6 | Supabase runs locally | `supabase start` and `supabase db reset` end without errors |
| T0-7 | Folder layout matches | Compare with Step 3. Nothing extra, nothing missing |
| T0-8 | Public and dashboard are separate | Neither layout imports from the other |
| T0-9 | Nothing private in Git | `git ls-files` shows no `.env.local`, no `reference/`, no `private-data/`, no `.xlsx` |
| T0-10 | No extra libraries | `package.json` matches section C2 |
| T0-11 | Docs updated | `progress.md` and `decisions.md` are current. No other doc was edited, except the README setup section |

---

## Part E. Report the agent must send

```
Task 0 report
- Checks: T0-1 ... T0-11, each pass or fail (with the command output for any fail)
- Versions used: node, pnpm, next, react, tailwind, shadcn, vitest, supabase CLI
- Choices I made that were not in the file: ...
- Problems and how I fixed them: ...
- Files I changed outside the layout list: ...
- Anything you should decide before Task 1: ...
```

---

## Part F. PM review (you, after the report)

Do not trust the report alone. Check by yourself, about 15 minutes.

1. **Run the commands.** On a clean checkout of the branch: `pnpm install`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `supabase start`. Docker must be running.
2. **Look at the pages.** `/`, `/daftar`, `/dashboard` all open. `/daftar` has no dashboard menu.
3. **Look at Git.**
   - `git status` is clean.
   - `git ls-files | grep -E "\.env|reference|private-data|\.xlsx"` shows nothing except `.env.example`.
   - `git log --oneline` shows small, clear commits.
4. **Look at the dependencies.** Open `package.json`. Anything not in C2? Ask why.
5. **Look at the documents.** `git diff main -- .agents AGENTS.md README.md`: only `progress.md`, `decisions.md` and the README setup section changed.
6. **Read the report.** Did the agent list choices it made? Good. A report with "no choices, no problems" is suspicious, so ask.

If all 11 checks pass:

```
git checkout main
git merge task-0-scaffold
git tag task-0-done
```

Then tell the agent: `Task 0 approved. Start Task 1 on a new branch task-1-core-tables. Read skills/db-migration/SKILL.md, SPEC.md, 03 and 04 first.`

If a check fails, send the agent only the failed IDs and ask for a fix on the same branch.

---

## Part G. Common problems

| Problem | Likely cause and fix |
| --- | --- |
| `supabase start` fails | Docker is not running, or ports 54321 to 54324 are in use. Start Docker or stop the other service |
| `supabase start` is very slow the first time | It downloads images. Wait once |
| The generator refuses to run in the folder | Use the temporary folder method in Step 1 |
| `pnpm lint` says the command is missing | The Next version has no `next lint`. Use `eslint .` and record it in `decisions.md` |
| `@/` imports fail in tests | `vite-tsconfig-paths` is missing in `vitest.config.ts` |
| shadcn init fails with a Tailwind version error | Run it again with the latest `shadcn@latest`, and record the versions |
| The agent adds Prettier, zod, Supabase libraries or other packages | Reject. They are not in C2. Ask it to remove them |