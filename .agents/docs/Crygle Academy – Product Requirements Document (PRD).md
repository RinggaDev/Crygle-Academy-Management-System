# Crygle Academy – Product Requirements Document (PRD)

Dec 3, 2026 · @Dhabith Z Tringgana · Version 1.0

This PRD says what we build, for whom, why, and how we know it is done. It joins the decisions made so far (Scope Boundary v1.1, the agent documents, the data model and the UI prototype) into one document for the PM, the client and the developer. Where a detail lives in another file, this PRD points to it.

## 1. Overview

### 1.1 Purpose

Crygle Academy is a lightweight web system that runs a small digital course academy. It covers admissions, student data, monthly bills and payments, class schedule, teaching records (attendance and journals) and a simple cash report. It is not an ERP and not accounting software.

### 1.2 Background and problem

Today the academy works with spreadsheets, including an Excel student list and Google Sheets reports. This causes common problems:

- Student data, status and history are spread over files, and past students are mixed with current ones.
- Registrations, class fees and payments are tracked by hand, so mistakes and double work are likely.
- Mentors report attendance and sessions in different ways.
- The Founder has no single, reliable monthly view of money in and out.

A UI prototype was made and approved for the flows. The real system replaces the spreadsheets, with a real database, roles and an audit trail.

### 1.3 Goals

1. New students register on a public page and staff accept them in a dashboard.
2. One reliable record of every student, current and past, with status history.
3. Monthly class bills and payments are recorded without mistakes, and invoices can be sent to parents through WhatsApp.
4. Mentors record sessions and attendance in a standard way.
5. The Founder sees monthly cash and gets a PDF and an Excel report.
6. The system is simple to hand over: the client owns all accounts and receives the source code and a short guide.

### 1.4 Non-goals

Accounting (double entry, tax), payroll and HR, inventory, automatic sending of WhatsApp or email, an online payment gateway, a native mobile app, a student portal and support after handoff. See section 14.

### 1.5 Success measures (proposed, confirm with the client)

| Measure | Target |
| --- | --- |
| Registrations handled in the system | 100% after cutover. None kept in outside sheets |
| Money accuracy | For one rehearsal month, billed, received, expenses and net cash match the old spreadsheet |
| Payment safety | No bill is ever overpaid. No payment is ever deleted |
| Mentor adoption | A Mentor submits a session journal without help from the Founder |
| Handoff | The client deploys and restores a backup by following the README |

## 2. Users and roles

| Role | Who | Main needs |
| --- | --- | --- |
| Parent or student (public) | A person who wants to join. No login | Send a registration quickly and see that it was received |
| Founder | The academy owner | Full control. Sees money, approves exceptions, voids payments, manages users, closes months, exports reports |
| Admin | Daily staff | Handle registrations, student data, schedule and payments |
| Mentor | Teacher | See own classes and students, write journals, mark attendance, send a group report |
| Student | A later phase | Own schedule, payment status and invoices. Not in version 1 |

The detailed permission table is in section 6.2.

## 3. Scope and priorities

### 3.1 In scope for version 1

Registration page and acceptance, student data, class payments and invoices, class schedule, teaching, finance (cash) and exports, access and audit. The full table is in the Scope Boundary and `01-scope.md`.

### 3.2 Priority order (set by the PM)

| Rank | Area | Note |
| --- | --- | --- |
| 1 | Registration form on its own URL, and the acceptance pages in the dashboard | New students |
| 2 | Student data pages (past and current) | Includes the one-time Excel import |
| 3 | Payments and invoices | An accept-payment function (no proof upload for now). Invoices go to parents with a wa.me link and a PDF |
| 4 | Class schedule | Basics first, polish later |
| 5 | Teaching | Journals, attendance, recap, group report |
| 6 | Finance and exports | Expenses, monthly cash, month close, PDF and Excel |

Login, roles and the audit log are the foundation and are built first.

## 4. Main user journeys

**Journey A: A new student joins**

1. A parent opens the public registration URL and sends the form.
2. The registration appears in the dashboard inbox as pending.
3. An Admin approves it with a class group, a monthly fee and a start month, or rejects it.
4. The student becomes active and the first bill for the start month is created.

