# SPEC: what each feature must do

This file says what the system must do and how we know it is done.
Read `01-scope.md` (limits) and `03-rules-and-roles.md` (rules) first. This file does not repeat them.

## How to use this file

- Each module has user stories, screens, rules and **Done when** checks. A task is finished only when its checks pass.
- Checks have IDs (ADM-1, STU-3). Use them in tests and commit messages.
- The prototype (UI-focus mock) is the reference for screens and labels. If this file and the prototype disagree, this file wins.
- "Spec choice" marks something the prototype did not decide. The PM confirms it (see "Points for the PM" at the end).
- UI labels are Indonesian, as in the prototype. Code and docs are English.

## Module status

| # | Module | Spec status |
| --- | --- | --- |
| 1 | Admissions | Detailed |
| 2 | Student data | Detailed |
| 3 | Class payments | Detailed |
| 4 | Class schedule | Detailed |
| 5 | Teaching | Outline |
| 6 | Finance and exports | Outline |
| 7 | Access, users and audit | Detailed |

Make an outline detailed just before you build that module.

## Words used here

- **Registration**: what a parent or student sends on the public page. It is kept as it was sent.
- **Student**: the person (name, guardian, WhatsApp, email, grade).
- **Enrollment**: a student in one class group, with a monthly fee, a start month and a status. Spec choice: the status lives on the enrollment. One student can have several enrollments.
- **Class group**: a named class with one mentor, for example a program and time slot.

---

## 1. Admissions

### User stories

- As a parent, I can send a registration without logging in.
- As an Admin, I see every registration in an inbox, newest first, with its current status.
- As an Admin, I can approve a registration by choosing a class group, a monthly fee and a start month, so the enrollment becomes active and its first bill is created.
- As an Admin, I can reject a registration.
- As an Admin, I can import existing and past students from an Excel file.

### Screens

**1.1 Public registration page** (no login, separate from the dashboard)

| Field | Required | Notes |
| --- | --- | --- |
| Student name | yes | |
| Guardian name | yes | |
| WhatsApp number | yes | Digits only after cleaning, 9 to 15 digits |
| Program | yes | One of the four programs |
| Grade | no | |
| Mode | no | Online or Offline |
| Email | no | |
| Reason for joining | no | |
| Consent | yes | Checkbox. The server checks it |

Required and optional fields follow the prototype's registration records. Confirm the exact list with the PM.

**1.2 Registration inbox** (Founder, Admin)

- A table of all registrations, newest first. Columns: date, student name, guardian, WhatsApp, program, status.
- Status is the live status of the linked enrollment. A registration with no enrollment yet shows `Menunggu`.
- Approved, rejected and stopped registrations stay in the list. A filter by status is available.
- A detail view shows the original answers, exactly as sent.
- Actions: **Setujui & aktifkan** (approve), **Reject**.

**1.3 Approve dialog**

- Fields: class group (required), monthly fee (required, whole rupiah, more than 0), start month (default: month of registration).
- On save: create the student and the enrollment as `Aktif`, then create the bill for the start month (see Class payments).

**1.4 Excel import** (Founder, Admin)

- Upload an .xlsx file, see a preview, then confirm. Nothing is saved before the confirm.
- The preview shows rows that will be imported, rows that will be skipped, and a reason for each skipped row.
- Mapping: student name, WhatsApp, status, program. Status `Terminated` becomes `stopped`. "UI/UX Design Advance" becomes UI/UX Design.
- Skip empty rows, even when they are marked Active.
- Imported active students have no fee and no class group. They are saved with fee 0 and shown as **needs review** until Admin or Founder fills both (see STU-7).
- Payment history is not imported.

### Rules

- A registration is stored on its own and never edited. The student record can be edited.
- A new registration creates a student and an enrollment with status `Menunggu`, no class group and no fee.
- Duplicate check: the same normalized name, phone and program is not saved twice. Normalize by trimming, lower-casing and keeping digits of the phone.
- Rate limit: 10 submissions per hour per IP address. Store only a hash of the IP address, never the raw IP.
- The public page and its tables expose no dashboard data.
- Approving the same registration twice does nothing the second time.
- Every approve and reject writes an audit row.

### Done when

- **ADM-1** A parent can submit a valid registration without login, and it appears in the inbox as `Menunggu`.
- **ADM-2** Missing required fields or missing consent are rejected by the server, not only by the browser.
- **ADM-3** The same registration sent twice appears once.
- **ADM-4** The 11th submission from one IP address within an hour is rejected.
- **ADM-5** Approving with class group, fee and start month creates an active enrollment and the first bill. Approving again changes nothing.
- **ADM-6** Approve is blocked if the fee is missing or 0, or if no class group is chosen.
- **ADM-7** Rejecting keeps the registration in the inbox with status `Reject`.
- **ADM-8** The original answers of a registration never change, even after the student record is edited.
- **ADM-9** The import preview lists skipped rows with reasons. Cancelling saves nothing.
- **ADM-10** Importing the same file twice does not create duplicate students.
- **ADM-11** A Mentor cannot open the inbox or the import. This is enforced on the server.

---

## 2. Student data

### User stories

- As an Admin, I can see all students and enrollments, search them, and filter by status and class group.
- As an Admin, I can add a student by hand and edit their data.
- As an Admin, I can change an enrollment status and see its history.
- As an Admin, I can find enrollments that still need a fee or class group, and fix them.

### Screens

**2.1 Student list** ("Data siswa") (Founder, Admin)

