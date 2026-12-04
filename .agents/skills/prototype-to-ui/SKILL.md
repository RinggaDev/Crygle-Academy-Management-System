---
name: prototype-to-ui
description: Use when building a real screen from the UI prototype. Ensures every element in the prototype is backed by real data, a real action and a permission, so the UI is fully implementable.
---

# Prototype to real UI

The prototype is in `reference/prototype/` (not in Git, may contain real names; never copy its data). It is a UI-focus mock. Its main screen file is `app/page.tsx` (one large file). Find a screen by its Indonesian labels, for example "Data siswa" or "Pendaftaran". Its rules are in `app/domain.ts`, `app/student-lifecycle.ts`, `app/teaching.ts` and `app/access.ts`.

## Steps

1. **Inventory.** Open the screen in the prototype. List every element: each field, button, filter, table column, badge, empty state and message.
2. **Back every element.** For each one write: the table and column it reads, the action it triggers, and the role allowed. Put this in a short table in your task notes.
3. **Find gaps.** If an element has no backing (no data, no rule, no role), do not fake it. Ask the PM, then add it to `SPEC.md` or drop it.
4. **Build.** Reuse the prototype's look: Tailwind and the shadcn/ui components. Keep the Indonesian labels.
   - Server data comes from `queries.ts`. Changes go through server actions.
   - No hard-coded data in production code. Use the seed for demos.
5. **States.** Every screen has: loading, empty, error, and no-permission. Forms show server error messages in clear Indonesian.
6. **Roles.** Open the screen as each role. Hide what the role may not use, and confirm the server refuses it anyway.
7. **Lists.** Pagination, search and filters work on the server side.
8. **Done.** Compare side by side with the prototype. Every element is either working or recorded as a PM decision.

## Do not

- Copy the prototype's data storage, `seed.json` or its state-as-one-object approach.
- Leave a button that does nothing.
- Show phone numbers, fees or bills to a Mentor.
- Reveal real student data in screenshots, tests or commits.
