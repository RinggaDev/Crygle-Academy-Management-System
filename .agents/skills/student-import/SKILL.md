---
name: student-import
description: Use when building or running the one-time Excel import of existing and past students. Safe, repeatable, and never exposes real student data.
---

# Student import

Spec: `SPEC.md` section 1.4 and the mapping table in `04-data-model.md`. Checks: ADM-9 and ADM-10.

## Architecture

- The student Excel import runs as a dashboard feature (`/dashboard/students/import`, Founder and Admin only: upload, preview, confirm).
- Parsed on the server in Node.js with **`exceljs`**. **Python is not used.**
- Keep parsing and mapping as pure functions in `src/features/students/import/` with unit tests.

## About the file

- Keep the real file in `private-data/` (ignored by Git). Never commit any `.xlsx` or real student file, or paste rows into tests, logs or chat.
- Expected: 67 real students (43 active, 22 graduated, 2 terminated). 94 empty rows are marked Active. Skip rows with no student name.
- The file has no fee, class group, mentor or payments.
- Phones are messy and shared between siblings. Clean to digits. Never use a phone as an ID.
- Develop and test with an in-memory fake `.xlsx` file generated with `exceljs` that has the same shape.

## Steps

1. Read the uploaded `.xlsx` buffer on the server using `exceljs` (validate `.xlsx` format and max 5 MB size).
2. Normalize: trim, NFKC, lower case for matching. Phone: digits only, 9 to 15 digits. Invalid or empty phones are not inserted and become a visible preview warning with a clear reason, never a silent skip.
3. Map:
   - Status: Active becomes `active`, Graduated becomes `graduated`, Terminated becomes `stopped`.
   - Program: "UI/UX Design Advance" becomes `UI/UX Design`. An unknown program is a preview error (not inserted).
   - Missing guardian defaults to `"-"`; missing start month defaults to the current Jakarta month (`YYYY-MM-01`).
4. **Dry run is the preview.** Display counts, rows that will be imported, rows that will be skipped (with reasons), and warnings. Save nothing before confirm; cancelling saves nothing (`ADM-9`).
5. On explicit **Confirm**, execute in one Postgres transaction (`import_students_batch_with_audit`):
   - Find or create the student by normalized name + phone (never phone alone).
   - Create the enrollment with `source = 'import'`, `monthly_fee = 0`, `class_group_id = null`, and `source_key = hash(normalized name + phone + program)`.
   - Write one status history row per new enrollment (via `enrollments_log_status_history`) and one `student.import` audit row with counts only.
6. Repeat-safe: importing the same file twice creates no duplicate students or enrollments (`source_key` unique index, `ADM-10`).
7. Imported active students show under **needs review** until Admin or Founder fills both class group and monthly fee (`STU-7`).

## Tests

- A fake `.xlsx` workbook covering: empty rows (including empty rows marked Active), bad phones, siblings with the same phone, a repeated student in two programs, every status (`Active`, `Graduated`, `Terminated`), and `"UI/UX Design Advance"`.
- Preview (dry run) saves nothing.
- Running twice gives the same database with zero duplicates.

## Do not

- Use Python for the import.
- Import payment history.
- Log names or phone numbers (log or audit counts only).
- Save anything before the user confirms the preview.
