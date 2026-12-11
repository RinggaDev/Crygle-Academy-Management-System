# Cutover Runbook — Crygle Academy

Run these steps on the **first day of the cutover month** (Asia/Jakarta, WIB) as the **Founder**.
Never commit real `.xlsx` files or real student data to Git. Rehearse all steps on staging with a fake file first ([staging-plan.md](./staging-plan.md)).

## Step 0 — Pre-flight check

1. Sign in at `/login` with the Founder account.
2. Confirm `APP_TIMEZONE=Asia/Jakarta` is set on the server.
3. Open `/dashboard/settings` (**Pengaturan**) to verify academy details (`app_settings`: course name, address, bank, phone, email, founder) and active **Programs** (`is_active` toggles are managed here, not only via SQL).
4. Confirm `/dashboard/payments` and `/dashboard/students` open cleanly with 0 errors.

**Check:** Sidebar shows all Founder menus (`Ringkasan`, `Pendaftaran`, `Data siswa`, `Pembayaran`, `Jadwal kelas`, `Keuangan`, `Mentor & kehadiran`, `Ekspor laporan`, `Audit log`, `Pengguna & peran`, `Pengaturan`).

---

## Step 1 — Set the opening cash balance (`Saldo awal kas`)

1. Open `/dashboard/payments` and click **Saldo awal kas**.
2. Enter:
   - **Bulan cutover (`effective_month`)**: the cutover month (`YYYY-MM`, e.g. `2026-12`).
   - **Nominal kas awal (`opening_cash`)**: exact cash on hand at cutover start (e.g. `3400000` for `Rp 3.400.000`).
3. Click **Simpan saldo awal**.

**Check:**
- On `/dashboard/finance` for the cutover month, **Saldo awal kas** = `Rp 3.400.000` (or your cutover cash figure).
- On `/dashboard/audit`, `opening_balance.set` appears.

---

## Step 2 — Import the student Excel file (Dry run first!)

1. Open `/dashboard/students/import`.
2. Select the real `.xlsx` file and click **Pratinjau (Dry run)**.
   - **Do not skip the preview.** Nothing is saved in the database during preview.
3. Inspect the preview summary and warnings:
   - **Valid rows**: expected real students (`67` total for the client file: `43` Active, `22` Graduated, `2` Terminated -> `Nonaktif` / `stopped`).
   - **Skipped rows**: empty rows marked `Active` (`94` rows in the client file) are listed as skipped with a reason.
   - **Warnings**: invalid/missing phone rows are flagged; `UI/UX Design Advance` maps to `UI/UX Design`.
4. Only after the counts match your Excel file, click **Konfirmasi impor**.
5. *(Repeat-safety check)* If unsure, re-uploading the exact same file in preview shows `0` new duplicates.

**Check:**
- `/dashboard/students` displays the expected total imported enrollments (`67`).
- `/dashboard/audit` records `student.import` with counts only (never names or phones).

---

## Step 3 — Fill fee and class group for every "Perlu ditinjau" student

1. Open `/dashboard/schedule` -> **Kelompok kelas** and create all active class groups (name, program, mentor, optional WhatsApp group link).
2. Open `/dashboard/students` and enable the **Perlu ditinjau** filter (`needs_review`).
   - Every imported `Aktif` student starts with `monthly_fee = 0` and `class_group_id = null`.
3. For each listed student, click **Lengkapi kelas & tarif** (or **Edit**), select their `Kelompok kelas` and `Biaya bulanan (Rp > 0)`, and save.
   - Saving automatically generates their start-month regular bill if eligible (`STU-7`).

**Check:**
- Filter **Perlu ditinjau** on `/dashboard/students` shows **0** students remaining.

---

## Step 4 — Enter the opening bills (`Tagihan saldo awal`)

1. Prepare the cutover list of students who still owe unpaid tuition from before cutover (e.g. `Rp 15.450.000` total across unpaid students).
2. On `/dashboard/payments`, click **Tagihan saldo awal** (`is_opening = true`) for each student:
   - Select the student's enrollment, cutover month (`YYYY-MM`), unpaid rupiah amount, and due date.
3. Sum all created opening bills on `/dashboard/payments` (filter **Jenis tagihan = Saldo awal**).

**Check:**
- Total nominal of **Saldo awal** bills equals your cutover unpaid total (e.g. `Rp 15.450.000`).
- Re-entering an opening bill for the same enrollment updates/guards against duplicate opening bills (`one is_opening = true` per enrollment).

---

## Step 5 — Generate the first month's regular bills

1. On `/dashboard/payments`, select the cutover month (`YYYY-MM`) and click **Buat tagihan bulanan**.
2. Confirm generation.
3. *(Optional verification)* Click **Buat tagihan bulanan** a second time for the same month.

**Check:**
- Created count = active enrollments with `monthly_fee > 0`, `class_group_id` set, and `start_month <= YYYY-MM` (e.g. `43` regular bills).
- Second run creates **0** new bills (repeat-safe).
- Regular bills coexist with `Saldo awal` bills without collision.

---

## Step 6 — Create user accounts (`Pengguna & peran`)

1. Open `/dashboard/users` (Founder only).
2. Create accounts for **Admin** and each **Mentor** using real emails and strong temporary passwords (min 8 chars).
3. Assign each Mentor to their class groups in `/dashboard/schedule` -> **Kelompok kelas**.
4. Test login in a private browser window:
   - **Admin**: sees `Pendaftaran`, `Data siswa`, `Pembayaran`, `Jadwal kelas`, `Mentor & kehadiran`, `Audit log`. Does **not** see `Keuangan`, `Ekspor laporan`, `Pengguna & peran`.
   - **Mentor**: sees `Kelas saya`, `Jurnal & absensi`. Sees **0** fees, bills, or parent phone numbers.

---

## Step 7 — Final Cutover Sign-off Checklist

| Check | Expected | Verified |
| --- | --- | --- |
| Opening cash (`Saldo awal kas`) | Matches cutover cash (`Rp 3.400.000`) | [ ] |
| Imported students (`Data siswa`) | Matches real file (`67`, `0` empty rows imported) | [ ] |
| Needs review count (`Perlu ditinjau`) | `0` | [ ] |
| Opening bills sum (`Saldo awal`) | Matches cutover unpaid total (`Rp 15.450.000`) | [ ] |
| Regular bills (`Reguler`) | `1` per eligible active enrollment (`43`), repeat-safe | [ ] |
| User accounts (`Pengguna & peran`) | Founder, Admin, Mentors active & verified | [ ] |
| Ringkasan dashboard (`/dashboard`) | 4 Founder stat cards & donut chart match opening cash (`Rp 3.400.000`) and generated/opening bills | [ ] |
| Audit log (`/dashboard/audit`) | Records `opening_balance.set`, `student.import`, `bill.*`, `user.create`, `settings.*` | [ ] |
