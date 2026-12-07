# 04 Data model (Postgres on Supabase)

This file says which data the system keeps, how the pieces connect, and which rules the database itself enforces.
The agent writes SQL migrations from this file. Read `SPEC.md` for behavior and `03-rules-and-roles.md` for permissions.

## Plain-words guide

- A **table** is one kind of thing (students, bills). A **row** is one example of it.
- A **foreign key (FK)** links a row to a row in another table. A bill points to one enrollment.
- A **constraint** is a rule the database enforces by itself (for example "one bill per enrollment per month"). Constraints protect the data even when the app has a bug.
- **Derived data** is calculated, not stored (for example "how much is still unpaid"). Storing it would let it get out of sync.
- **RLS (row-level security)** decides which rows each role may read or write, inside the database.

## Conventions

| Topic | Rule |
| --- | --- |
| Primary keys | `uuid` with `gen_random_uuid()`, except `audit_log` (bigint identity) |
| Money | `bigint`, whole rupiah. A single amount is at most 1.000.000.000. Never float or numeric with decimals |
| Months | `date` on the first day of the month, with `check (extract(day from col) = 1)` |
| Dates and times | Business dates are `date`. Moments are `timestamptz`, stored in UTC. Month boundaries use Asia/Jakarta |
| Names | `snake_case`, plural table names |
| Status values | Postgres enums |
| Who and when | Every table has `created_at`. Tables people edit also have `updated_at`. Actions record `*_by` as a `profiles.id` |
| Deleting | Money, students and history are never hard-deleted. Use a status, a cancel or void column |
| Migrations | One SQL file per change in `supabase/migrations/`. No manual changes to the database |

## Overview diagram

```mermaid
erDiagram
    profiles ||--o{ class_groups : "mentors"
    programs ||--o{ class_groups : "has"
    programs ||--o{ enrollments : "for"
    students ||--o{ enrollments : "has"
    registrations |o--o| enrollments : "became"
    class_groups ||--o{ enrollments : "holds"
    enrollments ||--o{ enrollment_status_history : "logs"
    enrollments ||--o{ bills : "billed by"
    bills ||--o{ payments : "paid by"
    bills ||--o{ bill_amount_changes : "logs"
    class_groups ||--o{ payment_windows : "sets"
    class_groups ||--o{ class_sessions : "meets"
    class_sessions ||--o| session_journals : "recorded in"
    session_journals ||--o{ attendance_records : "has"
    enrollments ||--o{ attendance_records : "attends"
    session_journals ||--o{ journal_revisions : "logs"
    expense_categories ||--o{ expenses : "groups"
    expenses ||--o{ expense_history : "logs"
```

Standalone tables: `app_settings`, `registration_attempts`, `opening_balances`, `month_reopenings`, `month_summaries`, `audit_log`.

## Enums

| Enum | Values |
| --- | --- |
| `user_role` | `founder`, `admin`, `mentor` |
| `enrollment_status` | `pending`, `active`, `rejected`, `graduated`, `stopped` |
| `enrollment_source` | `registration`, `manual`, `import` |
| `attendance_status` | `present`, `excused`, `sick`, `absent` |
| `session_mode` | `online`, `offline` |
| `session_state` | `scheduled`, `cancelled` |
| `journal_state` | `draft`, `submitted` |
| `expense_history_action` | `edit`, `cancel`, `restore` |

UI labels map to these values: Menunggu = pending, Aktif = active, Reject = rejected, Lulus = graduated, Nonaktif = stopped. Attendance: Hadir, Izin, Sakit, Alfa.

---

## Tables

### Access and settings

**`profiles`**: one row per login user. `id` equals `auth.users.id`.

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | FK to `auth.users` |
| full_name | text not null | |
| email | text not null | Unique, compared in lower case |
| role | user_role not null | |
| is_enabled | boolean not null default true | A disabled user cannot read or write anything |
| created_at, updated_at | timestamptz | |

Mentors are `profiles` with role `mentor`. A class group points to its mentor with a FK, not with a name.

**`app_settings`**: exactly one row (`id = 1`, enforced by a check).

| Column | Type |
| --- | --- |
| id | smallint PK check (id = 1) |
| course_name | text not null |
| address, bank, phone, email | text |
| founder_name, founder_role | text |
| updated_at | timestamptz |

