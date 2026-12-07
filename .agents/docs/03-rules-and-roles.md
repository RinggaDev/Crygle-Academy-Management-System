# 03 Rules and roles

## Roles

| Role | Can do |
| --- | --- |
| Founder | Everything. |
| Admin | Admissions, student data, schedule, recording payments, entering fee and class group. |
| Mentor | Own classes only: short student list, session journal, attendance, monthly recap, group report. |
| Student | Not in version 1. |

## Permission matrix

| Action | Founder | Admin | Mentor |
| --- | --- | --- | --- |
| Review and approve registrations | yes | yes | no |
| Create and edit students and enrollments | yes | yes | no |
| Import students from Excel | yes | yes | no |
| Record a payment | yes | yes | no |
| Void a payment | yes | no | no |
| Edit a single bill amount | yes | yes | no |
| Manage schedule | yes | yes | no |
| Expenses and cash reports | yes | no | no |
| Exports (PDF, .xlsx) | yes | no | no |
| Users, mentor profiles, settings | yes | no | no |
| Reopen a closed month | yes | no | no |
| See fees, bills, parent phones | yes | yes | no |
| Own classes: journal, attendance, recap, group report | monitor | monitor | yes |

Both Founder and Admin can edit a single bill amount with a required written reason (confirmed by the PM). Voiding a payment remains Founder only.

## Student status

`pending` -> `active` -> `graduated` or `stopped`. `pending` -> `rejected`.
Every change stores a date and keeps history. "Terminated" in the old Excel file maps to `stopped`.

## Billing rules

- One bill per enrollment per month.
- A bill records the exact time it became fully paid.
- Part payments are allowed. A bill cannot be overpaid.
- A payment is never deleted. A mistake is fixed with a void and a written reason.
- Editing a single bill amount needs a written reason, with an option to change the monthly fee.
- Payment-date windows are set per class.
- WhatsApp reminders are prepared as text. Staff send them. Nothing is sent automatically.

## Month rules

- A month is locked after it ends. Mistakes are fixed in the current month.
- Only the Founder can reopen a closed month, with a written reason.
- Net cash for a month = payments received minus expenses. It is a cash surplus, not audited profit.

## Attendance rules

- Values: present, excused, sick, absent.
- Old cells nobody checked do not count as absent.
- A student is flagged for the mentor if they have 2 or more absences, or attendance under 75% with at least 3 recorded meetings.
- Mentors save a draft first, then submit.

## Registration rules

- The public registration page is limited to 10 submissions per hour per IP address.
- Duplicate submissions are skipped.

## Audit

Every change to payments, students and settings writes a row: who, when, what changed, and the reason where one is required.