- Columns: student name, guardian, WhatsApp, class group, monthly fee, start month, status, duration.
- Search by name or WhatsApp. Filters: status, class group, program, needs review.
- Pagination on the list.
- Button **Tambah siswa**.

**2.2 Student form**

| Field | Required | Rule |
| --- | --- | --- |
| Student name | yes | |
| Guardian name | yes | |
| WhatsApp | yes | Keep digits only, 9 to 15 digits |
| Grade | no | |
| Class group | when status is `Aktif` or `Lulus` | |
| Monthly fee | when status is `Aktif` (see STU-7 for imported) | Whole rupiah, from 0 up to 1.000.000.000 |
| Start month | yes | Format YYYY-MM. Default: current month |
| Status | yes | `Menunggu`, `Aktif`, `Reject`, `Lulus`, `Nonaktif` |
| Registration date | no | |
| Course start date | no | |
| Finish date | when status is `Lulus` | For `Reject`, `Lulus` and `Nonaktif`, default to today when the status changes |

**2.3 Status history** (in the student form)

- A list of changes: from, to, date and time, finish date.

### Rules

- The same student name in the same class group cannot be added twice. The same name in different class groups is allowed and is a separate enrollment.
- Date order: registration date <= course start date <= finish date. Break it and the save is refused.
- Status changes follow `03-rules-and-roles.md`. Every change is saved to the history with a time.
- A student who was ever `Aktif` or `Lulus` counts as "has taken part", even after a later change.
- When an enrollment becomes `Aktif` for the first time, the bill for its start month is created, if a fee is set.
- Phone numbers are never used as an ID.
- Every create and edit writes an audit row.

**Duration shown in the list**

| Case | Text |
| --- | --- |
| Status `Menunggu`, or `Reject` with no participation | Belum mengikuti kelas |
| Course start date set | Full months and remaining days from the start date to the finish date, or to today if still running |
| No course start date | Calendar months counted from the start month, inclusive, labeled as based on the start month |
| Finish date missing for a stopped status | Tanggal selesai belum diisi |
| Finish date before start date | Show the error text |

### Done when

- **STU-1** The list can be searched by name or WhatsApp and filtered by status and class group.
- **STU-2** A student cannot be saved without name, guardian and a valid WhatsApp number.
- **STU-3** Making an enrollment `Aktif` needs a class group and a fee greater than 0, except for imported students (STU-7).
- **STU-4** Making an enrollment `Lulus` needs a class group and a finish date.
- **STU-5** The same name in the same class group is refused. The same name in another class group is accepted.
- **STU-6** Each status change adds a history row with a time. History rows cannot be edited.
- **STU-7** An imported active student with fee 0 or no class group appears under "needs review". After the fee and class group are entered, the student leaves that list and the bill for the start month is created.
- **STU-8** Date order is checked on the server. A wrong order is refused with a clear message.
- **STU-9** Duration text matches the table above for every case. Unit tests cover each case.
- **STU-10** A Mentor cannot open the student list. A Mentor sees only the short list of their own class (see Teaching).

---

## 3. Class payments

### User stories

- As a Founder or Admin, I can see all monthly and opening bills, filter them by month, class group and payment status, and generate missing monthly bills safely.
- As a Founder or Admin, I can record full or partial transfer payments against a bill, edit a single bill amount with a written reason (optionally updating the monthly fee), and configure per-class payment-date windows.
- As a Founder, I can void a mistaken payment with a written reason and set the cutover opening cash balance.
- As a Founder or Admin, I can download a paid PDF invoice and open a pre-filled `wa.me` WhatsApp reminder or invoice message for the guardian to send manually.

### Screens

**3.1 Bills & payments workspace** (`/dashboard/payments`, Founder and Admin)

- Summary cards for the selected month (`YYYY-MM`): **Total tagihan**, **Lunas tercatat**, **Sisa tagihan**, **Uang masuk bulan ini** (non-void payments with `paid_on` inside the selected month).
- Filters & search: billing month (`YYYY-MM`), class group, payment status (`Semua status`, `Belum bayar`, `Sebagian`, `Lunas`), bill type (`Semua`, `Reguler`, `Saldo awal`), student name search, and server-side pagination.
- Actions: **Buat tagihan bulanan** (repeat-safe), **Atur jadwal pembayaran** (per class group and month), and **Saldo awal cutover** (opening bills + Founder-only opening cash balance).
- Row actions: **Catat bayar**, **Detail** (payment history + amount-change history), **Ubah nominal**; when `Lunas`, **Invoice** (preview + **Unduh PDF**) and **Kirim invoice** (`wa.me` composer).

**3.2 Accept payment dialog** (`Catat pembayaran`, Founder and Admin)

| Field | Required | Rule |
| --- | --- | --- |
| Amount (`amount`) | yes | Whole rupiah, `1` up to remaining balance (`<= 1.000.000.000`) |
| Payment date (`paid_on`) | yes | `YYYY-MM-DD`, month must not be locked |
| Method (`method`) | no | e.g. `Transfer bank`, `QRIS`, `Tunai` |
| Note (`note`) | no | Optional transfer reference/note |
| Request ID (`request_id`) | yes (hidden UUID) | Idempotency key so double-submit saves once |

No proof file upload in version 1 (`payments.proof_path` stays nullable in Postgres for a later phase). Includes an inline **Ingatkan wali melalui WhatsApp** shortcut when unpaid/partial.

**3.3 Bill detail & void dialog** (`Riwayat pembayaran` / `Koreksi pembayaran`)