### People and admissions

**`programs`**: seed with Illustration, UI/UX Design, Web Programming, 3D Design.

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| name | text not null | Unique |
| is_active | boolean default true | |

**`students`**: the person. Not the class.

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| full_name | text not null | |
| guardian_name | text not null | |
| phone | text not null | Digits only, `check (phone ~ '^[0-9]{9,15}$')`. Not unique: siblings share phones |
| email | text | |
| grade | text | |
| created_at, updated_at | timestamptz | |

Finding the same student: match on normalized name plus phone (trim, NFKC, lower case). Do this in code before inserting, and never use the phone alone.

**`registrations`**: what the parent sent. Never edited after insert.

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| student_name, guardian_name | text not null | As sent |
| phone | text not null | Digits only |
| email, grade, reason | text | |
| mode | session_mode | Online or offline |
| program_id | uuid FK programs not null | |
| consent_given | boolean not null | `check (consent_given)` |
| dedupe_key | text not null unique | Hash of normalized name + phone + program |
| submitted_at | timestamptz not null default now() | |

**`registration_attempts`**: for the rate limit only.

| Column | Type | Notes |
| --- | --- | --- |
| id | bigint identity PK | |
| ip_hash | text not null | Hash of the IP address. Never store the raw IP |
| created_at | timestamptz not null default now() | |

Index on (`ip_hash`, `created_at`). The server counts rows from the last hour: 10 or more means reject. Delete rows older than one day with a scheduled job.

### Classes and enrollments

**`class_groups`**

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| name | text not null | Not unique. The old file had duplicate labels |
| program_id | uuid FK programs | |
| mentor_id | uuid FK profiles | Must be a profile with role `mentor` (check in code) |
| whatsapp_group_url | text | Only `https://chat.whatsapp.com/<code>`, validated |
| is_active | boolean default true | |
| created_at, updated_at | timestamptz | |

**`enrollments`**: a student in a class. Holds the status.

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| student_id | uuid FK students not null | |
| program_id | uuid FK programs not null | |
| class_group_id | uuid FK class_groups | Null until approved or entered |
| registration_id | uuid FK registrations unique | Null for manual and import |
| source | enrollment_source not null | |
| source_key | text unique | For `registration` and `import`: same hash as `registrations.dedupe_key`. Makes import and approve safe to repeat |
| status | enrollment_status not null default 'pending' | |
| monthly_fee | bigint not null default 0 | `check (monthly_fee between 0 and 1000000000)` |
| start_month | date not null | First of month |
| registered_on | date | |
| course_started_on | date | |
| finished_on | date | |
| created_at, updated_at | timestamptz | |

Constraints:

- `unique (student_id, class_group_id)` where `class_group_id is not null`. Same student in the same class twice is refused.
- `check (course_started_on is null or registered_on is null or course_started_on >= registered_on)`.
- `check (finished_on is null or course_started_on is null or finished_on >= course_started_on)`.
- `check (finished_on is null or registered_on is null or finished_on >= registered_on)`.
- `check (source = 'import' or status <> 'graduated' or (class_group_id is not null and finished_on is not null))`. Historical graduated rows from the Excel import lack class group and finish date; manual and form transitions to `graduated` still require both (`SPEC.md` STU-4).
- The rule "active needs a class group and a fee above 0" is **not** a database check. Imported active students may have neither (see `SPEC.md` STU-7). The app enforces it on manual activation and on approve.

Derived, not stored:

- **needs review** = `status = 'active' and (monthly_fee = 0 or class_group_id is null)`.
- **has taken part** = a row exists in `enrollment_status_history` with `to_status` in (`active`, `graduated`).
- **duration text**: calculated in code from the rules in `SPEC.md`.

**`enrollment_status_history`**: insert-only.

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| enrollment_id | uuid FK not null | |
| from_status | enrollment_status | Null for the first row |
| to_status | enrollment_status not null | |
| finished_on | date | |
| changed_by | uuid FK profiles | Null for public registration |
| changed_at | timestamptz not null default now() | |

A trigger writes a row whenever `enrollments.status` changes (and on insert). A trigger blocks update and delete on this table.

**`payment_windows`**: payment dates per class and month.

