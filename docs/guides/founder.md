# Panduan Singkat — Founder (Crygle Academy)

**Masuk:** `/login` -> Menu penuh tampil di sidebar. Waktu bisnis menggunakan **WIB (`Asia/Jakarta`)**.

## Tugas utama Founder

1. **Ringkasan (`/dashboard`)**
   - Pantau tagihan bulan berjalan, pembayaran diterima, pengeluaran, kas bersih, dan daftar siswa yang perlu ditindaklanjuti (`Catat bayar` / `Ubah nominal`).
2. **Pendaftaran & Data Siswa (`/dashboard/admissions`, `/dashboard/students`)**
   - Tinjau pendaftar baru dari `/daftar`, setujui (pilih kelompok kelas, tarif bulanan, bulan mulai) atau tolak dengan alasan.
   - Impor data Excel siswa via `/dashboard/students/import` (selalu **Pratinjau / Dry run** dulu sebelum **Konfirmasi impor**), lalu lengkapi kelompok kelas & tarif untuk siswa berstatus **Perlu ditinjau**.
3. **Pembayaran & Tagihan (`/dashboard/payments`)**
   - Catat pembayaran (penuh/cicilan) dengan unggah bukti transfer (`JPG/PNG/PDF`, maks. 5 MB), unduh faktur PDF, atau salin pengingat WhatsApp.
   - **Khusus Founder:** isi **Saldo awal kas** & **Tagihan saldo awal** saat cutover, ubah nominal tagihan dengan alasan tertulis, dan batalkan (**Void**) pembayaran jika ada salah input.
4. **Jadwal & Kehadiran (`/dashboard/schedule`, `/dashboard/teaching`)**
   - Kelola kelompok kelas, buat jadwal rutin, jadwalkan ulang/batalkan sesi, unduh PDF jadwal, serta pantau jurnal & absensi mentor.
5. **Keuangan, Tutup Bulan & Ekspor (`/dashboard/finance`, `/dashboard/exports`)**
   - Catat pengeluaran & tambah kategori pengeluaran (termasuk *Honor mentor*).
   - **Khusus Founder — Tutup bulan:** di `/dashboard/exports`, bekukan ringkasan bulan (**Bekukan ringkasan bulan**) agar bulan tersebut terkunci, lalu unduh laporan **PDF**, **Excel (.xlsx)**, dan rekap kehadiran.
6. **Pengguna, Pengaturan & Audit (`/dashboard/users`, `/dashboard/settings`, `/dashboard/audit`)**
   - Tambah atau nonaktifkan akun Admin dan Mentor di **Pengguna & peran**.
   - Atur status aktif program & info lembaga (alamat, rekening, kontak faktur) di **Pengaturan**.
   - Periksa seluruh riwayat perubahan data di **Audit log**.