**Journey B: The monthly money cycle**

1. At the start of each month, staff generate the bills for all active enrollments.
2. A parent pays by transfer. Staff check it outside the system and press "accept payment" with amount, date and method.
3. When a bill is fully paid, staff create the invoice PDF and open a wa.me link that holds a ready message for the parent. Staff attach the PDF and press send in WhatsApp.
4. At month end the month is locked. The Founder reviews the net cash and exports the PDF and Excel report.

**Journey C: Teaching a session**

1. The Mentor opens a session from their own classes.
2. The Mentor fills the journal and marks attendance, first as a draft, then submits.
3. The Mentor copies the group report and sends it to the class WhatsApp group.
4. Founder and Admin can monitor all classes. Students with repeated absences are flagged.

**Journey D: Cutover from spreadsheets**

1. Before launch, the real students are entered or imported. Fee and class group are filled for active students.
2. On the first day of the chosen month the opening cash and the opening bills are set.
3. The old spreadsheet runs next to the system for a trial period, then it is switched off.

## 5. Functional requirements

Requirement IDs are `FR-<module>-<number>`. Each module also has numbered checks in `SPEC.md` (ADM, STU, and later PAY, SCH, TCH, FIN, EXP, AUTH). A requirement is done when its checks pass. Modules marked "to be detailed" get their full checks right before they are built.

### 5.1 Registration and acceptance (rank 1)

| ID | Requirement |
| --- | --- |
| FR-ADM-1 | A public registration page with its own URL, separate from the dashboard. No login. Fields: student name, guardian name, WhatsApp number, program, grade, mode (online or offline), email, reason, and consent |
| FR-ADM-2 | The server checks required fields and consent. A WhatsApp number is cleaned to 9 to 15 digits |
| FR-ADM-3 | The same registration (same normalized name, phone and program) is saved once |
| FR-ADM-4 | At most 10 submissions per hour per IP address. Only a hash of the IP is stored |
| FR-ADM-5 | The original answers of a registration never change |
| FR-ADM-6 | The dashboard inbox (Founder, Admin) lists all registrations, newest first, with the live status, a status filter and a detail view |
| FR-ADM-7 | Approve with class group, monthly fee (whole rupiah above 0) and start month. The enrollment becomes active and the first bill is created. Approving twice changes nothing |
| FR-ADM-8 | Reject keeps the registration in the inbox with status rejected |
| FR-ADM-9 | Every approve and reject is written to the audit log |
| FR-ADM-10 | A Mentor can never open the inbox. The server refuses it |

Checks: ADM-1 to ADM-8 and ADM-11. The Excel import (ADM-9, ADM-10) belongs to student data.

### 5.2 Student data (rank 2)

| ID | Requirement |
| --- | --- |
| FR-STU-1 | A student list for Founder and Admin with search (name, WhatsApp), filters (status, class group, program, needs review) and server-side pagination |
| FR-STU-2 | Add and edit a student. Required: name, guardian, valid WhatsApp. Class group and fee rules apply for active and graduated students |
| FR-STU-3 | A student is a person. An enrollment is that person in one class group, with fee, start month and status. One student can have several enrollments |
| FR-STU-4 | Statuses: pending, active, rejected, graduated, stopped (labels: Menunggu, Aktif, Reject, Lulus, Nonaktif). Every change keeps a date and a history row that cannot be edited |
| FR-STU-5 | The same student in the same class group cannot be added twice. The same name in another class group is a separate enrollment |
| FR-STU-6 | Dates must be in order: registered, course start, finish. Graduated needs a class group and a finish date |
| FR-STU-7 | A duration text is shown in the list, by the rules in `SPEC.md` section 2 |
| FR-STU-8 | A "needs review" list shows active enrollments that have no fee or no class group. When both are filled, the student leaves the list and the bill for the start month is created |
| FR-STU-9 | One-time Excel import in the dashboard: upload, preview with skipped rows and reasons, confirm. Safe to repeat. Terminated becomes stopped. "UI/UX Design Advance" becomes UI/UX Design. Empty rows are skipped. Payment history is not imported |
| FR-STU-10 | A Mentor never sees the student list. A Mentor sees only a short list for their own class (see 5.5) |