| Column | Type | Notes |
| --- | --- | --- |
| class_group_id | uuid FK | |
| month | date | First of month |
| window_start, window_end | date not null | `check (window_start <= window_end)` |
| PK | (class_group_id, month) | |

### Billing

**`bills`**

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| enrollment_id | uuid FK not null | |
| month | date not null | First of month |
| amount | bigint not null | `check (amount between 1 and 1000000000)` |
| is_opening | boolean not null default false | Opening bill from cutover |
| invoice_number | text not null unique | Format `INV-YYYYMM-<8 characters>` |
| due_date | date not null | Window end if a window exists, else the 28th |
| payment_start, payment_end | date | Copied from the window |
| settled_at | timestamptz | The exact moment the bill became fully paid. Null if not fully paid |
| created_at | timestamptz | |

Constraints:

- `unique (enrollment_id, month) where not is_opening`. One regular bill per enrollment per month.
- `unique (enrollment_id) where is_opening`. At most one opening bill per enrollment.

Opening bills use the cutover month and `is_opening = true`, so reports can show them apart from monthly billing.

**`bill_amount_changes`**: insert-only.

| Column | Type |
| --- | --- |
| id | uuid PK |
| bill_id | uuid FK not null |
| old_amount, new_amount | bigint not null |
| reason | text not null, not empty |
| changed_by | uuid FK profiles |
| changed_at | timestamptz default now() |

**`payments`**

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| bill_id | uuid FK not null | |
| amount | bigint not null | `check (amount between 1 and 1000000000)` |
| paid_on | date not null | Date money was received |
| method | text | |
| note | text | |
| proof_path | text | Path in the private Storage bucket. Image or PDF |
| request_id | uuid not null unique | Idempotency key from the form. The same request sent twice saves once |
| status | text not null default 'confirmed' | Ready for a payment gateway later |
| provider | text not null default 'manual' | Ready for a payment gateway later |
| created_by | uuid FK profiles | |
| created_at | timestamptz | |
| voided_at | timestamptz | |
| voided_by | uuid FK profiles | |
| void_reason | text | |

Constraint: `check ((voided_at is null) = (void_reason is null) and (voided_at is null) = (voided_by is null))`. A void always has a reason and a person.
A payment is never deleted. A trigger blocks `delete` and blocks changing any column except the three void columns.

Derived, not stored: **paid amount** = sum of non-void payments. **balance** = bill amount minus paid amount. **bill status** = unpaid, partial or paid. Provide these in a view `bill_balances`.

**Recording a payment** must be one database function (`record_payment`) that, inside one transaction:

1. Locks the bill row (`select ... for update`).
2. Returns the existing payment if `request_id` already exists.
3. Refuses if the amount is more than the balance (no overpay).
4. Inserts the payment, and sets `settled_at = now()` if the bill is now fully paid.

Void uses a similar function (`void_payment`): it sets the three void columns, and sets `settled_at` back to null if the bill is no longer fully paid. Editing a bill amount uses `change_bill_amount`: it refuses an amount below what was already paid, writes `bill_amount_changes`, and updates `settled_at`. Optionally it also updates `enrollments.monthly_fee`.

### Schedule and teaching

**`class_sessions`**

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| class_group_id | uuid FK not null | |
| session_date | date not null | |
| start_time, end_time | time not null | `check (start_time < end_time)` |
| mentor_id | uuid FK profiles | Defaults to the class group's mentor |
| room | text | |
| mode | session_mode not null | |
| state | session_state not null default 'scheduled' | A cancelled session keeps its row |
| created_at, updated_at | timestamptz | |

Conflict rules:

- Database: an exclusion constraint on (`class_group_id`, `session_date`, time range) where `state = 'scheduled'`, using `btree_gist`. A class group cannot overlap itself.
- App: two sessions with the same normalized class name and overlapping time on the same date are refused, even across class groups. Different class names may run at the same time.

**`session_journals`**: one per session.

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| session_id | uuid FK unique not null | |
| mentor_id | uuid FK profiles not null | The mentor who owns this journal |
| state | journal_state not null default 'draft' | |
| material, submaterial, indicator | text | Required to submit |
| obstacle, solution, note | text | Optional |
| teaching_hours | text | The prototype calls it `jp` (jam pelajaran) |
| submitted_at | timestamptz | |
| created_at, updated_at | timestamptz | |

