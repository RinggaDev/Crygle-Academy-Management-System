"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDownRight,
  CheckCircle2,
  History,
  Lock,
  LockOpen,
  Plus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  cancelExpenseAction,
  closeReopenedMonthAction,
  createExpenseCategoryAction,
  reopenMonthAction,
  restoreExpenseAction,
  saveExpenseAction,
  type FinanceActionResult,
} from "../actions";
import {
  EXPENSE_HISTORY_ACTION_LABELS,
  EXPENSE_STATUS_FILTERS,
  MAX_CATEGORY_NAME_LENGTH,
  MAX_EXPENSE_NAME_LENGTH,
  MAX_FINANCE_REASON_LENGTH,
} from "../constants";
import type { ExpenseRow, FinanceWorkspaceData } from "../queries";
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

function formatDateId(ymd: string): string {
  const dt = new Date(`${ymd}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return ymd;
  return `${dt.getUTCDate()} ${(MONTH_NAMES[dt.getUTCMonth()] ?? "").slice(0, 3)} ${dt.getUTCFullYear()}`;
}

type ModalState =
  | null
  | { type: "expense"; editing?: ExpenseRow | null }
  | { type: "category" }
  | { type: "cancel"; expense: ExpenseRow }
  | { type: "restore"; expense: ExpenseRow }
  | { type: "history"; expense: ExpenseRow }
  | { type: "reopen" };

export function FinanceWorkspace({
  workspace,
  currentFilters,
}: {
  workspace: FinanceWorkspaceData;
  currentFilters: {
    month: string;
    status: string;
    categoryId: string;
  };
}) {
  const router = useRouter();
  const [allTime, setAllTime] = useState(false);
  const [modal, setModal] = useState<ModalState>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [expState, expAction, expPending] = useActionState(
    async (prev: FinanceActionResult, fd: FormData) => {
      const res = await saveExpenseAction(prev, fd);
      if (res.ok) {
        setNotice(res.message ?? "Pengeluaran disimpan.");
        setModal(null);
        router.refresh();
      }
      return res;
    },
    emptyActionState
  );

  const [catState, catAction, catPending] = useActionState(
    async (prev: FinanceActionResult, fd: FormData) => {
      const res = await createExpenseCategoryAction(prev, fd);
      if (res.ok) {
        setNotice(res.message ?? "Kategori ditambahkan.");
        setModal(null);
        router.refresh();
      }
      return res;
    },
    emptyActionState
  );

  const [cancelState, cancelAction, cancelPending] = useActionState(
    async (prev: FinanceActionResult, fd: FormData) => {
      const res = await cancelExpenseAction(prev, fd);
      if (res.ok) {
        setNotice(res.message ?? "Pengeluaran dibatalkan.");
        setModal(null);
        router.refresh();
      }
      return res;
    },
    emptyActionState
  );

  const [restoreState, restoreAction, restorePending] = useActionState(
    async (prev: FinanceActionResult, fd: FormData) => {
      const res = await restoreExpenseAction(prev, fd);
      if (res.ok) {
        setNotice(res.message ?? "Pengeluaran dipulihkan.");
        setModal(null);
        router.refresh();
      }
      return res;
    },
    emptyActionState
  );

  const [reopenState, reopenAction, reopenPending] = useActionState(
    async (prev: FinanceActionResult, fd: FormData) => {
      const res = await reopenMonthAction(prev, fd);
      if (res.ok) {
        setNotice(res.message ?? "Bulan dibuka kembali.");
        setModal(null);
        router.refresh();
      }
      return res;
    },
    emptyActionState
  );

  const [, closeAction, closePending] = useActionState(
    async (prev: FinanceActionResult, fd: FormData) => {
      const res = await closeReopenedMonthAction(prev, fd);
      if (res.ok) {
        setNotice(res.message ?? "Bulan dikunci kembali.");
        router.refresh();
      }
      return res;
    },
    emptyActionState
  );

  function applyFilters(next: {
    month?: string;
    status?: string;
    categoryId?: string;
  }) {
    const sp = new URLSearchParams();
    const m = next.month ?? currentFilters.month;
    const st = next.status ?? currentFilters.status;
    const cat = next.categoryId ?? currentFilters.categoryId;
    if (m) sp.set("month", m);
    if (st && st !== "all") sp.set("status", st);
    if (cat) sp.set("category", cat);
    const qs = sp.toString();
    router.replace(qs ? `/dashboard/finance?${qs}` : "/dashboard/finance");
  }

  const summary = allTime ? workspace.allTimeSummary : workspace.monthlySummary;
  const maxChartVal = Math.max(
    1,
    ...workspace.sixMonthSeries.map((s) => Math.max(s.received, s.expensesTotal))
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#20232c]">
            Keuangan
          </h1>
          <p className="mt-0.5 text-xs text-[#727886]">
            Laporan kas: penerimaan nyata (by tanggal bayar) dikurangi honor mentor dan pengeluaran aktif.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAllTime((v) => !v)}
            className="rounded-lg border border-[#d6e2ef] bg-white px-3.5 py-2 text-xs font-medium text-[#304357] hover:bg-[#f7fafe]"
          >
            {allTime ? "Tampilkan bulan ini" : "Lihat keseluruhan"}
          </button>
          <button
            type="button"
            onClick={() => setModal({ type: "category" })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6e2ef] bg-white px-3.5 py-2 text-xs font-medium text-[#304357] hover:bg-[#f7fafe]"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah kategori
          </button>
          <button
            type="button"
            disabled={workspace.isMonthLocked}
            onClick={() => setModal({ type: "expense", editing: null })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#235F9C] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Catat pengeluaran
          </button>
        </div>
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
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Tutup pemberitahuan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Month Lock Banner */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e9ebf0] bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="month"
            aria-label="Periode keuangan"
            value={currentFilters.month}
            onChange={(e) => applyFilters({ month: e.target.value })}
            className="rounded-lg border border-[#dce2ec] px-3 py-1.5 text-xs focus:border-[#235F9C] focus:outline-none"
          />
          <span
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
              workspace.isMonthLocked
                ? "bg-[#fff5e9] text-[#b87b30]"
                : "bg-[#eaf8f1] text-[#218461]"
            }`}
          >
            {workspace.isMonthLocked ? (
              <Lock className="h-3.5 w-3.5" />
            ) : (
              <LockOpen className="h-3.5 w-3.5" />
            )}
            {workspace.isMonthLocked
              ? `Bulan ${formatMonthLabel(workspace.selectedMonth)} terkunci`
              : workspace.hasOpenReopening
                ? `Bulan ${formatMonthLabel(workspace.selectedMonth)} dibuka kembali`
                : `Bulan ${formatMonthLabel(workspace.selectedMonth)} terbuka`}
          </span>
          {workspace.frozenSummary && (
            <span className="rounded-md bg-[#eef4fb] px-2.5 py-1 text-[11px] font-medium text-[#235F9C]">
              Ringkasan historis dibekukan
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {workspace.isMonthLocked && (
            <button
              type="button"
              onClick={() => setModal({ type: "reopen" })}
              className="rounded-lg border border-[#e5c598] bg-[#fff9f0] px-3 py-1.5 text-xs font-medium text-[#9a6324] hover:bg-[#fff2de]"
            >
              Buka kembali bulan
            </button>
          )}
          {!workspace.isMonthLocked && workspace.hasOpenReopening && (
            <form action={closeAction}>
              <input
                type="hidden"
                name="month"
                value={workspace.selectedMonth}
              />
              <button
                type="submit"
                disabled={closePending}
                className="rounded-lg border border-[#dce2ec] bg-white px-3 py-1.5 text-xs font-medium text-[#304357] hover:bg-[#f7fafe]"
              >
                {closePending ? "Mengunci…" : "Tutup kembali bulan"}
              </button>
            </form>
          )}
        </div>
      </section>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Pendapatan diterima",
            value: formatRupiah(summary.received),
            note: allTime
              ? "Seluruh transaksi non-void"
              : formatMonthLabel(workspace.selectedMonth),
            Icon: Wallet,
          },
          {
            label: "Honor mentor",
            value: formatRupiah(summary.mentorHonor),
            note: "Kategori Honor mentor aktif",
            Icon: Users,
          },
          {
            label: "Total pengeluaran",
            value: formatRupiah(summary.expensesTotal),
            note: "Honor + operasional + lainnya",
            Icon: ArrowDownRight,
          },
          {
            label: "Hasil bersih kas",
            value: formatRupiah(summary.netCash),
            note: "Penerimaan − pengeluaran",
            Icon: Wallet,
          },
        ].map(({ label, value, note, Icon }) => (
          <div
            key={label}
            className="rounded-xl border border-[#e9ebf0] bg-white p-4"
          >
            <div className="flex items-center justify-between text-xs text-[#727886]">
              <span>{label}</span>
              <Icon className="h-4 w-4 text-[#235F9C]" />
            </div>
            <strong className="mt-1.5 block text-lg font-semibold text-[#20232c]">
              {value}
            </strong>
            <small className="text-[11px] text-[#8a93a4]">{note}</small>
          </div>
        ))}
      </div>

      {/* Chart & Breakdown */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-[#e9ebf0] bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#20232c]">
                Arus kas enam bulan
              </h2>
              <p className="text-xs text-[#727886]">
                Penerimaan nyata vs pengeluaran aktif
              </p>
            </div>
            <span className="rounded-md bg-[#eaf8f1] px-2.5 py-1 text-[11px] font-medium text-[#218461]">
              Kas aktual
            </span>
          </div>
          <div className="mt-6 flex h-44 items-end gap-3 border-b border-[#eef1f6] pb-2">
            {workspace.sixMonthSeries.map((pt) => (
              <div
                key={pt.month}
                className="flex flex-1 flex-col items-center gap-1"
              >
                <div className="flex h-36 items-end gap-1">
                  <div
                    title={`Pendapatan ${formatRupiah(pt.received)}`}
                    style={{
                      height: `${Math.max(4, Math.round((pt.received / maxChartVal) * 136))}px`,
                    }}
                    className="w-3 rounded-t bg-[#218461]"
                  />
                  <div
                    title={`Pengeluaran ${formatRupiah(pt.expensesTotal)}`}
                    style={{
                      height: `${Math.max(4, Math.round((pt.expensesTotal / maxChartVal) * 136))}px`,
                    }}
                    className="w-3 rounded-t bg-[#7c5dfa]"
                  />
                </div>
                <span className="text-[10px] text-[#727886]">
                  {pt.month.slice(5)}/{pt.month.slice(2, 4)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-4 text-[11px] text-[#5e6879]">
            <span className="inline-flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-full bg-[#218461]" />
              Pendapatan
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-full bg-[#7c5dfa]" />
              Pengeluaran
            </span>
          </div>
        </section>

        <section className="rounded-xl border border-[#e9ebf0] bg-white p-5">
          <h2 className="text-sm font-semibold text-[#20232c]">
            Ringkasan perhitungan ({allTime ? "Keseluruhan" : formatMonthLabel(workspace.selectedMonth)})
          </h2>
          <dl className="mt-4 divide-y divide-[#eef1f6] text-xs">
            {[
              ["Tagihan periode (Billed)", formatRupiah(summary.billed)],
              ["Sisa tagihan (Unpaid)", formatRupiah(summary.unpaid)],
              ["Saldo awal kas", formatRupiah(summary.openingCash)],
              ["Pendapatan diterima", formatRupiah(summary.received)],
              ["Total pengeluaran aktif", `− ${formatRupiah(summary.expensesTotal)}`],
              ["Hasil bersih kas", formatRupiah(summary.netCash)],
              ["Saldo akhir kas", formatRupiah(summary.closingCash)],
            ].map(([label, val]) => (
              <div
                key={label}
                className="flex items-center justify-between py-2"
              >
                <dt className="text-[#5e6879]">{label}</dt>
                <dd className="font-semibold text-[#20232c]">{val}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {/* Expenses Table */}
      <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e9ebf0] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-[#20232c]">
              Pengeluaran &amp; honor mentor
            </h2>
            <p className="text-xs text-[#727886]">
              Edit, batalkan, atau pulihkan dengan alasan tertulis. Pembatalan tidak menghapus riwayat.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter status pengeluaran"
              value={currentFilters.status}
              onChange={(e) => applyFilters({ status: e.target.value })}
              className="rounded-lg border border-[#dce2ec] px-3 py-1.5 text-xs"
            >
              {EXPENSE_STATUS_FILTERS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter kategori pengeluaran"
              value={currentFilters.categoryId}
              onChange={(e) => applyFilters({ categoryId: e.target.value })}
              className="rounded-lg border border-[#dce2ec] px-3 py-1.5 text-xs"
            >
              <option value="">Semua kategori</option>
              {workspace.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#e9ebf0] bg-[#f8fafc] text-[11px] font-semibold tracking-wide text-[#6b7280] uppercase">
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Keterangan</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3 text-right">Nominal</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1f6]">
              {workspace.expenses.map((e) => {
                const isCancelled = e.cancelledAt !== null;
                return (
                  <tr
                    key={e.id}
                    className={isCancelled ? "bg-[#fffafa] opacity-75" : ""}
                  >
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatDateId(e.spentOn)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#20232c]">
                        {e.name}
                      </div>
                      {e.cancelReason && (
                        <div className="text-[11px] text-[#b44954]">
                          Alasan batal: {e.cancelReason}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-[#eef3f9] px-2 py-0.5 text-[11px] font-medium text-[#235F9C]">
                        {e.categoryName}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                      {formatRupiah(e.amount)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${
                          isCancelled
                            ? "bg-[#fff1f2] text-[#b44954]"
                            : "bg-[#eaf8f1] text-[#218461]"
                        }`}
                      >
                        {isCancelled ? "Dibatalkan" : "Aktif"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {!isCancelled && !workspace.isMonthLocked && (
                          <button
                            type="button"
                            onClick={() =>
                              setModal({ type: "expense", editing: e })
                            }
                            className="font-medium text-[#235F9C] hover:underline"
                          >
                            Edit
                          </button>
                        )}
                        {!workspace.isMonthLocked && (
                          <button
                            type="button"
                            onClick={() =>
                              setModal({
                                type: isCancelled ? "restore" : "cancel",
                                expense: e,
                              })
                            }
                            className="font-medium text-[#b44954] hover:underline"
                          >
                            {isCancelled ? "Pulihkan" : "Batalkan"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setModal({ type: "history", expense: e })}
                          className="inline-flex items-center gap-1 font-medium text-[#5e6879] hover:underline"
                        >
                          <History className="h-3 w-3" />
                          Riwayat ({e.history.length})
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {workspace.expenses.length === 0 && (
            <p className="py-10 text-center text-xs text-[#727886]">
              Belum ada pengeluaran pada bulan dan filter ini.
            </p>
          )}
        </div>
      </section>

      {/* Modal: Create / Edit Expense */}
      {modal?.type === "expense" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !expPending && setModal(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#eef1f6] pb-3">
              <h2 className="text-lg font-semibold text-[#20232c]">
                {modal.editing ? "Edit pengeluaran" : "Catat pengeluaran"}
              </h2>
              <button type="button" onClick={() => setModal(null)}>
                <X className="h-5 w-5 text-[#727886]" />
              </button>
            </div>
            {expState.error && (
              <div
                role="alert"
                className="mt-3 flex items-center gap-2 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2 text-xs text-[#b44954]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                {expState.error}
              </div>
            )}
            <form action={expAction} className="mt-4 space-y-3">
              {modal.editing && (
                <input type="hidden" name="id" value={modal.editing.id} />
              )}
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#304357]">
                  Keterangan / nama mentor
                </span>
                <input
                  name="name"
                  required
                  maxLength={MAX_EXPENSE_NAME_LENGTH}
                  defaultValue={modal.editing?.name ?? ""}
                  placeholder="Contoh: Honor mentor Dion"
                  className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Kategori
                  </span>
                  <select
                    name="categoryId"
                    required
                    defaultValue={
                      modal.editing?.categoryId ??
                      workspace.categories[0]?.id ??
                      ""
                    }
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs"
                  >
                    {workspace.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Nominal (Rp)
                  </span>
                  <input
                    name="amount"
                    type="number"
                    min={1}
                    max={1000000000}
                    step={1}
                    required
                    defaultValue={modal.editing?.amount ?? ""}
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs"
                  />
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#304357]">
                  Tanggal pengeluaran
                </span>
                <input
                  name="spentOn"
                  type="date"
                  required
                  defaultValue={
                    modal.editing?.spentOn ??
                    (workspace.selectedMonth === workspace.currentMonth
                      ? workspace.today
                      : `${workspace.selectedMonth}-01`)
                  }
                  className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs"
                />
              </label>
              {modal.editing && (
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Alasan perubahan (wajib)
                  </span>
                  <textarea
                    name="reason"
                    required
                    maxLength={MAX_FINANCE_REASON_LENGTH}
                    rows={2}
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs"
                  />
                </label>
              )}
              <div className="flex justify-end gap-2 border-t border-[#eef1f6] pt-3">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="rounded-lg border border-[#dce2ec] px-4 py-2 text-xs"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={expPending}
                  className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white"
                >
                  {expPending ? "Menyimpan…" : "Simpan pengeluaran"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Modal: Add Category */}
      {modal?.type === "category" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !catPending && setModal(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#eef1f6] pb-3">
              <h2 className="text-lg font-semibold text-[#20232c]">
                Tambah kategori pengeluaran
              </h2>
              <button type="button" onClick={() => setModal(null)}>
                <X className="h-5 w-5 text-[#727886]" />
              </button>
            </div>
            {catState.error && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2 text-xs text-[#b44954]"
              >
                {catState.error}
              </div>
            )}
            <form action={catAction} className="mt-4 space-y-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#304357]">
                  Nama kategori baru
                </span>
                <input
                  name="name"
                  required
                  maxLength={MAX_CATEGORY_NAME_LENGTH}
                  placeholder="Contoh: Internet, Sewa tempat"
                  className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs"
                />
              </label>
              <p className="text-[11px] text-[#727886]">
                Tersedia: {workspace.categories.map((c) => c.name).join(", ")}
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="rounded-lg border border-[#dce2ec] px-4 py-2 text-xs"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={catPending}
                  className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white"
                >
                  {catPending ? "Menyimpan…" : "Tambah kategori"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Modal: Cancel / Restore Expense */}
      {(modal?.type === "cancel" || modal?.type === "restore") && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !cancelPending && !restorePending && setModal(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#eef1f6] pb-3">
              <h2 className="text-lg font-semibold text-[#20232c]">
                {modal.type === "cancel"
                  ? "Batalkan pengeluaran"
                  : "Pulihkan pengeluaran"}
              </h2>
              <button type="button" onClick={() => setModal(null)}>
                <X className="h-5 w-5 text-[#727886]" />
              </button>
            </div>
            {(cancelState.error || restoreState.error) && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2 text-xs text-[#b44954]"
              >
                {cancelState.error || restoreState.error}
              </div>
            )}
            <form
              action={modal.type === "cancel" ? cancelAction : restoreAction}
              className="mt-4 space-y-3"
            >
              <input type="hidden" name="id" value={modal.expense.id} />
              <div className="rounded-lg border border-[#e9ebf0] bg-[#fafbfd] p-3 text-xs">
                <b>{modal.expense.name}</b>
                <p className="text-[#727886]">
                  {modal.expense.categoryName} · {formatRupiah(modal.expense.amount)}
                </p>
              </div>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#304357]">
                  Alasan (wajib)
                </span>
                <textarea
                  name="reason"
                  required
                  maxLength={MAX_FINANCE_REASON_LENGTH}
                  rows={2}
                  className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="rounded-lg border border-[#dce2ec] px-4 py-2 text-xs"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  disabled={cancelPending || restorePending}
                  className={`rounded-lg px-4 py-2 text-xs font-medium text-white ${
                    modal.type === "cancel" ? "bg-[#b44954]" : "bg-[#235F9C]"
                  }`}
                >
                  {modal.type === "cancel"
                    ? "Ya, batalkan"
                    : "Pulihkan pencatatan"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Modal: Expense History */}
      {modal?.type === "history" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setModal(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#eef1f6] pb-3">
              <div>
                <h2 className="text-lg font-semibold text-[#20232c]">
                  Riwayat pengeluaran
                </h2>
                <p className="text-xs text-[#727886]">{modal.expense.name}</p>
              </div>
              <button type="button" onClick={() => setModal(null)}>
                <X className="h-5 w-5 text-[#727886]" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-xs">
              {modal.expense.history.length === 0 ? (
                <p className="text-[#727886]">
                  Belum ada perubahan pada catatan ini.
                </p>
              ) : (
                modal.expense.history.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-lg border border-[#e9ebf0] bg-[#fafbfd] p-3"
                  >
                    <div className="flex items-center justify-between">
                      <b>{EXPENSE_HISTORY_ACTION_LABELS[h.action]}</b>
                      <small className="text-[#727886]">
                        {new Date(h.changedAt).toLocaleString("id-ID", {
                          timeZone: "Asia/Jakarta",
                        })}{" "}
                        WIB
                      </small>
                    </div>
                    <p className="mt-1 text-[#304357]">{h.reason}</p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* Modal: Reopen Locked Month */}
      {modal?.type === "reopen" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !reopenPending && setModal(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#eef1f6] pb-3">
              <h2 className="text-lg font-semibold text-[#20232c]">
                Buka kembali bulan {formatMonthLabel(workspace.selectedMonth)}
              </h2>
              <button type="button" onClick={() => setModal(null)}>
                <X className="h-5 w-5 text-[#727886]" />
              </button>
            </div>
            {reopenState.error && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2 text-xs text-[#b44954]"
              >
                {reopenState.error}
              </div>
            )}
            <form action={reopenAction} className="mt-4 space-y-3">
              <input
                type="hidden"
                name="month"
                value={workspace.selectedMonth}
              />
              <p className="text-xs text-[#727886]">
                Membuka kembali bulan mengizinkan koreksi pembayaran dan pengeluaran pada bulan ini. Ringkasan historis yang sudah dibekukan tetap permanen.
              </p>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#304357]">
                  Alasan pembukaan kembali (wajib)
                </span>
                <textarea
                  name="reason"
                  required
                  maxLength={MAX_FINANCE_REASON_LENGTH}
                  rows={2}
                  className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="rounded-lg border border-[#dce2ec] px-4 py-2 text-xs"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={reopenPending}
                  className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white"
                >
                  {reopenPending ? "Membuka…" : "Buka kembali bulan"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