Checks: STU-1 to STU-10, ADM-9, ADM-10.

### 5.3 Class payments and invoices (rank 3, to be detailed)

| ID | Requirement |
| --- | --- |
| FR-PAY-1 | One bill per enrollment per month. A repeat-safe action generates all missing bills for eligible enrollments (active, with a fee, start month reached) |
| FR-PAY-2 | Staff (Founder, Admin) accept a payment: amount, date, method and note. Part payments are allowed. A bill cannot be overpaid. The same request sent twice is saved once |
| FR-PAY-3 | There is no proof file upload for now. The proof column stays in the database for a later phase |
| FR-PAY-4 | A payment is never deleted. Only the Founder can void it, with a written reason. A void reopens the balance |
| FR-PAY-5 | The Founder can edit a single bill amount with a written reason, with an option to change the monthly fee. The new amount cannot be lower than what is already paid |
| FR-PAY-6 | A bill records the exact time it became fully paid |
| FR-PAY-7 | Payment-date windows can be set per class group and month |
| FR-PAY-8 | A PDF invoice is available when a bill is fully paid |
| FR-PAY-9 | A wa.me button opens WhatsApp with a ready message (invoice or reminder) for the parent's number. The system never sends a message itself. A wa.me link cannot attach a file, so staff attach the PDF by hand |
| FR-PAY-10 | Opening bills carry the unpaid amount owed at cutover, one per enrollment, flagged as opening |
| FR-PAY-11 | A Mentor can never see fees, bills or parent phone numbers |
| FR-PAY-12 | Every money action writes an audit row |

### 5.4 Class schedule (rank 4, to be detailed)

| ID | Requirement |
| --- | --- |
| FR-SCH-1 | Class groups with name, program, mentor, optional WhatsApp group link and an active flag |
| FR-SCH-2 | A repeat-safe recurring generator: month, weekdays, times, holiday dates to skip, room, mode |
| FR-SCH-3 | Conflict check: sessions with the same class name that overlap on the same date are refused. Different class names may run at the same time. Touching times are allowed |
| FR-SCH-4 | Per-session reschedule or cancel. A cancelled session keeps its row |
| FR-SCH-5 | Founder and Admin manage the schedule. A Mentor reads only own sessions |
| FR-SCH-6 | Polish, later: schedule PDF and nicer views |

### 5.5 Teaching (rank 5, to be detailed)

| ID | Requirement |
| --- | --- |
| FR-TCH-1 | A Mentor sees only their own classes and a short student list (name, grade, class, status and dates). No fee, bill or parent phone |
| FR-TCH-2 | A session journal with material, sub-material, indicator, obstacle, solution, note and teaching hours. Material, sub-material and indicator are required to submit |
| FR-TCH-3 | Attendance values: present, excused, sick, absent. First a draft, then submit. An unchecked student is not counted as absent |
| FR-TCH-4 | The roster is fixed when the journal is first saved and does not change after submit. A session in the future cannot be submitted |
| FR-TCH-5 | After submit, an edit needs a written reason and keeps a revision snapshot |
| FR-TCH-6 | A monthly recap per student. A student is flagged for 2 or more absences, or attendance under 75% with at least 3 recorded meetings. Only submitted journals count |
| FR-TCH-7 | A Broadcast tab shows a copy-ready group report for the class WhatsApp group |
| FR-TCH-8 | Founder and Admin can monitor all classes |

### 5.6 Finance and exports (rank 6, to be detailed)

| ID | Requirement |
| --- | --- |
| FR-FIN-1 | The Founder records expenses with name, category, amount and date. The Founder can add categories. Defaults: Honor mentor, Operasional, Lainnya |
| FR-FIN-2 | Edit, cancel and restore an expense need a written reason and keep a history |
| FR-FIN-3 | Monthly net cash = payments received (by payment date, without voided ones) minus expenses (without cancelled ones). It is a cash surplus, not audited profit |
| FR-FIN-4 | A month is locked after it ends. The Founder can reopen it with a written reason |
| FR-FIN-5 | At month end a frozen summary is saved. It never changes afterwards |
| FR-EXP-1 | The Founder exports the monthly summary as a PDF and an Excel (.xlsx) file with a fixed layout |
| FR-EXP-2 | An all-time summary can be created on demand |
| FR-FIN-6 | Admin and Mentor can never read finance data or exports |