- Lists all recorded payments on the bill, keeping voided rows visible with badge `Dibatalkan`, void timestamp, and void reason; also lists `bill_amount_changes` history.
- **Koreksi / Batalkan pembayaran** (Founder only): requires written `reason`; refused if `paid_on` month is locked.

**3.4 Edit bill amount dialog** (`Ubah nominal tagihan`, Founder and Admin)

- Fields: new amount (whole rupiah `>= max(1, paid_amount)` and `<= 1.000.000.000`), written `reason` (required), checkbox **Gunakan juga sebagai tarif bulanan siswa berikutnya** (`update_monthly_fee`). Refused if the bill's month is locked.

**3.5 Payment window dialog** (`Atur jadwal pembayaran kelompok`, Founder and Admin)

- Fields: `class_group_id` (required), billing `month` (`YYYY-MM`, required), `window_start` and `window_end` (`window_start <= window_end`, may fall in an adjacent calendar month). Updates `payment_windows` and syncs `payment_start`, `payment_end`, and `due_date = window_end` on matching regular bills for that class and month.

**3.6 Invoice preview, PDF & WhatsApp composer** (Founder and Admin)

- **Invoice PDF** (`/api/invoices/[billId]/pdf`, generated server-side with `pdf-lib`): available **only** when `bill_status = 'paid'`. Reads academy header/bank/founder details from `app_settings`, shows `LUNAS`, invoice number (`INV-YYYYMM-<8 chars>`), student, guardian, class/program, period, billed/paid total, Indonesian `terbilang`, payment date(s), and recorded `settled_at` in `Asia/Jakarta` (`WIB`).
- **WhatsApp (`wa.me`) composer**: editable plain-text message + guardian phone field + **Salin pesan** + **Buka WhatsApp wali** (`https://wa.me/<number>?text=<encoded>`). Staff press send in WhatsApp and attach the downloaded PDF by hand (no automatic sending, no public download link).

### Rules

- Balances (`paid_amount`, `balance`, `bill_status`) come from `bill_balances` and database functions, never ad-hoc float math.
- `record_payment` locks the `bills` row (`select ... for update`), returns the existing row on duplicate `request_id`, refuses overpayment, and stamps `settled_at = now()` at full settlement.
- Payments are never deleted; a trigger blocks `DELETE` and blocks changing any column except `voided_at`, `voided_by`, `void_reason`.
- Month lock (`is_month_locked`): blocks recording or voiding a payment dated (`paid_on`) in a closed month and blocks editing a bill of a closed month unless reopened by the Founder (`month_reopenings`).
- Mentor never accesses `/dashboard/payments`, `/api/invoices/*`, `bills`, `payments`, `payment_windows`, `opening_balances`, fees, or guardian phones.
- Every billing/money write records an `audit_log` row in the same transaction.

### Done when

- **PAY-1** Founder and Admin can filter bills by month, class group, payment status (`Belum bayar`, `Sebagian`, `Lunas`) and bill type, search by student name, and paginate on the server.
- **PAY-2** Repeat-safe monthly bill generation creates one regular bill (`INV-YYYYMM-<8 chars>`) per eligible active enrollment (`active`, class group set, `monthly_fee > 0`, `start_month <= month`) and skips ineligible or already-billed enrollments.
- **PAY-3** Approving a registration (`ADM-5`), creating an active student with a fee, or completing fee and class group for an imported active student (`STU-7`) creates the `start_month` regular bill without duplicates.
- **PAY-4** Saving a payment window (`window_start <= window_end`) for a class group and month sets `payment_start`, `payment_end`, and `due_date = window_end` on matching regular bills and future generated bills; default `due_date` without a window is the 28th (clamped to month end).
- **PAY-5** Recording a payment supports partial payments, updates `bill_balances`, and sets `settled_at` at the exact moment the bill becomes fully paid.
- **PAY-6** Overpaying a bill is refused, including when two payments for one bill are submitted at the same time (`T5-1`).
- **PAY-7** Submitting the same `request_id` twice saves one payment and leaves balance and `settled_at` unchanged (`T5-2`).
- **PAY-8** Payments cannot be deleted or edited; only the Founder can void a payment with a written reason (Admin and Mentor refused), reopening the balance, clearing `settled_at` when unpaid, and keeping the voided row visible (`T5-3`, `T5-6`).
- **PAY-9** Founder and Admin can edit a single bill amount with a written reason and optional `monthly_fee` update; amounts below `paid_amount` are refused, `bill_amount_changes` is insert-only, and `settled_at` updates accurately.
- **PAY-10** Month lock blocks recording or voiding payments dated (`paid_on`) in a closed month and blocks editing bills of a closed month until reopened by the Founder, while allowing current-month `paid_on` payments for older unpaid bills.
- **PAY-11** Opening cutover data supports at most one `is_opening = true` bill per enrollment alongside regular bills, plus Founder-only entry of the single `opening_balances` cash row.
- **PAY-12** Invoice preview and server-generated PDF (`/api/invoices/[billId]/pdf`) show academy data from `app_settings`, exact amounts, `terbilang`, and `settled_at` in WIB, and are blocked until the bill is fully paid (`T5-4`).
- **PAY-13** WhatsApp `wa.me` links normalize guardian numbers (`0...` -> `62...`, `8...` -> `628...`, `62...` -> `62...`) and URL-encode plain-text reminder and invoice messages without sending anything automatically (`T5-5`).
- **PAY-14** Every billing and payment action writes an `audit_log` row, and a Mentor is refused on the server and by RLS from every money page, route, table, and column (`T5-6`).

## 4. Class schedule

