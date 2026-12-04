# 00 Project brief

## What we are building

Crygle Academy is a lightweight web system for a small digital course academy.
Programs: Illustration, UI/UX Design, Web Programming and 3D Design. One student can join several programs.

The system handles admissions, student data, monthly class bills and payments, class schedule, attendance and a simple cash report.
It is **not** an ERP and **not** accounting software.

One developer builds it for a client. The client owns every account it runs on.

## Who uses it

- **Founder**: full access.
- **Admin**: daily operations.
- **Mentor**: own classes only.
- **Student**: not in version 1.

Details are in `03-rules-and-roles.md`.

## Sources

| Source | How to use it |
| --- | --- |
| Scope Boundary v1.1 (a Claude Doc, summarized in `01-scope.md`) | The scope. It wins over everything. |
| UI prototype zip: `Crygle-Academy-Source-Code-Owner-Mentor-VSCode` | Reference for screens, flows and business rules. It is a UI-focus mock, not production code. Start with `BACA-DULU.txt` and `crygle-academy/PROJECT.md`. Rules are in `app/domain.ts`, `app/access.ts` and `app/student-lifecycle.ts`. |

Do not copy the prototype's data storage. Use relational Postgres tables.

## Data and cutover

- The database is the source of truth. Google Sheets is only a reporting layer. An export is a report, not a backup.
- Backups: automatic database backups from the hosting plan, plus a periodic copy to storage the client owns.
- Cutover is per month. Opening cash balance: Rp 3.400.000. Unpaid student bills: Rp 15.450.000, created as opening bills. Payment history is not imported.
- The mock and prototype use fake student data for the opening bills.

### The client's Excel student file

- 67 real students: 43 active, 22 graduated, 2 terminated.
- 94 empty rows are marked Active. Skip them.
- "UI/UX Design Advance" is entered as UI/UX Design. "Terminated" maps to the status `stopped`.
- Phone numbers are messy and shared between siblings. Never use a phone number as an ID.
- The file has no fee, class group, mentor or payments. Admin or Founder enters fee and class group in the system.
- Real student data is entered after development and before deployment. No real list exists yet.
- Never commit the real file to Git. Develop with fake data.

## Handoff

The client gets the source code and a short guide: how to deploy, how to restore a backup, and how to change keys and passwords.
Keep a `README.md` that can become that guide. Support after handoff is not part of version 1.