### 5.7 Access, users and audit (foundation)

| ID | Requirement |
| --- | --- |
| FR-AUTH-1 | Login with email and password. Roles: Founder, Admin, Mentor |
| FR-AUTH-2 | The Founder creates users, sets roles, edits mentor profiles (name, email) and enables or disables users. A disabled user has no access |
| FR-AUTH-3 | Menus show only what a role may use, and the server refuses everything else |
| FR-AUTH-4 | An audit log records who, when, what and the reason for every change to payments, students, settings, users and months. It is read-only |
| FR-AUTH-5 | Founder and Admin can read the audit log. Mentors cannot |

## 6. Business rules and permissions

### 6.1 Core business rules

- A bill is unique per enrollment and month. Bills are not deleted.
- A payment is never deleted. A mistake is fixed with a void and a written reason. A bill cannot be overpaid.
- Money is whole rupiah. A single amount is at most 1.000.000.000.
- A month is locked after it ends. A mistake is fixed with a new record in the current month. Only the Founder can reopen a month, with a written reason.
- Net cash is a cash surplus (payments received minus expenses), not audited profit.
- Attendance values: present, excused, sick, absent. Old cells nobody checked do not count as absent.
- A phone number is never used as an ID. Siblings often share a phone.
- Everything that changes payments, students, settings, users or months writes an audit row.
- The database is the source of truth. Google Sheets is only a reporting layer. An export is a report, not a backup.

### 6.2 Permission table

| Action | Founder | Admin | Mentor |
| --- | --- | --- | --- |
| Review and approve registrations | yes | yes | no |
| Create and edit students and enrollments | yes | yes | no |
| Import students from Excel | yes | yes | no |
| Record (accept) a payment | yes | yes | no |
| Void a payment | yes | no | no |
| Edit a single bill amount | yes | no (assumption) | no |
| Manage schedule | yes | yes | no |
| Expenses and cash reports | yes | no | no |
| Exports (PDF, Excel) | yes | no | no |
| Users, mentor profiles, settings | yes | no | no |
| Reopen a closed month | yes | no | no |
| See fees, bills and parent phones | yes | yes | no |
| Own classes: journal, attendance, recap, group report | monitor | monitor | yes |
| Read the audit log | yes | yes | no |

Permissions are enforced on the server and in the database. Hiding a button is never enough.

### 6.3 Month lock (assumption in force)

A locked month blocks new, edited and voided payments and expenses dated in that month, and bill edits for that month, until the Founder reopens it. The frozen monthly summary never changes.

## 7. Data requirements and cutover

### 7.1 Main data

People and admissions (students, registrations, enrollments, status history), classes (class groups, sessions), money (bills, payments, bill amount changes, payment windows, expenses, categories, opening balances), teaching (journals, attendance, revisions), control (users, settings, month reopenings, monthly summaries, audit log). The full design is in `04-data-model.md`.

### 7.2 The client's Excel file

- 67 real students: 43 active, 22 graduated, 2 terminated.
- 94 empty rows are marked Active. They are skipped.
- The file has no fee, class group, mentor or payments. Admin or Founder enters fee and class group in the system.
- Phone numbers are messy and shared between siblings.
- "UI/UX Design Advance" is entered as UI/UX Design. Terminated becomes stopped.
- The real file is never committed to Git. Development uses fake data.

### 7.3 Cutover

- Cutover is per month: the system starts on the first day of a chosen month.
- Opening cash balance: Rp 3.400.000.
- Unpaid student bills at cutover: Rp 15.450.000. They are created as opening bills. For the mock and the prototype they use fake student data. For the real cutover, a list of students and amounts that adds up to the total is needed.
- Payment history is not imported.
- Real student data is entered after development and before deployment.
- The old spreadsheet runs next to the system for a trial period, then it is switched off.