### User stories

- As a Founder or Admin, I can manage full class groups (name, program, mentor, optional WhatsApp group link, active/inactive status).
- As a Founder or Admin, I can generate a full month of recurring class sessions from a weekly weekday pattern while skipping holiday dates, without creating duplicates or overlapping schedules.
- As a Founder or Admin, I can view sessions by week or month (calendar or list), filter by class group and mentor, and reschedule or cancel individual sessions.
- As a Mentor, I can view my own scheduled sessions only, and cannot create, edit, cancel, or view other mentors' schedules.

### Task 6B (basics) vs Task 9 (polish)

- **Build in Task 6B (basics):** full Class groups management, recurring session generator (repeat-safe), database + app conflict checks, month/week list & calendar views with class group and mentor filters, per-session reschedule and cancel (`state = 'cancelled'` keeps the row), Mentor read-only own-sessions view, and audit rows.
- **Defer to Task 9 (polish):** Schedule PDF export (per-group and combined monthly schedule + payment window PDF) and enhanced calendar/print layouts.

### Screens

**4.1 Class groups management** (`/dashboard/schedule/groups` or tab/drawer on `/dashboard/schedule`, Founder and Admin)

| Field | Required | Rule |
| --- | --- | --- |
| Name (`name`) | yes | Text, max 150 chars. Duplicate display names are allowed (`04-data-model.md`) |
| Program (`program_id`) | yes | Active program from `programs` |
| Mentor (`mentor_id`) | yes | Enabled profile with role `mentor` |
| WhatsApp group URL (`whatsapp_group_url`) | no | Must match `^https://chat\.whatsapp\.com/[A-Za-z0-9_-]+$` if provided |
| Active (`is_active`) | yes | Boolean, default `true` |

Editing a class group's name or mentor automatically reflects on linked sessions when displayed (joined live by `class_group_id`).

**4.2 Schedule workspace** (`/dashboard/schedule`, Founder and Admin; Mentor sees own sessions read-only)

- Views: **Kalender** (month grid and week view) and **Daftar** (chronological list), with period selector (`YYYY-MM` or week), filter by **Kelompok kelas**, filter by **Mentor** (Founder/Admin), and search by class/room.
- Cancelled sessions (`state = 'cancelled'`) remain stored and visible with badge `Dibatalkan` (never hard-deleted).
- Actions (Founder and Admin only): **Buat jadwal berulang**, **Kelompok kelas**, and per-session **Edit / Jadwal ulang** and **Batalkan sesi**.

**4.3 Recurring session generator dialog** (`Buat jadwal berulang`, Founder and Admin)

| Field | Required | Rule |
| --- | --- | --- |
| Class group (`class_group_id`) | yes | Active class group; defaults session mentor |
| Month (`month`) | yes | `YYYY-MM` |
| Weekdays (`weekdays`) | yes | At least one weekday (`0` Sun .. `6` Sat) |
| Start / End time (`start_time`, `end_time`) | yes | `HH:MM` (WIB), `start_time < end_time` |
| Mentor (`mentor_id`) | yes | Defaults to class group's mentor; must be enabled `mentor` |
| Mode (`mode`) | yes | `online` or `offline` |
| Room / link (`room`) | no | Text (room name or meeting link) |
| Holiday exclusions (`exclusions`) | no | Comma-separated `YYYY-MM-DD` dates to skip |

- Preview/dry-run or direct atomic insert creates one `class_sessions` row (`state = 'scheduled'`) per matching date in `month` not in `exclusions`.
- Repeat-safe: re-running the exact same pattern skips dates that already have an identical scheduled session for that `class_group_id`, `session_date`, `start_time`, and `end_time`, while still refusing partial overlaps.

**4.4 Per-session reschedule / cancel dialog** (Founder and Admin)

- Fields: `session_date`, `start_time`, `end_time` (`start_time < end_time`), `mentor_id`, `mode`, `room`.
- Rescheduling runs the conflict checks against all other `scheduled` sessions.
- **Batalkan sesi** sets `state = 'cancelled'` (keeps the row and any linked journal intact).

### Rules

