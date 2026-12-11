# Handoff Checklist — Crygle Academy v1

Use this checklist when handing over the finished system to the client.

## 1. Client-owned accounts & who pays what

| Service | Owner | Who pays | Purpose |
| --- | --- | --- | --- |
| **GitHub** | Client | Client (Free tier) | Source code repository |
| **Supabase** | Client | Client (Pro ~\$25/mo recommended for daily backups & no auto-pause) | Postgres database, Auth, Storage (`payment-proofs`, `reports`) |
| **Next.js Host** | Client | Client (per [docs/hosting-options.md](./hosting-options.md)) | Runs Next.js web app + `/daftar` |
| **Domain & DNS** | Client | Client (yearly domain fee) | Custom domain + HTTPS |
| **Cloud Drive** | Client | Client | Periodic `.sql` backup copies & exported monthly reports |

---

## 2. Deliverables the client receives

- [ ] Full Git repository source code (clean of secrets, `private-data/`, `reference/`, `.xlsx`, `.zip`)
- [ ] [README.md](../README.md) (local setup, deployment, migrations, backups, key rotation, user management, monthly close)
- [ ] Indonesian role guides: [founder.md](./guides/founder.md), [admin.md](./guides/admin.md), [mentor.md](./guides/mentor.md)
- [ ] Operations runbooks: [runbook-cutover.md](./runbook-cutover.md), [runbook-compare-month.md](./runbook-compare-month.md), [runbook-restore.md](./runbook-restore.md), [staging-plan.md](./staging-plan.md)
- [ ] Post-launch boundaries: [after-launch.md](./after-launch.md)
- [ ] `.agents/` specification & decision history (`SPEC.md`, `04-data-model.md`, `decisions.md`)

---

## 3. Trial-period plan (Parallel run with spreadsheet)

Run the new system alongside the legacy spreadsheet for **1 full calendar month** (the cutover month):
1. Complete [runbook-cutover.md](./runbook-cutover.md) on Day 1 of the cutover month.
2. Record all new registrations, payments, attendance, and expenses in Crygle Academy daily while keeping the spreadsheet updated during the trial month.
3. At month end, follow [runbook-compare-month.md](./runbook-compare-month.md) to reconcile `billed`, `received`, `expenses`, and `net_cash`.
4. Once reconciled, Founder freezes the month in `/dashboard/exports` and archives the PDF + `.xlsx` export.

---

## 4. Sign-off list per module (Version 1 Scope)

| Module | Verification item | Signed off by | Date |
| --- | --- | --- | --- |
| **1. Admissions** | Public `/daftar` submits, deduplicates, rate-limits; `/dashboard/admissions` approve/reject + `wa.me` overview works | | |
| **2. Student data & Import** | `/dashboard/students` CRUD + status history; Excel dry-run preview & confirm + `Perlu ditinjau` completion | | |
| **3. Class payments** | Monthly bill generation, partial payment + proof upload, void (Founder), amount edit with reason, PDF invoice, `wa.me` reminder, opening bills | | |
| **4. Class schedule** | Class groups, recurring sessions, conflict check, reschedule/cancel, schedule PDF | | |
| **5. Finance (cash)** | Opening cash balance, expenses & categories, edit/cancel with reason, monthly net cash | | |
| **6. Teaching** | Mentor own-class isolation, session journal draft/submit, attendance, Broadcast copy | | |
| **7. Access & audit** | Role-based login (Founder/Admin/Mentor), user enable/disable, `/dashboard/audit` log, `/dashboard/settings` | | |
| **8. Exports** | Founder-only monthly PDF, 4-sheet `.xlsx`, attendance CSV, and month freeze/lock | | |