## 8. Non-functional requirements

Values marked (proposed) are starting points to confirm with the client.

| Area | Requirement |
| --- | --- |
| Security | Role-based access on the server and in the database (row-level security). The service key is only used on the server. No secrets in Git. Inputs are validated on the server |
| Privacy | The system holds personal data of students and guardians. Mentors never see fees, bills or parent phones. The public page can read nothing from the dashboard. Raw IP addresses are not stored. The client should confirm which personal data protection rules apply and how long data is kept |
| Audit | Every important change is logged with who, when, what and the reason. The log cannot be edited |
| Data integrity | The database enforces unique bills, no overpayment, and insert-only history |
| Performance (proposed) | Lists load in about 3 seconds on a normal mobile connection. A PDF is ready in about 10 seconds. All lists are paginated |
| Scale (proposed) | Built for one academy with tens of users and thousands of records, and with a structure that grows without a rewrite |
| Availability and backup | Automatic database backups from the hosting plan, plus a periodic copy to storage the client owns. A restore is tested at least once before launch |
| Devices | Works in a modern browser on desktop and phone. The registration page, inbox and payment screens must work well on a phone |
| Language | The user interface is in Indonesian. Code and documents are in English |
| Accessibility (proposed) | Labels on fields, keyboard use and readable contrast |
| Maintainability | One app, one database, one storage. Business rules are pure functions with tests. Documents are the source of truth |

## 9. Technical approach

- **Stack:** Next.js (App Router) with TypeScript, with the backend inside Next.js. Supabase for Postgres, Auth and Storage, in the Singapore region. The Excel import and export use one Node library.
- **Principles:** mid-lightweight (one app, one database, one storage), scalable by structure, a fully implementable UI (every element has data, an action and a permission), permissions on the server, money in whole rupiah, audit everything that matters, ready for later but not built for later.
- **Standalone registration page:** its own route group and layout with no dashboard code. It can move to its own domain later. It can only insert registrations.
- **Ownership:** the client owns the hosting, database, domain and storage accounts and pays for them. The system is built in those accounts. The hosting provider is not chosen yet.
- **Handoff:** source code plus a short guide: how to deploy, restore a backup, and change keys and passwords.

Details: `02-architecture.md`.

## 10. Release plan

| Task | Result | Milestone |
| --- | --- | --- |
| 0 | Empty but working project (app, tests, local database) |  |
| 1 | Core database tables with security rules and tests |  |
| 2 | Login, roles, user management, audit log |  |
| 3 | Registration page and acceptance pages |  |
| 4 | Student data and Excel import | First demo for the client |
| 5 | Payments, invoices (PDF, wa.me), opening bills | Second demo for the client |
| 6 | Class schedule, basics |  |
| 7 | Teaching: journals, attendance, group report |  |
| 8 | Finance, month lock, PDF and Excel exports | Version 1 feature complete |
| 9 | Polish: schedule PDF and views, all screen states |  |
| 10 | Audit and security review |  |
| 11 | Cutover preparation and rehearsal |  |
| 12 | Deployment, trial period, handoff | Go live |

Payments, schedule, teaching and finance get their detailed checks right before they are built. Each task is reviewed by the PM before the next one starts.

## 11. Decisions and assumptions

### 11.1 Decisions made

- Roles: Founder, Admin, Mentor. Student comes later.
- Admin does daily operations. Only the Founder handles expenses and cash reports, voids, exports, users, settings and reopening a month.
- Month close: locked after the month ends. The Founder can reopen with a written reason.
- Programs: Illustration, UI/UX Design, Web Programming, 3D Design. One student can join several programs.
- Payments are manual transfers accepted by staff. Proof upload is deferred to a later phase.
- Registration page is separate from the dashboard, for new students.
- Existing and past students are imported once from Excel. Payment history is not imported.
- The status stopped is kept, separate from rejected.
- Edit of a single bill amount, the mentor Broadcast tab, mentor profiles and Founder-managed expense categories are in version 1.
- Fee and class group for active students are entered by Admin or Founder. The deadline is set later, but the feature is built.
- Cutover is per month. Opening cash is Rp 3.400.000. Unpaid bills of Rp 15.450.000 become opening bills.
- Real student data is entered manually after development and before deployment.
- Hosting accounts belong to the client. No support after handoff in version 1.

