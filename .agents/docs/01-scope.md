# 01 Scope (version 1)

Anything not listed under "In scope" is a change request. Stop and ask the PM.

## In scope

| Module | What to build |
| --- | --- |
| Admissions | Public registration page, separate from the dashboard, for new students. Review inbox. Approval with class, monthly fee and start month. Excel import of existing and past students. A screen for Admin or Founder to enter fee and class group for imported active students. |
| Student data | Student and enrollment records. Status lifecycle: pending, active, rejected, graduated, stopped. Every change keeps a date and history. |
| Class payments | One bill per enrollment per month. Part payments as manual transfers, with a proof file (image or PDF) uploaded inside the payment form. Voids with a reason. Edit of a single bill amount with a written reason, with an option to change the monthly fee. Payment-date windows per class. PDF invoices. WhatsApp reminders prepared as text for staff to send. |
| Class schedule | Recurring sessions, holiday exclusions, conflict checks, per-session reschedule or cancel, schedule PDF. |
| Finance (cash) | Expenses with categories. The Founder can add categories. Edit or cancel with a reason. Monthly net cash: payments received minus expenses. |
| Teaching | Mentor's classes and students, session journal, attendance (present, excused, sick, absent) with draft and submit, monthly recap, Broadcast tab with a copy-ready group report. Founder and Admin can monitor. |
| Access and audit | Role-based login. Mentor profiles (email and enabled switch) managed by the Founder. Audit log of changes to payments, students and settings. |
| Exports | Monthly summary as a PDF and an Excel (.xlsx) file. Founder only. |

## Out of scope: do not build

- Double-entry accounting, chart of accounts, tax calculation and tax reports. Net cash is a cash surplus, not audited profit.
- Payroll and HR. Mentor honor is only an expense category.
- Inventory, procurement and asset management.
- Automatic WhatsApp or email sending. Staff send the prepared messages.
- An online payment gateway. Version 1 records manual transfers confirmed by staff.
- A native mobile app.
- Support after handoff.

## Future phases: stay compatible, do not build

| Phase | Item | How version 1 stays ready |
| --- | --- | --- |
| Next | Student portal: login, own schedule, payment status, invoices | Students are stored as people, separate from their class enrollments |
| Later | Online payment gateway with automatic confirmation | Payment records carry a status and a provider field |
| Later | Automated WhatsApp or email sending through a paid provider | Message text is generated for each reminder and report |
| Later | Hand-off of the monthly export to accounting software | The monthly export has a fixed layout |

## Change control

A change request is estimated for effort and timeline, and agreed in writing by the PM before work starts.
Future-phase items are quoted separately from version 1.