- **Database conflict rule:** `btree_gist` exclusion constraint on `class_sessions` (`class_group_id`, `session_date`, `tsrange`) where `state = 'scheduled'`. A class group cannot overlap itself.
- **App conflict rule:** Two `scheduled` sessions with the same normalized class name (`NFKC`, trimmed, single-spaced, lower-cased) and overlapping time (`a.start < b.end && a.end > b.start`) on the same `session_date` are refused, even across different `class_group_id`s.
- **Allowed non-conflicts:** Touching times (`a.end == b.start`) are allowed; different normalized class names may run concurrently even with the same mentor or room; `cancelled` sessions do not block new sessions.
- **Permissions:** Founder and Admin manage class groups and sessions. Mentor can read only `class_groups` where `mentor_id = auth.uid()` and `class_sessions` where `mentor_id = auth.uid()` (or group's `mentor_id = auth.uid()`), and cannot create, edit, or cancel.
- **Audit:** Write an `audit_log` row for `class_group.create`, `class_group.update`, `session.generate`, `session.reschedule`, and `session.cancel` in the same transaction.

### Done when

- **SCH-1** Founder and Admin can create, edit, and activate/deactivate class groups with program, enabled mentor, and validated `chat.whatsapp.com` URL.
- **SCH-2** Recurring generator creates real dated `class_sessions` for the chosen month and weekdays, skipping holiday dates, and is repeat-safe on identical re-runs.
- **SCH-3** Database exclusion constraint refuses overlapping `scheduled` sessions for the same `class_group_id` on the same date.
- **SCH-4** App conflict check refuses overlapping `scheduled` sessions with the same normalized class name on the same date, allows different class names at the same time, allows touching endpoints (`end == start`), and ignores `cancelled` sessions.
- **SCH-5** Founder and Admin can view sessions by week and month (calendar and list) and filter by class group and mentor.
- **SCH-6** Per-session reschedule updates date/time/mentor/room/mode while enforcing conflict checks (`start_time < end_time`).
- **SCH-7** Cancelling a session sets `state = 'cancelled'` and keeps the database row visible as `Dibatalkan`.
- **SCH-8** Every class group and session write records an `audit_log` row.
- **SCH-9** A Mentor reads only their own `class_sessions` and `class_groups` (via RLS and server queries) and is refused from creating, editing, or cancelling any group or session.
- **SCH-10** `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm db:test`, and `pnpm build` pass.

## 5. Teaching

### User stories

- As a Mentor, I can view my assigned classes, my own scheduled sessions, and a short student directory for my classes without seeing fees, bills, or parent phone numbers.
- As a Mentor, I can record session journals and per-student attendance (`Hadir`, `Izin`, `Sakit`, `Alfa`) as a draft first, and submit them once the session date has arrived and all fields and attendance cells are filled.
- As a Mentor, I can correct a submitted journal only by providing a written reason, preserving a full revision snapshot.
- As a Mentor, I can view a monthly attendance recap with automatic `Perlu perhatian` flags and prepare a copy-ready WhatsApp group broadcast message.
- As a Founder or Admin, I can monitor all mentors' submitted/draft journals, overdue unsubmitted sessions, and monthly attendance recaps across all classes.

### Screens

**5.1 Mentor home & class directory** (`/dashboard/my-classes`, Mentor; `/dashboard/teaching`, Founder and Admin monitor)

- **Ringkasan (Mentor home):** displays next upcoming scheduled session, assigned class cards with active student counts, monthly counts (submitted journals, overdue unsubmitted sessions up to today in `Asia/Jakarta`, flagged students), and a quick list of sessions needing journals.
- **Siswa kelas saya (Short student directory):** backed strictly by the `mentor_class_students` view. Filterable by class group, enrollment status (`Aktif`, `Menunggu`, `Lulus`, `Reject`, `Nonaktif`, `Semua status`), and search by student name or grade.
- **`mentor_class_students` allowed columns:** `enrollment_id`, `class_group_id`, `class_group_name`, `program_name`, `student_name`, `grade`, `status`, `registered_on`, `course_started_on`, `start_month`, `finished_on`.
- **Forbidden fields:** `phone`, `guardian_name`, `email`, `monthly_fee`, `bills`, `payments`, and `payment_windows` never appear in `mentor_class_students` or any Mentor query/response.

**5.2 Session journal & attendance** (`/dashboard/journals`, Mentor)

- One `session_journals` row per `class_sessions` row (`session_id` unique). Cancelled sessions (`state = 'cancelled'`) cannot have journals saved or submitted.
- **Journal fields:**

| Field | Required on draft | Required on submit | Rule |
| --- | --- | --- | --- |
| `material` (`Materi`) | no | yes | Text, max 3000 chars |
| `submaterial` (`Sub materi`) | no | yes | Text, max 3000 chars |
| `indicator` (`Indikator sukses`) | no | yes | Text, max 3000 chars |
| `teaching_hours` (`Jumlah JP`) | no | no | Free text, max 20 chars (prototype `jp`; see PM open point) |
| `obstacle` (`Kendala`) | no | no | Optional text, max 3000 chars |
| `solution` (`Penanganan`) | no | no | Optional text, max 3000 chars |
| `note` (`Catatan untuk wali`) | no | no | Optional text, max 3000 chars |

- **Attendance (`attendance_records`):**
  - Values: `present` (`H` / `Hadir`), `excused` (`I` / `Izin`), `sick` (`S` / `Sakit`), `absent` (`A` / `Alfa`), or `null` while `state = 'draft'`.
  - Unchecked (`null`) is **not** counted as `absent`.
  - UI includes a **Tandai semua Hadir** helper button.
- **Roster rules:**
  - Before submit, eligible roster = enrollments in `session.class_group_id` where `(status = 'active' OR (status IN ('graduated', 'rejected', 'stopped') AND finished_on IS NOT NULL AND finished_on >= session_date))` AND `(course_started_on IS NULL OR course_started_on <= session_date)` AND `(start_month IS NULL OR start_month <= month_of(session_date))`.
  - When a journal is **submitted**, its roster is frozen in `attendance_records` and does not change if enrollments are later edited or transferred.
- **Submit rules:**
  1. `session_date <= today` in `Asia/Jakarta` (future sessions can only be saved as `draft`).
  2. Frozen/eligible roster has at least 1 student.
  3. `material`, `submaterial`, and `indicator` are non-empty.
  4. Every roster student has a non-null attendance status.
  5. First submit sets `state = 'submitted'` and `submitted_at = now()`.
- **Post-submit revisions (`journal_revisions`):**
  - Editing a `submitted` journal keeps `state = 'submitted'` (cannot revert to `draft`), requires a non-empty written `reason` (max 500 chars), checks optimistic concurrency (`updated_at` / version match), and inserts a `journal_revisions` row (`journal_id`, `reason`, `snapshot` JSONB of prior journal + attendance before edit, `changed_by`, `changed_at`). `journal_revisions` is insert-only (trigger blocks `UPDATE` and `DELETE`).

**5.3 Monthly attendance recap & flag rule** (Mentor & Founder/Admin monitor)

- Calculated on demand for a selected `YYYY-MM` (and optional class group / mentor filter) from **submitted** journals only (`state = 'submitted'`). Drafts and `null` cells are excluded.
- Per `(class_group_id, enrollment_id)`: counts `H`, `I`, `S`, `A`, `total = H + I + S + A`, and `percentage = round(H / total * 100)`.
- **Flag rule (`Perlu perhatian`):** `A >= 2` OR (`total >= 3` AND `H / total < 0.75`). Flagged students sort first, then alphabetically by name.

**5.4 Broadcast tab** (Mentor)

- Lists `submitted` journals for the selected month/class.
- Generates an editable Indonesian plain-text WhatsApp group report (greeting, class name, date & time WIB, mentor name, `material`, `submaterial`, `indicator`, optional `obstacle`/`solution`/`note`, and per-student attendance list).
- Provides **Salin pesan** (clipboard copy) and **Salin & buka grup** opening `class_groups.whatsapp_group_url` (`https://chat.whatsapp.com/...`) in a new tab. Nothing is sent automatically; shows a notice if the class group has no WhatsApp link yet.

**5.5 Founder & Admin monitoring** (`/dashboard/teaching`, Founder and Admin)

- **Pemantauan:** KPI cards (submitted journals, draft journals, overdue unsubmitted sessions up to today, flagged students), filterable by month, mentor, and class group; journal table with **Lihat detail** (including `journal_revisions` history); overdue unsubmitted sessions table.
- **Rekap kehadiran:** Monthly attendance recap table across all classes with `Perlu perhatian` badges.
- **Mentor & grup:** Read-only overview of mentor accounts, assigned classes, active student counts, and WhatsApp group links (with links to `/dashboard/users` for Founder account setup and `/dashboard/schedule` for class group assignment).

### Rules

- **Strict Mentor data isolation:** RLS and server queries block Mentors from `students`, `enrollments`, `bills`, `payments`, `payment_windows`, `expenses`, and `audit_log`. Mentors read only `mentor_class_students`, `class_groups`, and `class_sessions` for their own classes, and read/write only their own `session_journals` and `attendance_records` (`mentor_id = auth.uid()`).
- **Founder & Admin monitoring:** Founder and Admin read all `session_journals`, `attendance_records`, `journal_revisions`, and `mentor_class_students` for monitoring, and do not write/submit mentor journals (`04-data-model.md`).
- **Audit:** Every journal mutation writes an `audit_log` row (`journal.draft_save`, `journal.submit`, `journal.revise` with `reason`) in the same database transaction.

### Done when

- **TCH-1** Mentor home (`/dashboard/my-classes`) shows only the signed-in Mentor's assigned classes, sessions, and `mentor_class_students` directory without any phone, guardian, fee, or bill fields.
- **TCH-2** `mentor_class_students` view returns only the allowed columns for the Mentor's own class groups (enforced by RLS/view) and Mentor queries on `students` / `enrollments` are refused.
- **TCH-3** Mentor can save a `draft` journal with partial fields and partial/null attendance, and drafts do not appear in the monthly recap.
- **TCH-4** Submitting a journal is refused if the session is `cancelled`, in the future (`Asia/Jakarta`), has an empty roster, is missing `material`/`submaterial`/`indicator`, or has any `null` attendance cell (unchecked is not absent).
- **TCH-5** First save freezes the eligible roster; submitted attendance roster stays unchanged even if enrollments change later.
- **TCH-6** Editing a `submitted` journal requires a non-empty `reason`, enforces concurrency check, and writes an insert-only `journal_revisions` snapshot row.
- **TCH-7** Monthly recap counts `submitted` journals only and flags students with `A >= 2` or (`total >= 3` and `H / total < 75%`).
- **TCH-8** Broadcast tab builds the copy-ready Indonesian group report and opens the validated `chat.whatsapp.com` group link without sending automatically.
- **TCH-9** Founder and Admin can monitor all classes, journals, revision history, overdue sessions, and monthly attendance recaps on `/dashboard/teaching` (read-only on journal writes).
- **TCH-10** Every journal draft, submit, and revision writes an `audit_log` row, and `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm db:test`, and `pnpm build` pass.

## 6. Finance and exports

### User stories

- As the Founder, I can record, edit, cancel, and restore expenses with written reasons and full change history, and add custom expense categories without case-insensitive duplicates.
- As the Founder, I can view monthly financial summaries (billed, unpaid, received, expenses, mentor honor, net cash, opening cash, closing cash) and an on-demand all-time cash summary.
- As the Founder, I can reopen a locked past month with a written reason and close it again when corrections are complete.
- As the Founder, I can generate, store, and download fixed-layout monthly PDF and Excel (`.xlsx`) reports from the private `reports` bucket.
- Admin and Mentor have zero access to expenses, cash reports, month reopenings, or exports.

### Screens

**6.1 Finance workspace** (`/dashboard/finance`, Founder only)

- **Period selector:** `YYYY-MM` month picker + **Lihat keseluruhan** toggle for on-demand all-time summary.
- **Summary cards (monthly):**
  - **Total tagihan (`billed`)**: `SUM(bills.amount)` where `bills.billing_month = M`.
  - **Sisa tagihan (`unpaid`)**: `SUM(GREATEST(0, bill_balances.balance))` where `bills.billing_month = M`.
  - **Pendapatan diterima (`received`)**: `SUM(payments.amount)` where `payments.voided_at IS NULL` and `payments.paid_on` is in month `M` (by payment date, not invoice month).
  - **Honor mentor (`mentor_honor`)**: `SUM(expenses.amount)` where `expenses.cancelled_at IS NULL`, `expenses.spent_on` is in month `M`, and category is `Honor mentor`.
  - **Total pengeluaran (`expenses_total`)**: `SUM(expenses.amount)` where `expenses.cancelled_at IS NULL` and `expenses.spent_on` is in month `M`.
  - **Hasil bersih kas (`net_cash`)**: `received - expenses_total`.
  - **Saldo awal (`opening_cash`) & Saldo akhir (`closing_cash`)**: `opening_cash` = `opening_balances.opening_cash` in cutover month (or previous month's `closing_cash`); `closing_cash = opening_cash + net_cash`.
- **Month lock banner & controls:** Shows whether month `M` is **Terbuka** or **Terkunci**. When locked, displays **Buka kembali bulan** (requires written `reason`); when reopened, displays **Tutup kembali bulan**.
- **Expenses table & filters:** Filter by status (`Semua`, `Aktif`, `Dibatalkan`) and category. Cancelled rows remain visible with `Dibatalkan` badge and `cancel_reason`, excluded from totals.
- **Expense forms & dialogs:**
  - **Catat / Edit pengeluaran:** `name` (required, max 200 chars), `category_id` (required), `amount` (whole rupiah `1..1.000.000.000`), `spent_on` (`YYYY-MM-DD`). Editing requires written `reason` and is blocked if cancelled or if old/new `spent_on` is in a locked month.
  - **Batalkan / Pulihkan pengeluaran:** requires written `reason`, blocked if `spent_on` is in a locked month.
  - **Riwayat pengeluaran:** displays insert-only `expense_history` (`edit`, `cancel`, `restore` with timestamps, `reason`, `before`/`after`).
  - **Tambah kategori:** `name` (max 80 chars). Refuses duplicates ignoring case (`lower(trim(name))`). Seeded defaults: `Honor mentor`, `Operasional`, `Lainnya`. Deleting a category is not allowed.

**6.2 Exports workspace** (`/dashboard/exports`, Founder only)

- Month selector (`YYYY-MM`) and frozen-summary status (`month_summaries`).
- **Bekukan / Siapkan ringkasan bulan** (for closed past months not yet in `month_summaries`): computes and inserts the immutable `month_summaries` row for month `M`.
- **Unduh PDF bulanan** (`laporan-keuangan-YYYY-MM.pdf`, generated server-side with `pdf-lib`) & **Unduh Excel bulanan** (`laporan-keuangan-YYYY-MM.xlsx`, generated server-side with `exceljs`).
- **Fixed PDF layout:** Crygle Academy header from `app_settings`, period label, summary KPIs (`billed`, `unpaid`, `received`, `mentor_honor`, `expenses_total`, `net_cash`, `opening_cash`, `closing_cash`), category breakdown, and active expenses list for month `M`.
- **Fixed Excel layout:** 4 sheets: `Ringkasan`, `Pembayaran` (non-void payments with `paid_on` in `M`), `Pengeluaran` (active expenses with `spent_on` in `M`), and `Tagihan` (bills for `billing_month = M`).
- Generated files are stored in the private Supabase Storage bucket `reports` (`monthly/YYYY-MM/laporan-keuangan-YYYY-MM.{pdf,xlsx}`) and served only to the Founder.

### Rules

- **Month lock (`is_month_locked`):** A month earlier than the current month (`Asia/Jakarta`) is locked unless there is an open `month_reopenings` row (`closed_again_at IS NULL`). When month `M` is locked, the database refuses:
  1. Recording a payment with `paid_on` in `M`.
  2. Voiding a payment with `paid_on` in `M`.
  3. Editing a bill amount (`change_bill_amount`) for `billing_month = M`.
  4. Creating an expense with `spent_on` in `M`.
  5. Editing an expense where old `spent_on` or new `spent_on` is in `M`.
  6. Cancelling or restoring an expense with `spent_on` in `M`.
- **Insert-only history:** `expense_history` blocks `UPDATE` and `DELETE` via trigger.
- **Frozen `month_summaries`:** Once created for a closed month, numeric summary columns never change. All-time summary is always computed on demand and never stored.
- **Role isolation:** Founder only for all Finance, Month Reopen, and Export tables, storage bucket `reports`, routes, and actions. Admin and Mentor are refused on the server and by RLS.
- **Audit:** Write `audit_log` rows in the same transaction for `expense.create`, `expense.update`, `expense.cancel`, `expense.restore`, `expense_category.create`, `month.reopen`, `month.close`, `month_summary.freeze`, `export.pdf`, and `export.xlsx`.

### Done when

- **FIN-1** Founder can view expenses, add custom categories (refusing case-insensitive duplicates, blocking deletes), and record new expenses with whole-rupiah validation.
- **FIN-2** Founder can edit active expenses with a written reason (`expense_history` `edit` snapshot) and cannot edit cancelled expenses.
- **FIN-3** Founder can cancel an active expense and restore a cancelled expense with a written reason (`expense_history` `cancel`/`restore`); cancelled expenses stay visible and are excluded from totals.
- **FIN-4** `expense_history` is insert-only (trigger blocks `UPDATE` and `DELETE`).
- **FIN-5** Monthly summary accurately computes `billed`, `unpaid`, `received` (by `paid_on`, excluding voided), `expenses_total`, `mentor_honor`, `net_cash`, `opening_cash`, and `closing_cash`.
- **FIN-6** All-time summary calculates live on demand across all recorded months without storing a row.
- **FIN-7** Month lock blocks expense create/edit/cancel/restore in closed months (in addition to payment/bill actions from Task 5B) until Founder reopens with a reason; closing again re-locks the month.
- **FIN-8** Only the Founder can access `/dashboard/finance`, expenses, `month_reopenings`, and `month_summaries`; Admin and Mentor are refused on the server and by RLS.
- **EXP-1** Founder can freeze a closed month into `month_summaries` (once per month, numeric values immutable after creation).
- **EXP-2** Server-side `pdf-lib` export generates fixed-layout `laporan-keuangan-YYYY-MM.pdf` matching `month_summaries` / monthly summary numbers.
- **EXP-3** Server-side `exceljs` export generates fixed-layout `laporan-keuangan-YYYY-MM.xlsx` with `Ringkasan`, `Pembayaran`, `Pengeluaran`, and `Tagihan` sheets.
- **EXP-4** Exports are stored in the private `reports` bucket (Founder-only access) and Admin/Mentor are refused on `/dashboard/exports` and export routes.
- **EXP-5** Every finance, month reopen/close, freeze, and export action writes an `audit_log` row, and `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm db:test`, and `pnpm build` pass.

## 7. Access, users and audit

### User stories

- As a Founder, Admin, or Mentor, I can log in with email and password and log out when done.
- As a user, I only see menu items and pages my role is allowed to use, and the server refuses any direct request to a forbidden page or action.
- As a disabled user, I cannot log in, and if I am disabled while logged in, I immediately lose access.
- As a Founder, I can view all users, create a new user with a role (`founder`, `admin`, or `mentor`), enable or disable a user, and edit a mentor profile (name, email).
- As a Founder or Admin, I can inspect the read-only audit log of changes; nobody can edit or delete audit rows.

### Screens

**7.1 Login page** (`/login`, Indonesian UI)

- Fields: Email (required), Password (required).
- Actions: **Masuk** (sign in).
- Errors in clear Indonesian: invalid email or password, missing fields, or disabled account.

**7.2 Dashboard app shell** (`(dashboard)`)

- Sidebar with Crygle Academy branding, current user name and role, navigation items filtered by role, and **Keluar** (log out).
- Items for modules not yet built are hidden or marked `Segera hadir`.
- Mentor sees a mentor-specific menu (own classes / teaching workspace, no admissions, students, payments, finance, exports, or users).

**7.3 User management** (`/dashboard/users`, Founder only)

- Table of all users (`profiles`): full name, email, role (`Founder`, `Admin`, `Mentor`), status (`Aktif` / `Nonaktif`), actions.
- **Tambah pengguna**: modal/form with full name, email, initial password (min 8 chars), and role (`founder`, `admin`, `mentor`). Creates the Auth user on the server using the service key and writes the profile + audit row.
- **Aktifkan / Nonaktifkan**: toggle `is_enabled` for a user (cannot disable oneself). Writes an audit row.
- **Ubah profil mentor / peran**: edit full name, email, or role (writes an audit row).

### Rules

- Every server action and protected page checks `is_enabled = true` and `can(role, action)` on the server, in addition to database RLS.
- `(public)` routes never import auth code or expose dashboard data.
- `SUPABASE_SERVICE_ROLE_KEY` is used only in server-only modules (`import "server-only"`) and never in client components or browser bundles.
- `audit_log` is insert-only: triggers block `UPDATE` and `DELETE` for every role, and `write_audit(...)` records `actor_id`, `at`, `action`, `entity_type`, `entity_id`, `reason`, and `details` in the same transaction as the change.

### Done when

- **AUTH-1** A user can log in and out. Wrong password shows a clear Indonesian message.
- **AUTH-2** Pages under the dashboard redirect to login when there is no session.
- **AUTH-3** A disabled user cannot log in, and an already logged-in disabled user loses access.
- **AUTH-4** Menus show only what the role may use. A tested direct request to a forbidden page or action is refused by the server for Admin and Mentor.
- **AUTH-5** Only the Founder can open user management and create, enable or disable users. Admin and Mentor are refused on the server.
- **AUTH-6** Creating a user, changing a role and disabling a user each write an audit row (who, when, what).
- **AUTH-7** The permission matrix tests cover every row of the matrix in `03-rules-and-roles.md`.
- **AUTH-8** The service key appears only in server-only files (a check, for example a grep test, proves it).
- **AUTH-9** `pnpm lint`, `typecheck`, `test`, `db:test` and `build` pass.

---

## Points for the PM

0. **Proof of payment.** The proof file is uploaded inside the payment form by staff (Founder or Admin). If parents should upload proof themselves through a public link, that is a new feature and a change request. Confirm.
0b. **Sending the PDF.** The default is that staff attach the PDF by hand after opening the wa.me link. A private download link in the message is possible but exposes the file to anyone with the link. Confirm.

1. **Status on the enrollment.** This SPEC puts the status on the enrollment, so a student can graduate from one program and stay active in another. Confirm.
2. **Imported students with fee 0.** The prototype also kept missing fees at 0 and marked them for review. This SPEC allows that for imported students only, and blocks it for manual activation. Confirm.
3. **Registration form fields.** Confirm which fields are required on the public page.
4. **Admin and bill edits.** Can Admin edit a single bill amount, or only the Founder? Default: Founder only.
5. **Invoice only when fully paid.** The prototype works this way. Confirm this is wanted.
