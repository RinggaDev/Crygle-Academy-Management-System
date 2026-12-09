"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Users,
  X,
} from "lucide-react";
import { freezeMonthSummaryAction, type FinanceActionResult } from "../actions";
import type { ExportsWorkspaceData } from "../queries";
import { formatRupiah } from "../rules";

const emptyActionState: FinanceActionResult = { ok: false, error: null };

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-");
  const idx = Number(m) - 1;
  if (!y || Number.isNaN(idx) || idx < 0 || idx > 11) return ym;
  return `${MONTH_NAMES[idx]} ${y}`;
}

export function ExportsWorkspace({
  workspace,
}: {
  workspace: ExportsWorkspaceData;
}) {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);

  const [freezeState, freezeAction, freezePending] = useActionState(
    async (prev: FinanceActionResult, fd: FormData) => {
      const res = await freezeMonthSummaryAction(prev, fd);
      if (res.ok) {
        setNotice(res.message ?? "Ringkasan bulan dibekukan.");
        router.refresh();
      }
      return res;
    },
    emptyActionState
  );

  const displayed = workspace.frozenSummary ?? workspace.liveSummary;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#20232c]">
            Ekspor laporan
          </h1>
          <p className="mt-0.5 text-xs text-[#727886]">
            Bekukan ringkasan bulan selesai dan unduh laporan bulanan PDF, Excel (.xlsx), serta rekap kehadiran.
          </p>
        </div>

        <input
          type="month"
          aria-label="Bulan ekspor"
          value={workspace.selectedMonth}
          onChange={(e) =>
            router.replace(`/dashboard/exports?month=${e.target.value}`)
          }
          className="rounded-lg border border-[#dce2ec] bg-white px-3 py-1.5 text-xs focus:border-[#235F9C] focus:outline-none"
        />
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#bde6d6] bg-[#eefaf4] px-4 py-3 text-xs text-[#1f6d50]"
        >
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {freezeState.error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[#edc8cc] bg-[#fff4f4] px-4 py-3 text-xs text-[#b44954]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          {freezeState.error}
        </div>
      )}

      {/* Frozen Summary Card */}
      <section className="rounded-xl border border-[#e9ebf0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef1f6] pb-4">
          <div>
            <h2 className="text-sm font-semibold text-[#20232c]">
              Ringkasan {formatMonthLabel(workspace.selectedMonth)}
            </h2>
            <p className="mt-0.5 text-xs text-[#727886]">
              {workspace.frozenSummary
                ? `Dibekukan permanen pada ${new Date(workspace.frozenSummary.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB`
                : workspace.isPastMonth
                  ? "Bulan sudah selesai dan belum dibekukan."
                  : "Bulan berjalan masih terbuka (angka live)."}
            </p>
          </div>

          {!workspace.frozenSummary && workspace.isPastMonth && (
            <form action={freezeAction}>
              <input
                type="hidden"
                name="month"
                value={workspace.selectedMonth}
              />
              <button
                type="submit"
                disabled={freezePending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-50"
              >
                <Lock className="h-3.5 w-3.5" />
                {freezePending ? "Membekukan…" : "Bekukan ringkasan bulan"}
              </button>
            </form>
          )}
        </div>

        <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Total tagihan (Billed)", formatRupiah(displayed.billed)],
            ["Sisa tagihan (Unpaid)", formatRupiah(displayed.unpaid)],
            ["Pendapatan diterima", formatRupiah(displayed.received)],
            ["Honor mentor", formatRupiah(displayed.mentorHonor)],
            ["Total pengeluaran", formatRupiah(displayed.expensesTotal)],
            ["Hasil bersih kas", formatRupiah(displayed.netCash)],
            ["Saldo awal kas", formatRupiah(displayed.openingCash)],
            ["Saldo akhir kas", formatRupiah(displayed.closingCash)],
          ].map(([label, val]) => (
            <div
              key={label}
              className="rounded-lg border border-[#e9ebf0] bg-[#fafbfd] p-3"
            >
              <dt className="text-[#727886]">{label}</dt>
              <dd className="mt-1 font-semibold text-[#20232c]">{val}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Download Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <section className="flex flex-col justify-between rounded-xl border border-[#e9ebf0] bg-white p-5">
          <div>
            <FileText className="h-6 w-6 text-[#235F9C]" />
            <h3 className="mt-3 text-sm font-semibold text-[#20232c]">
              Laporan Keuangan PDF
            </h3>
            <p className="mt-1 text-xs text-[#727886]">
              Tata letak tetap A4: ringkasan kas &amp; {workspace.activeExpenseCount} pengeluaran aktif. Disimpan di bucket privat reports.
            </p>
          </div>
          <a
            href={`/api/exports/${workspace.selectedMonth}/pdf`}
            className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C]"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh PDF bulanan
          </a>
        </section>

        <section className="flex flex-col justify-between rounded-xl border border-[#e9ebf0] bg-white p-5">
          <div>
            <FileSpreadsheet className="h-6 w-6 text-[#218461]" />
            <h3 className="mt-3 text-sm font-semibold text-[#20232c]">
              Laporan Keuangan Excel (.xlsx)
            </h3>
            <p className="mt-1 text-xs text-[#727886]">
              4 sheet tetap: Ringkasan, Pembayaran ({workspace.confirmedPaymentCount}), Pengeluaran ({workspace.activeExpenseCount}), Tagihan ({workspace.billCount}).
            </p>
          </div>
          <a
            href={`/api/exports/${workspace.selectedMonth}/xlsx`}
            className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#218461] bg-[#eaf8f1] px-4 py-2 text-xs font-medium text-[#218461] hover:bg-[#dcf3e7]"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh Excel (.xlsx)
          </a>
        </section>

        <section className="flex flex-col justify-between rounded-xl border border-[#e9ebf0] bg-white p-5">
          <div>
            <Users className="h-6 w-6 text-[#304357]" />
            <h3 className="mt-3 text-sm font-semibold text-[#20232c]">
              Rekap Kehadiran Siswa (CSV)
            </h3>
            <p className="mt-1 text-xs text-[#727886]">
              Rekap H/I/S/A &amp; pantauan dari {workspace.submittedJournalCount} jurnal terkirim pada bulan ini.
            </p>
          </div>
          <a
            href={`/api/exports/${workspace.selectedMonth}/attendance`}
            className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#dce2ec] bg-white px-4 py-2 text-xs font-medium text-[#304357] hover:bg-[#f7fafe]"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh Rekap CSV
          </a>
        </section>
      </div>
    </div>
  );
}