Submit rules: the session date is today or earlier, the roster is not empty, material, submaterial and indicator are filled, and every roster student has an attendance value. After submit, any edit needs a written reason and writes a row to `journal_revisions`.

**`attendance_records`**: the roster of a session, saved with the journal.

| Column | Type | Notes |
| --- | --- | --- |
| journal_id | uuid FK not null | |
| enrollment_id | uuid FK not null | |
| status | attendance_status | Null while a draft and unchecked. Null is **not** absent |
| PK | (journal_id, enrollment_id) | |

The roster is fixed when the journal is first saved. It is every enrollment of the class group that is `active`, or was taking part and finished on or after the session date, and whose course start date and start month are not after the session date. After submit the roster does not change, even if enrollments change later.

**`journal_revisions`**: insert-only.

| Column | Type |
| --- | --- |
| id | uuid PK |
| journal_id | uuid FK not null |
| reason | text not null |
| snapshot | jsonb not null |
| changed_by | uuid FK profiles |
| changed_at | timestamptz default now() |

Derived, not stored: attendance percent, absence counts and the mentor flag (2 or more absences, or under 75% with at least 3 recorded meetings). Count only submitted journals.

### Finance

**`expense_categories`**

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| name | text not null | Unique on `lower(name)` |
| is_default | boolean default false | |

Seed: Honor mentor, Operasional, Lainnya (all `is_default`). The Founder can add more. Deleting a category is not allowed.

**`expenses`**

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| category_id | uuid FK not null | |
| name | text not null | |
| amount | bigint not null | `check (amount between 1 and 1000000000)` |
| spent_on | date not null | |
| cancelled_at | timestamptz | |
| cancel_reason | text | |
| created_by | uuid FK profiles | |
| created_at, updated_at | timestamptz | |

**`expense_history`**: insert-only. Columns: `id`, `expense_id`, `action` (expense_history_action), `reason` (not empty), `before` jsonb, `after` jsonb, `changed_by`, `changed_at`.

**`opening_balances`**: one row, entered once at cutover.

| Column | Type | Notes |
| --- | --- | --- |
| id | smallint PK check (id = 1) | |
| effective_month | date not null | The cutover month |
| opening_cash | bigint not null | Rp 3.400.000 |
| created_by | uuid FK profiles | |
| created_at | timestamptz | |

### Months, reports and audit

**`month_reopenings`**: the Founder reopens a closed month.

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| month | date not null | |
| reason | text not null, not empty | |
| reopened_by | uuid FK profiles not null | |
| reopened_at | timestamptz default now() | |
| closed_again_at | timestamptz | Set when the month is closed again |

A month is **locked** when it is earlier than the current month (Asia/Jakarta) and has no reopening with `closed_again_at is null`. Provide one function `is_month_locked(month)`.

**`month_summaries`**: the frozen monthly report.

| Column | Type | Notes |
| --- | --- | --- |
| month | date PK | |
| registrations_count | integer | |
| billed, unpaid, received, expenses_total, mentor_honor, net_cash | bigint | |
| opening_cash, closing_cash | bigint | Closing = opening + net cash |
| pdf_path, xlsx_path | text | Files in Storage |
| created_at | timestamptz | |

Created at month end. After that it is never updated. An all-time summary is calculated on demand and not stored.

Live month numbers: `received` uses the payment date and ignores voided payments. `expenses_total` ignores cancelled expenses. `net_cash = received - expenses_total`.

**`audit_log`**: insert-only.

| Column | Type | Notes |
| --- | --- | --- |
| id | bigint identity PK | |
| at | timestamptz not null default now() | |
| actor_id | uuid FK profiles | Null for public registration |
| action | text not null | For example `payment.record`, `student.update` |
| entity_type | text not null | |
| entity_id | uuid | |
| reason | text | |
| details | jsonb | Short, readable summary of the change |

Index on (`at` desc) and on (`entity_type`, `entity_id`). Write audit rows inside the same transaction as the change.

---

## What the database enforces and what the app enforces

