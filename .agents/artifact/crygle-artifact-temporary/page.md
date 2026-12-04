# Crygle Academy – Scope Boundary

<!-- tab: Tab 1 -->

# Crygle Academy – Scope Boundary

2026-11-28 · @someone

## Purpose

This page fixes what version 1 of the Crygle Academy system includes, what it excludes, and what comes later. The system is a lightweight academy management system: admissions, student data, billing, schedules, attendance and cash reporting. It is not a full ERP and does not replace accounting software.

## In scope for version 1

Version 1 covers the owner and mentor flows shown in the approved prototype.

| Module | Included | Used by |
| --- | --- | --- |
| Admissions | Public registration page (separate from the dashboard, for new students), review inbox, approval with class, monthly fee and start month, import of existing and past students from an Excel file | Founder, Admin |
| Student data | Student and enrollment records, status lifecycle (pending, active, rejected, graduated) with dates and history | Founder, Admin |
| Class payments | Monthly bills per enrollment, part payments recorded as manual transfers with a proof file (image or PDF) uploaded inside the payment form, voids with a reason, payment-date windows per class, PDF invoices, WhatsApp reminders prepared for staff to send | Founder, Admin |
| Class schedule | Recurring sessions, holiday exclusions, conflict checks, per-session reschedule or cancel, schedule PDF | Founder, Admin |
| Finance (cash) | Expenses with categories, edit or cancel with a reason, monthly net cash (payments received minus expenses) | Founder |
| Teaching | Mentor's own classes and students, session journal, attendance (present, excused, sick, absent), draft and submit, monthly recap, copy-ready group report | Mentor; Founder and Admin monitor |
| Access and audit | Role-based login (Founder, Admin, Mentor), audit log of changes to payments, students and settings | All roles |
| Exports | Monthly summary report as a PDF and an Excel (.xlsx) file | Founder |

Version 1 has three roles: Founder (full access), Admin (daily operations) and Mentor (own classes only). The exact Admin permissions are an open decision. The Student role comes in a later phase.

## Out of scope

The following are not part of version 1 and are not implied by the word "system":

- Double-entry accounting, chart of accounts, tax calculation and tax reports. Net cash is a cash surplus, not audited profit.
- Payroll and HR. Mentor honor is recorded as an expense category.
- Inventory, procurement and asset management.
- Automatic WhatsApp or email sending. Version 1 prepares messages and staff send them.
- An online payment gateway. Version 1 records manual transfers confirmed by staff.
- A native mobile app.

## Future phases

These are planned as separate phases, quoted and scheduled separately from version 1.

| Phase | Item | Prepared in version 1 |
| --- | --- | --- |
| Next | Student portal: login, own schedule, payment status, invoices | Students are stored as people, separate from their class enrollments |
| Later | Online payment gateway with automatic confirmation | Payment records carry a status and provider field |
| Later | Automated WhatsApp or email sending through a paid provider | Message text is already generated for each reminder and report |
| Later | Hand-off of the monthly export to accounting software | Monthly export has a fixed layout |

## Data and reporting

The system's database is the source of truth for all data. Google Sheets is a reporting layer, not the database.

- At month end the system writes a frozen summary (registrations, payments, invoices, expenses, net cash) as a PDF report and an Excel (.xlsx) file.
- An all-time summary can be regenerated on demand.
- Edits made to an exported sheet do not flow back into the system.
- An export is a report, not a backup. Backups are automatic database backups from the hosting plan, plus a periodic copy to storage the client owns.
- The existing spreadsheets are imported once at cutover. After the cutover date, data is entered only in the system.

## Ownership and handoff

The client owns the accounts the system runs on (hosting, database, domain and file storage) and pays their plans directly. The system is built in the client's accounts from the start, so nothing has to be moved at handoff. At handoff the client receives the source code and a short guide: how to deploy, how to restore a backup, and how to change keys and passwords.

Support after handoff is not part of version 1. The client may contract the developer or another person later.

## Decisions made

- Roles: Founder, Admin and Mentor. Student comes later.
- Admin does daily operations: admissions, student data, schedule and recording payments. Only the Founder handles expenses and cash reports, voiding payments, exports, user management, settings and reopening a closed month.
- Month close: a month is locked after it ends. Mistakes are fixed in the current month. The Founder can reopen a month with a written reason.
- Programs: Illustration, UI/UX Design, Web Programming and 3D Design. One student can join several programs.
- Monthly reports: PDF and Excel (.xlsx).
- Payments: manual transfer. The proof file is uploaded inside the payment form.
- Registration: a public page separate from the dashboard, for new students.
- Existing and past students: imported once from the client's Excel student list, with their status. Payment history is not imported.
- Hosting: the client owns the accounts and pays for them.
- Support after handoff: not in version 1. The client may contract someone later.

## Open decisions

The client confirms these before build starts. Each one changes scope or design.

- [ ] "UI/UX Design Advance" appears in the student list: is it a separate program, or a level of UI/UX Design?
- [ ] Fee and class group: the student file has neither. Who enters them for the active students, and before which date?
- [ ] Opening cash balance on the cutover date. The client has not shared cash data yet. Only this one number is needed, not the history.

## Change control

Anything not listed under In scope is a change request. Each request is estimated separately for effort and timeline, and agreed in writing before work starts. Items under Future phases are quoted separately from version 1.

