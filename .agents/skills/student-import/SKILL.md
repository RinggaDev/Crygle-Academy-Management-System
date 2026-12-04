---
name: student-import
description: Use when building or running the one-time Excel import of existing and past students. Safe, repeatable, and never exposes real student data.
---

# Student import

Spec: `SPEC.md` section 1.4 and the mapping table in `04-data-model.md`. Checks: ADM-9 and ADM-10.

## About the file

- Keep the real file in `private-data/` (ignored by Git). Never commit it or paste rows into tests, logs or chat.
- Expected: 67 real students (43 active, 22 graduated, 2 terminated). 94 empty rows are marked Active. Skip rows with no student name.
- The file has no fee, class group, mentor or payments.
- Phones are messy and shared between siblings. Clean to digits. Never use a phone as an ID.
- Develop and test with a fake file that has the same shape.

## Steps

1. Read the .xlsx (Python and `openpyxl`, or a Node library if the PM prefers one language).
2. Normalize: trim, NFKC, lower case for matching. Phone: digits only, 9 to 15 digits. Invalid phones become a preview warning, not a silent skip.
3. Map:
   - Status: Active becomes `active`, Graduated becomes `graduated`, Terminated becomes `stopped`.
   - Program: "UI/UX Design Advance" becomes UI/UX Design. An unknown program is a preview error.
4. Find or create the student by normalized name + phone. Create the enrollment with `source = 'import'`, `monthly_fee = 0`, `class_group_id = null`, and `source_key = hash(name + phone + program)`.
5. Write one status history row per enrollment.
6. **Dry run by default.** Print counts and a preview: rows to import, rows skipped with a reason, warnings. Save nothing.
7. Run for real only with an explicit `--apply` flag. Do it in one transaction.
8. Repeat-safe: running the same file twice creates no duplicates (the `source_key` unique index).
9. Imported active students show under "needs review" until fee and class group are entered.

## Tests

- A fake file with: empty rows, a bad phone, siblings with the same phone, a repeated student in two programs, each status, "UI/UX Design Advance".
- Running twice gives the same database.
- A dry run changes nothing.

## Do not

- Import payment history.
- Log names or phone numbers. Log counts only.
- Use the service key outside this script and the registration route.