### 11.2 Assumptions in force until the PM decides

| Topic | Default |
| --- | --- |
| Admin edits a bill amount | Founder only |
| Where the status lives | On the enrollment, not the student |
| Imported active students with fee 0 | Allowed for import only, shown as needs review |
| Invoice PDF | Only when the bill is fully paid |
| Required fields on the public form | Student name, guardian, WhatsApp, program, consent |
| Month lock | As in section 6.3 |
| Opening bills | One per enrollment, cutover month, flagged |
| Same student across programs | Matched on normalized name and phone |
| Mentors | Login users created by the Founder |
| Teaching hours field | Free text |
| Sending the invoice | wa.me link with prepared text, PDF attached by hand |

## 12. Open questions

1. Hosting provider: to be chosen before deployment (Task 12).
2. Real list of students and amounts for the Rp 15.450.000 opening bills: the PM is asking the client.
3. Deadline for entering fee and class group for the active students.
4. How long student data is kept, and which personal data protection rules apply (the client confirms).
5. The success measures in section 1.5 (the client confirms).
6. What "teaching hours" means and whether it should be a number.
7. Whether a private download link for the invoice is wanted instead of attaching the PDF by hand.

## 13. Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Real student data is mixed with test data or committed to Git | Privacy problem | Fake data only, ignored folders, a Git check in every review |
| The client has no real fee and class data for active students | Bills cannot be created | A "needs review" list and a deadline agreed with the client |
| Month totals do not match the old spreadsheet | The client loses trust | A compare-month rehearsal before launch |
| The AI agent adds features or changes rules | Scope grows, bugs appear | Documents as source of truth, one task at a time, PM review with checks |
| Permission only in the screen, not on the server | Data leak | Server and database checks, a role-by-action test |
| No restore test | Data loss in a crisis | Restore test before launch |
| Support after handoff is excluded | Problems after launch | Agree in writing who fixes problems after launch |
| The wa.me link cannot attach files | Extra manual step for staff | Clear instructions and a ready message. Optional private link later |

## 14. Out of scope, future phases and change control

**Out of scope for version 1:** double-entry accounting and tax, payroll and HR, inventory and procurement, automatic WhatsApp or email sending, an online payment gateway, a native mobile app, and support after handoff.

**Future phases (quoted separately):**

| Phase | Item | How version 1 stays ready |
| --- | --- | --- |
| Next | Student portal: login, own schedule, payment status, invoices | Students are stored as people, separate from enrollments |
| Later | Payment proof upload | Empty proof column on payments |
| Later | Online payment gateway | Payments carry a status and a provider field |
| Later | Automatic WhatsApp or email sending | Message text is already generated |
| Later | Export to accounting software | The monthly export has a fixed layout |

**Change control:** anything not listed under in scope is a change request. It is estimated for effort and timeline and agreed in writing before work starts.

## 15. Glossary

| Term | Meaning |
| --- | --- |
| Enrollment | A student in one class group, with fee, start month and status |
| Class group | A named class with one mentor |
| Bill | The amount a student owes for one month |
| Opening bill | A bill for money still owed at cutover |
| Void | Cancelling a payment with a reason. The payment stays visible |
| Needs review | An active enrollment with no fee or no class group |
| Cutover | The day the system replaces the spreadsheets |
| wa.me link | A link that opens WhatsApp with a ready message. Staff press send |
| RLS | Row-level security: database rules about who can read or write each row |
| Frozen summary | The monthly report saved at month end that never changes |

## Appendix: related documents

| Document | Use |
| --- | --- |
| Scope Boundary v1.1 | The client-facing scope |
| `SPEC.md` | Detailed behavior and numbered checks |
| `03-rules-and-roles.md` | Roles and rules |
| `04-data-model.md` | Database design |
| `02-architecture.md` | Stack and principles |
| `decisions.md` | Dated decision log |
| `prompts.md` | The task prompts for the agent |
