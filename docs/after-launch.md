# After-Launch Guide — Crygle Academy v1

## 1. Support scope note

Per Scope Boundary v1.1 (`01-scope.md`), **ongoing support, hosting administration, and new feature development after handoff are not part of Version 1.**

The client owns all production accounts (GitHub, Supabase, hosting, domain, backups) and operates the system using `README.md`, `docs/guides/`, and `docs/runbook-*.md`.

---

## 2. Bug vs Change Request

| Type | Definition | Examples | Handling |
| --- | --- | --- | --- |
| **Bug** | Behavior that breaks an agreed Version 1 requirement in `SPEC.md` or causes an error on valid input. | Wrong total on monthly PDF export; Mentor able to see a fee column; `/daftar` fails on valid phone input. | Report with reproduction steps below; handled under agreed warranty/fix terms if any. |
| **Change Request** | Any new feature, workflow change, or item outside `01-scope.md` (including "Out of scope" and "Future phases"). | Automatic WhatsApp/email sending, online payment gateway, student login portal, payroll/HR, double-entry accounting. | Quoted and scheduled separately after written agreement on effort and timeline. |

---

## 3. How to report a problem

Include all of the following when reporting an issue (never attach real student files or secrets in public channels):
1. **Role & account used:** Founder, Admin, or Mentor (do not share passwords).
2. **Page URL:** e.g., `/dashboard/payments`.
3. **Steps to reproduce:** exact clicks and inputs (use fake/redacted example values if reporting externally).
4. **Expected vs actual result:** what should have happened vs what appeared (include screenshot or error text).
5. **Time (WIB):** approximate date and time so `/dashboard/audit` or host logs can be checked.