| Rule | Where |
| --- | --- |
| One regular bill per enrollment per month | Database (unique index) |
| No overpayment, safe retries | Database function with a row lock |
| Payments, history and audit rows are never edited or deleted | Database triggers |
| Date order on an enrollment | Database checks |
| Graduated needs a class group and a finish date | Database check |
| A class group cannot overlap itself | Database exclusion constraint |
| Active needs a class group and fee above 0 (manual path) | App |
| Same normalized class name cannot overlap across groups | App |
| Month lock | Database function `is_month_locked`, called by the write functions for payments, expenses and bill edits |
| Who may do what | App and RLS (below) |

## Row-level security

RLS is on for every table. No policy for the `anon` role: the public registration page writes through a server route that uses the service key, and it can only insert into `registrations` and `registration_attempts`.

| Table | Founder | Admin | Mentor |
| --- | --- | --- | --- |
| profiles, app_settings | read and write | read | read own row |
| programs, expense_categories | read and write | read | read programs |
| registrations, students | read and write | read and write | none |
| enrollments, enrollment_status_history | read and write | read and write | none |
| class_groups | read and write | read and write | read own groups |
| payment_windows | read and write | read and write | none |
| bills, payments, bill_amount_changes | read and write | read, record payments, edit bill amount, no void | none |
| class_sessions | read and write | read and write | read own sessions only |
| session_journals, attendance_records, journal_revisions | read | read | read and write own |
| expenses, expense_history, opening_balances | read and write | none | none |
| month_summaries, month_reopenings | read and write | none | none |
| audit_log | read | read | none |

Mentors do not get `select` on `students` or `enrollments`. Give them a view `mentor_class_students` that returns only enrollment id, student name, grade, class group, status and the dates. No phone, guardian, fee or bill. The view filters by `class_groups.mentor_id = auth.uid()`.

Admin-only restrictions that RLS cannot express (such as blocking Admin from voiding payments) are enforced inside the database functions by checking the caller's role.

## Storage buckets

| Bucket | Content | Access |
| --- | --- | --- |
| `payment-proofs` | Payment proof images and PDFs | Private. Founder and Admin only. Max 5 MB. Types: jpeg, png, webp, pdf |
| `reports` | Monthly PDF and .xlsx | Private. Founder only |

## Migration order

1. Extensions (`btree_gist`), enums, `profiles`, `app_settings`
2. `programs`, `students`, `registrations`, `registration_attempts`
3. `class_groups`, `enrollments`, status history and its trigger
4. `payment_windows`, `bills`, `bill_amount_changes`, `payments`, `bill_balances`, payment functions
5. `class_sessions`, journals, attendance, revisions
6. `expense_categories`, `expenses`, `expense_history`, `opening_balances`
7. `month_reopenings`, `month_summaries`, `is_month_locked`
8. `audit_log` and audit writes in the functions
9. RLS policies, views, storage buckets
10. Seed: programs, expense categories, one settings row, fake demo data

Fake demo data goes in `supabase/seed.sql`. It uses invented names only. Never put real student data in a migration or seed.

## Excel import mapping

| Excel | Becomes |
| --- | --- |
| Student name, phone | `students` (find or create by normalized name + phone) |
| Program (UI/UX Design Advance becomes UI/UX Design) | `enrollments.program_id` |
| Status: Active, Graduated, Terminated | `active`, `graduated`, `stopped` |
| (no fee, no class group) | `monthly_fee = 0`, `class_group_id = null`, shown as needs review |
| Empty rows | Skipped, with a reason in the preview |

Set `source = 'import'` and `source_key = hash(normalized name + phone + program)`. Importing the same file twice is then safe. Write one status history row per enrollment.

## Points for the PM

1. **Month lock.** This model blocks new, edited and voided payments and expenses dated in a closed month, and bill edits for closed months, unless the Founder reopens the month. A mistake is fixed with a new record in the current month. The frozen monthly summary never changes. Confirm this is what "locked" means for the client.
2. **Opening bills.** They use the cutover month and a flag, one per enrollment. Confirm.
3. **Same student across programs.** Matching on normalized name plus phone means two children with the same name and the same phone become one student. This is rare and fixable by hand. Confirm.
4. **Mentors are login users.** The prototype used a fixed list of four mentors. Here a mentor is a profile the Founder creates. Confirm.
5. **Teaching hours.** The journal keeps a free-text field for the prototype's `jp`. Confirm what it means and whether it should be a number.
