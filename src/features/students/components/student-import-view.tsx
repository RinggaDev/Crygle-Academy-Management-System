"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  Upload,
  X,
} from "lucide-react";
import {
  confirmStudentImportAction,
  previewStudentImportAction,
  type ImportConfirmActionResult,
  type ImportPreviewActionResult,
} from "../actions";
import type { StudentImportWorkspaceData } from "../queries";
import { ENROLLMENT_STATUS_LABELS } from "../constants";

const emptyPreviewState: ImportPreviewActionResult = {
  ok: false,
  error: null,
};

export function StudentImportView({
  workspace,
}: {
  workspace: StudentImportWorkspaceData;
}) {
  const [activePreview, setActivePreview] =
    useState<ImportPreviewActionResult | null>(null);
  const [cancelNotice, setCancelNotice] = useState<string | null>(null);
  const [confirmResult, setConfirmResult] =
    useState<ImportConfirmActionResult | null>(null);
  const [confirmPending, startConfirmTransition] = useTransition();

  const [, previewFormAction, previewPending] = useActionState(
    async (prev: ImportPreviewActionResult, fd: FormData) => {
      setCancelNotice(null);
      setConfirmResult(null);
      const res = await previewStudentImportAction(prev, fd);
      setActivePreview(res);
      return res;
    },
    emptyPreviewState
  );

  function handleCancelPreview() {
    setActivePreview(null);
    setConfirmResult(null);
    setCancelNotice(
      "Pratinjau dibatalkan. Tidak ada data yang disimpan ke database."
    );
  }

  function handleConfirmImport() {
    const rows = activePreview?.preview?.rowsToImport;
    if (!rows || rows.length === 0) return;

    startConfirmTransition(async () => {
      const res = await confirmStudentImportAction(rows);
      setConfirmResult(res);
      if (res.ok) {
        setActivePreview(null);
      }
    });
  }

  const preview = activePreview?.ok ? activePreview.preview : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/dashboard/students"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#235F9C] hover:text-[#1B4B7C]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Data siswa
          </Link>
          <span className="mt-3 block text-[10px] font-semibold tracking-[1.5px] text-[#9395a1]">
            MANAJEMEN KURSUS
          </span>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#20232c] sm:text-[27px]">
            Impor data siswa (Excel)
          </h1>
          <p className="mt-1 text-xs text-[#727886]">
            Unggah file .xlsx, tinjau pratinjau baris dan alasan baris yang
            dilewati, lalu konfirmasi. Tidak ada data yang disimpan sebelum
            konfirmasi.
          </p>
        </div>

        {workspace.needsReviewCount > 0 && (
          <Link
            href="/dashboard/students?needsReview=1"
            className="inline-flex items-center gap-2 rounded-lg border border-[#e6c9a3] bg-[#fffaf3] px-3.5 py-2.5 text-xs font-medium text-[#7d5018] hover:bg-[#fff4e4]"
          >
            {workspace.needsReviewCount} siswa perlu dilengkapi tarif &amp;
            kelas
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {/* Cancel Notice */}
      {cancelNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-[#dce8f5] bg-[#f4f8fc] px-4 py-3 text-xs text-[#304357]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#235F9C]" />
            <span>{cancelNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setCancelNotice(null)}
            aria-label="Tutup pesan"
          >
            <X className="h-4 w-4 text-[#727886]" />
          </button>
        </div>
      )}

      {/* Confirm Result */}
      {confirmResult && (
        <div
          role={confirmResult.ok ? "status" : "alert"}
          className={`rounded-xl border p-5 text-xs ${
            confirmResult.ok
              ? "border-[#cde9dc] bg-[#eaf8f1] text-[#218461]"
              : "border-[#edc8cc] bg-[#fff4f4] text-[#b44954]"
          }`}
        >
          <div className="flex items-start gap-2.5">
            {confirmResult.ok ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            )}
            <div className="flex-1 space-y-2">
              <b className="block text-sm font-semibold">
                {confirmResult.ok
                  ? "Impor data siswa selesai"
                  : "Gagal menyimpan impor"}
              </b>
              <p>
                {confirmResult.ok ? confirmResult.message : confirmResult.error}
              </p>
              {confirmResult.ok && confirmResult.counts && (
                <div className="flex flex-wrap gap-3 pt-1 text-[11px] font-medium">
                  <span>
                    Keikutsertaan baru: {confirmResult.counts.importedCount}
                  </span>
                  <span>·</span>
                  <span>
                    Siswa baru: {confirmResult.counts.createdStudentsCount}
                  </span>
                  <span>·</span>
                  <span>
                    Siswa terhubung ulang:{" "}
                    {confirmResult.counts.reusedStudentsCount}
                  </span>
                  <span>·</span>
                  <span>
                    Duplikat dilewati:{" "}
                    {confirmResult.counts.alreadyImportedCount}
                  </span>
                </div>
              )}
              {confirmResult.ok && (
                <div className="flex flex-wrap gap-2.5 pt-2">
                  <Link
                    href="/dashboard/students?needsReview=1"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#218461] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1a6b4e]"
                  >
                    Lengkapi tarif &amp; kelas siswa aktif
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    href="/dashboard/students"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#b5decb] bg-white px-3.5 py-2 text-xs font-medium text-[#218461] hover:bg-[#f4fbf7]"
                  >
                    Lihat semua Data siswa
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Upload Error */}
      {activePreview && !activePreview.ok && activePreview.error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-4 py-3 text-xs text-[#b44954]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{activePreview.error}</span>
        </div>
      )}

      {/* Upload Form (Dry Run Step) */}
      <section className="rounded-xl border border-[#e9ebf0] bg-white p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f0f5fa] text-[#235F9C]">
            <FileSpreadsheet className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[#20232c]">
              1. Pilih file Excel (.xlsx) untuk pratinjau
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#727886]">
              Kolom yang dibaca: <b>Nama Siswa</b>, <b>WhatsApp</b>,{" "}
              <b>Program</b>, dan <b>Status</b> (opsional: Nama Wali, Kelas
              Sekolah, Bulan Mulai, Tanggal Selesai).{" "}
              <code>&quot;UI/UX Design Advance&quot;</code> dipetakan ke{" "}
              <b>UI/UX Design</b>, dan status <code>Terminated</code> menjadi{" "}
              <b>Nonaktif</b>. Riwayat pembayaran tidak diimpor.
            </p>
          </div>
        </div>

        <form
          action={previewFormAction}
          className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <input
            type="file"
            name="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            required
            aria-label="Pilih file Excel siswa"
            className="block flex-1 rounded-lg border border-[#dfe2e9] bg-[#fbfcfd] px-3 py-2 text-xs text-[#20232c] file:mr-3 file:rounded-md file:border-0 file:bg-[#eaf1f8] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#235F9C]"
          />
          <button
            type="submit"
            disabled={previewPending || confirmPending}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#235F9C] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#1B4B7C] disabled:opacity-60"
          >
            <Upload className="h-4 w-4" />
            {previewPending ? "Membaca pratinjau…" : "Lihat pratinjau"}
          </button>
        </form>
      </section>

      {/* Preview Results (ADM-9 & ADM-10) */}
      {preview && (
        <div className="space-y-6">
          {/* Summary Cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-[#dceee5] bg-[#f0f8f5] p-5">
              <span className="text-[11px] text-[#357c65]">Siap diimpor</span>
              <strong className="mt-2 block text-2xl font-semibold text-[#218461]">
                {preview.counts.toImport}
              </strong>
              <small className="mt-1 block text-[11px] text-[#357c65]">
                {preview.counts.activeNeedsReview} Aktif (perlu ditinjau) ·{" "}
                {preview.counts.graduated} Lulus · {preview.counts.stopped}{" "}
                Nonaktif
              </small>
            </div>

            <div className="rounded-xl border border-[#e9ebf0] bg-white p-5">
              <span className="text-[11px] text-[#727886]">
                Baris kosong dilewati
              </span>
              <strong className="mt-2 block text-2xl font-semibold text-[#20232c]">
                {preview.counts.skippedEmpty}
              </strong>
              <small className="mt-1 block text-[11px] text-[#727886]">
                Termasuk baris kosong bertuliskan Active
              </small>
            </div>

            <div className="rounded-xl border border-[#f2dcc0] bg-[#fffaf3] p-5">
              <span className="text-[11px] text-[#7d5018]">
                Peringatan (tidak disimpan)
              </span>
              <strong className="mt-2 block text-2xl font-semibold text-[#b87b30]">
                {preview.counts.warnings}
              </strong>
              <small className="mt-1 block text-[11px] text-[#8c6430]">
                WhatsApp tidak valid atau duplikat di dalam file
              </small>
            </div>

            <div className="rounded-xl border border-[#e9ebf0] bg-white p-5">
              <span className="text-[11px] text-[#727886]">
                Error / sudah terdaftar
              </span>
              <strong className="mt-2 block text-2xl font-semibold text-[#20232c]">
                {preview.counts.errors + preview.counts.alreadyExisting}
              </strong>
              <small className="mt-1 block text-[11px] text-[#727886]">
                {preview.counts.errors} error · {preview.counts.alreadyExisting}{" "}
                sudah pernah diimpor
              </small>
            </div>
          </div>

          {/* Rows to Import Table */}
          <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0f1f4] px-6 py-4">
              <div>
                <h2 className="text-sm font-semibold text-[#20232c]">
                  Baris yang akan diimpor ({preview.rowsToImport.length})
                </h2>
                <p className="mt-0.5 text-[11px] text-[#727886]">
                  Siswa Aktif disimpan dengan tarif Rp 0 dan tanpa kelas, lalu
                  masuk ke daftar Perlu ditinjau.
                </p>
              </div>
              {activePreview?.fileName && (
                <span className="rounded-md bg-[#f4f6f9] px-2.5 py-1 text-[11px] font-medium text-[#505563]">
                  File: {activePreview.fileName}
                </span>
              )}
            </div>

            {preview.rowsToImport.length === 0 ? (
              <div className="px-6 py-10 text-center text-xs text-[#727886]">
                Tidak ada baris baru yang siap diimpor dari file ini.
              </div>
            ) : (
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#f0f1f4] bg-[#fbfcfd] text-[10px] font-semibold tracking-wider text-[#9196a1]">
                      <th className="px-6 py-3">BARIS</th>
                      <th className="px-6 py-3">NAMA SISWA</th>
                      <th className="px-6 py-3">WHATSAPP (DIGIT)</th>
                      <th className="px-6 py-3">PROGRAM</th>
                      <th className="px-6 py-3">STATUS HASIL</th>
                      <th className="px-6 py-3">KETERANGAN</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f2f6]">
                    {preview.rowsToImport.map((row) => (
                      <tr key={row.rowNumber} className="hover:bg-[#fcfdfe]">
                        <td className="px-6 py-3 text-[#727886]">
                          #{row.rowNumber}
                        </td>
                        <td className="px-6 py-3 font-semibold text-[#20232c]">
                          {row.fullName}
                        </td>
                        <td className="px-6 py-3 text-[#505563]">{row.phone}</td>
                        <td className="px-6 py-3">
                          <span className="font-medium text-[#20232c]">
                            {row.programName}
                          </span>
                          {row.mappedFromProgram && (
                            <small className="block text-[10px] text-[#727886]">
                              Dari: {row.mappedFromProgram}
                            </small>
                          )}
                        </td>
                        <td className="px-6 py-3">
                          <span className="inline-flex rounded-md bg-[#f0f5fa] px-2.5 py-0.5 text-[11px] font-medium text-[#235F9C]">
                            {ENROLLMENT_STATUS_LABELS[row.status]}
                          </span>
                        </td>
                        <td className="px-6 py-3">
                          {row.needsReview ? (
                            <span className="inline-flex rounded bg-[#fff5e9] px-2 py-0.5 text-[11px] font-medium text-[#b87b30]">
                              Perlu ditinjau (tarif Rp 0 &amp; tanpa kelas)
                            </span>
                          ) : (
                            <span className="text-[#727886]">Arsip riwayat</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Skipped Rows & Warnings Table */}
          <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
            <div className="border-b border-[#f0f1f4] px-6 py-4">
              <h2 className="text-sm font-semibold text-[#20232c]">
                Baris yang dilewati &amp; peringatan (
                {preview.skippedRows.length})
              </h2>
              <p className="mt-0.5 text-[11px] text-[#727886]">
                Setiap baris yang tidak diimpor ditampilkan beserta alasan yang
                jelas.
              </p>
            </div>

            {preview.skippedRows.length === 0 ? (
              <div className="px-6 py-8 text-center text-xs text-[#727886]">
                Tidak ada baris yang dilewati atau bermasalah.
              </div>
            ) : (
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#f0f1f4] bg-[#fbfcfd] text-[10px] font-semibold tracking-wider text-[#9196a1]">
                      <th className="px-6 py-3">BARIS</th>
                      <th className="px-6 py-3">NAMA SISWA</th>
                      <th className="px-6 py-3">WHATSAPP</th>
                      <th className="px-6 py-3">PROGRAM / STATUS ASAL</th>
                      <th className="px-6 py-3">TIPE</th>
                      <th className="px-6 py-3">ALASAN</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f2f6]">
                    {preview.skippedRows.map((row) => (
                      <tr key={row.rowNumber} className="hover:bg-[#fcfdfe]">
                        <td className="px-6 py-3 text-[#727886]">
                          #{row.rowNumber}
                        </td>
                        <td className="px-6 py-3 font-medium text-[#20232c]">
                          {row.studentName}
                        </td>
                        <td className="px-6 py-3 text-[#505563]">
                          {row.phone || "—"}
                        </td>
                        <td className="px-6 py-3 text-[#505563]">
                          {row.program || "—"} · {row.status || "—"}
                        </td>
                        <td className="px-6 py-3">
                          {row.severity === "error" ? (
                            <span className="inline-flex items-center gap-1 rounded bg-[#fff1f1] px-2 py-0.5 text-[11px] font-medium text-[#b73943]">
                              <AlertCircle className="h-3 w-3" />
                              Error
                            </span>
                          ) : row.severity === "warning" ? (
                            <span className="inline-flex items-center gap-1 rounded bg-[#fff5e9] px-2 py-0.5 text-[11px] font-medium text-[#b87b30]">
                              <AlertTriangle className="h-3 w-3" />
                              Peringatan
                            </span>
                          ) : (
                            <span className="inline-flex rounded bg-[#f0f1f5] px-2 py-0.5 text-[11px] font-medium text-[#777d89]">
                              Dilewati
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-3 text-[#3b404d]">
                          {row.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Confirm or Cancel Action Bar */}
          <div className="flex flex-col items-stretch justify-between gap-3 rounded-xl border border-[#e9ebf0] bg-white px-6 py-4 sm:flex-row sm:items-center">
            <p className="text-xs text-[#727886]">
              Belum ada perubahan pada database. Klik <b>Batal</b> untuk
              membatalkan tanpa menyimpan apa pun, atau <b>Konfirmasi impor</b>{" "}
              untuk menyimpan dalam satu transaksi.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={confirmPending}
                onClick={handleCancelPreview}
                className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2.5 text-xs font-medium text-[#505563] hover:bg-[#f5f8fb]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={confirmPending || preview.rowsToImport.length === 0}
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-2 rounded-lg bg-[#235F9C] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-50"
              >
                {confirmPending
                  ? "Menyimpan impor…"
                  : `Konfirmasi impor (${preview.rowsToImport.length} baris)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
