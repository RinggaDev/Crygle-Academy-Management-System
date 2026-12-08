"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Lock,
  MessageCircle,
  Receipt,
  RefreshCw,
  Search,
  Wallet,
  X,
} from "lucide-react";
import {
  changeBillAmountAction,
  generateMonthlyBillsAction,
  recordPaymentAction,
  upsertOpeningBalanceAction,
  upsertOpeningBillAction,
  upsertPaymentWindowAction,
  voidPaymentAction,
  type PaymentsActionResult,
} from "../actions";
import {
  BILL_STATUS_FILTERS,
  BILL_STATUS_LABELS,
  BILL_TYPE_FILTERS,
  PAYMENT_METHODS,
  type BillStatus,
} from "../constants";
import type {
  BillDirectoryRow,
  PaymentHistoryEntry,
  PaymentsWorkspaceData,
} from "../queries";
import {
  buildInvoiceMessage,
  buildInvoiceModel,
  buildReminderMessage,
  buildWhatsappUrl,
  formatDateLabel,
  formatPeriodLabel,
  formatRupiah,
  formatWindowLabel,
  formatWibDateTimeLabel,
  normalizeWhatsAppNumber,
  resolveDefaultPaymentWindow,
} from "../rules";

const emptyActionState: PaymentsActionResult = { ok: false, error: null };

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function BillStatusBadge({ status }: { status: BillStatus }) {
  const tone =
    status === "paid"
      ? "bg-[#eaf8f1] text-[#218461]"
      : status === "partial"
        ? "bg-[#eef4fb] text-[#235F9C]"
        : "bg-[#fff5e9] text-[#b87b30]";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${tone}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {BILL_STATUS_LABELS[status]}
    </span>
  );
}

function WhatsappComposerPanel({
  bill,
  mode,
}: {
  bill: BillDirectoryRow;
  mode: "reminder" | "invoice";
}) {
  const win = resolveDefaultPaymentWindow({
    month: bill.month,
    dueDate: bill.dueDate,
    paymentStart: bill.paymentStart,
    paymentEnd: bill.paymentEnd,
  });

  const [phoneInput, setPhoneInput] = useState(bill.phone);
  const [windowStart, setWindowStart] = useState(win.start);
  const [windowEnd, setWindowEnd] = useState(win.end);
  const [messageText, setMessageText] = useState(() =>
    mode === "invoice"
      ? buildInvoiceMessage({
          invoiceNumber: bill.invoiceNumber,
          studentName: bill.studentName,
          month: bill.month,
          amount: bill.amount,
        })
      : buildReminderMessage({
          invoiceNumber: bill.invoiceNumber,
          studentName: bill.studentName,
          month: bill.month,
          amount: bill.amount,
          paidAmount: bill.paidAmount,
          dueDate: bill.dueDate,
          paymentStart: bill.paymentStart,
          paymentEnd: bill.paymentEnd,
        })
  );
  const [hint, setHint] = useState("");

  const normalizedPhone = normalizeWhatsAppNumber(phoneInput);
  const rangeValid = Boolean(windowStart && windowEnd && windowStart <= windowEnd);
  const waUrl = buildWhatsappUrl(phoneInput, messageText);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-xl border border-[#dceee5] bg-[#f4fbf7] px-4 py-3">
        <MessageCircle className="h-5 w-5 shrink-0 text-[#218461]" />
        <div className="text-xs">
          <b className="block font-semibold text-[#20232c]">
            {bill.guardianName || "Wali siswa"}
          </b>
          <span className="text-[#727886]">
            Wali dari {bill.studentName} · {bill.invoiceNumber}
          </span>
        </div>
      </div>

      <label className="block text-xs">
        <span className="mb-1.5 block font-medium text-[#3b404d]">
          Nomor WhatsApp wali
        </span>
        <input
          type="tel"
          value={phoneInput}
          onChange={(e) => setPhoneInput(e.target.value)}
          placeholder="08… atau 628…"
          className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
        />
      </label>

      {!normalizedPhone ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2 text-xs text-[#b44954]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>
            Nomor WhatsApp belum valid (minimal 10 digit setelah normalisasi ke
            62).
          </span>
        </div>
      ) : (
        <p className="text-[11px] text-[#727886]">
          Tujuan WhatsApp: <b>+{normalizedPhone}</b>. Perubahan nomor di sini
          hanya untuk pesan ini.
        </p>
      )}

      {mode === "reminder" && (
        <div className="space-y-2.5 rounded-xl border border-[#e9ebf0] bg-[#fbfcfd] p-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="mb-1 block font-medium text-[#3b404d]">
                Awal jadwal pembayaran
              </span>
              <input
                type="date"
                value={windowStart}
                onChange={(e) => setWindowStart(e.target.value)}
                className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-1.5 text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-medium text-[#3b404d]">
                Akhir jadwal pembayaran
              </span>
              <input
                type="date"
                value={windowEnd}
                min={windowStart}
                onChange={(e) => setWindowEnd(e.target.value)}
                className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-1.5 text-xs"
              />
            </label>
          </div>
          <button
            type="button"
            disabled={!rangeValid}
            onClick={() =>
              setMessageText(
                buildReminderMessage({
                  invoiceNumber: bill.invoiceNumber,
                  studentName: bill.studentName,
                  month: bill.month,
                  amount: bill.amount,
                  paidAmount: bill.paidAmount,
                  paymentStart: windowStart,
                  paymentEnd: windowEnd,
                })
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe2e9] bg-white px-3 py-1.5 text-[11px] font-medium text-[#505563] hover:bg-[#f5f8fb] disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Perbarui teks sesuai tanggal
          </button>
        </div>
      )}

      <label className="block text-xs">
        <span className="mb-1.5 block font-medium text-[#3b404d]">
          {mode === "invoice"
            ? "Pesan pengantar invoice"
            : "Pesan reminder (bisa diedit)"}
        </span>
        <textarea
          value={messageText}
          onChange={(e) => setMessageText(e.target.value)}
          rows={mode === "invoice" ? 8 : 12}
          className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs leading-relaxed text-[#20232c] outline-none focus:border-[#235F9C]"
        />
      </label>

      {mode === "invoice" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#dce8f5] bg-[#f4f8fc] px-3.5 py-2.5 text-xs">
          <span className="text-[#304357]">
            Unduh PDF lalu lampirkan sebagai Dokumen di WhatsApp.
          </span>
          <a
            href={`/api/invoices/${bill.billId}/pdf`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#235F9C] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1B4B7C]"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh PDF
          </a>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#f0f1f4] pt-4">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(messageText);
              setHint("Pesan disalin ke clipboard.");
            } catch {
              setHint("Pilih teks pesan lalu salin secara manual.");
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#e0e3e9] bg-white px-3.5 py-2 text-xs font-medium text-[#505563] hover:bg-[#f5f8fb]"
        >
          <Copy className="h-3.5 w-3.5" />
          Salin pesan
        </button>

        {waUrl ? (
          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            onClick={() =>
              setHint(
                "WhatsApp dibuka. Periksa penerima dan tekan Kirim di WhatsApp."
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e8e5a] px-4 py-2 text-xs font-medium text-white hover:bg-[#177248]"
          >
            <MessageCircle className="h-4 w-4" />
            Buka WhatsApp wali
          </a>
        ) : (
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e8e5a] px-4 py-2 text-xs font-medium text-white opacity-40"
          >
            <MessageCircle className="h-4 w-4" />
            Buka WhatsApp wali
          </button>
        )}
      </div>

      <p className="text-[11px] text-[#727886]">
        Pesan disiapkan otomatis. Sistem tidak mengirim pesan secara otomatis —
        staf menekan Kirim di WhatsApp.
      </p>

      {hint && (
        <p
          role="status"
          className="rounded-lg bg-[#eaf8f1] px-3 py-2 text-xs text-[#218461]"
        >
          {hint}
        </p>
      )}
    </div>
  );
}

type ModalState =
  | null
  | { type: "generate" }
  | { type: "payment-window" }
  | { type: "payment"; bill: BillDirectoryRow; requestId: string }
  | { type: "detail"; bill: BillDirectoryRow }
  | { type: "void"; bill: BillDirectoryRow; payment: PaymentHistoryEntry }
  | { type: "edit-amount"; bill: BillDirectoryRow }
  | { type: "invoice"; bill: BillDirectoryRow }
  | { type: "whatsapp"; bill: BillDirectoryRow; mode: "reminder" | "invoice" }
  | { type: "cutover" };

export function PaymentsWorkspace({
  workspace,
  currentFilters,
  isFounder,
}: {
  workspace: PaymentsWorkspaceData;
  currentFilters: {
    month: string;
    classGroupId: string;
    status: string;
    billType: string;
    q: string;
  };
  isFounder: boolean;
}) {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState(currentFilters.q);
  const [modal, setModal] = useState<ModalState>(null);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  function closeWithFeedback(res: PaymentsActionResult) {
    if (res.ok) {
      setModal(null);
      setFeedback({
        ok: true,
        message: res.message ?? "Perubahan berhasil disimpan.",
      });
    }
    return res;
  }

  const [genState, genAction, genPending] = useActionState(
    async (prev: PaymentsActionResult, fd: FormData) =>
      closeWithFeedback(await generateMonthlyBillsAction(prev, fd)),
    emptyActionState
  );

  const [winState, winAction, winPending] = useActionState(
    async (prev: PaymentsActionResult, fd: FormData) =>
      closeWithFeedback(await upsertPaymentWindowAction(prev, fd)),
    emptyActionState
  );

  const [payState, payAction, payPending] = useActionState(
    async (prev: PaymentsActionResult, fd: FormData) =>
      closeWithFeedback(await recordPaymentAction(prev, fd)),
    emptyActionState
  );

  const [voidState, voidAction, voidPending] = useActionState(
    async (prev: PaymentsActionResult, fd: FormData) =>
      closeWithFeedback(await voidPaymentAction(prev, fd)),
    emptyActionState
  );

  const [editAmountState, editAmountAction, editAmountPending] = useActionState(
    async (prev: PaymentsActionResult, fd: FormData) =>
      closeWithFeedback(await changeBillAmountAction(prev, fd)),
    emptyActionState
  );

  const [openingCashState, openingCashAction, openingCashPending] =
    useActionState(
      async (prev: PaymentsActionResult, fd: FormData) =>
        closeWithFeedback(await upsertOpeningBalanceAction(prev, fd)),
      emptyActionState
    );

  const [openingBillState, openingBillAction, openingBillPending] =
    useActionState(
      async (prev: PaymentsActionResult, fd: FormData) =>
        closeWithFeedback(await upsertOpeningBillAction(prev, fd)),
      emptyActionState
    );

  function navigateFilters(next: {
    month?: string;
    classGroupId?: string;
    status?: string;
    billType?: string;
    q?: string;
    page?: number;
  }) {
    const params = new URLSearchParams();
    const month = next.month ?? currentFilters.month;
    const classGroupId = next.classGroupId ?? currentFilters.classGroupId;
    const status = next.status ?? currentFilters.status;
    const billType = next.billType ?? currentFilters.billType;
    const q = (next.q ?? searchInput).trim();
    const page = next.page ?? 1;

    if (month && month !== workspace.currentMonth) params.set("month", month);
    if (classGroupId) params.set("classGroup", classGroupId);
    if (status && status !== "all") params.set("status", status);
    if (billType && billType !== "all") params.set("billType", billType);
    if (q) params.set("q", q);
    if (page > 1) params.set("page", String(page));

    const qs = params.toString();
    router.push(qs ? `/dashboard/payments?${qs}` : "/dashboard/payments");
  }

  const avatarTones = [
    "bg-[#eaf1f8] text-[#235F9C]",
    "bg-[#eaf8f1] text-[#218461]",
    "bg-[#fff5e9] text-[#b87b30]",
    "bg-[#f2effb] text-[#5e47a8]",
  ];

  const invoicePreviewModel =
    modal?.type === "invoice" && modal.bill.billStatus === "paid"
      ? buildInvoiceModel({
          billId: modal.bill.billId,
          invoiceNumber: modal.bill.invoiceNumber,
          studentName: modal.bill.studentName,
          guardianName: modal.bill.guardianName,
          programName: modal.bill.programName,
          classGroupName: modal.bill.classGroupName,
          month: modal.bill.month,
          amount: modal.bill.amount,
          paidAmount: modal.bill.paidAmount,
          isOpening: modal.bill.isOpening,
          createdAt: modal.bill.createdAt,
          settledAt: modal.bill.settledAt,
          paymentDates: modal.bill.payments
            .filter((p) => !p.voidedAt)
            .map((p) => p.paidOn),
          paymentMethods: modal.bill.payments
            .filter((p) => !p.voidedAt)
            .map((p) => p.method),
          settings: workspace.academySettings,
        })
      : null;

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <span className="block text-[10px] font-semibold tracking-[1.5px] text-[#9395a1]">
            MANAJEMEN KURSUS
          </span>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#20232c] sm:text-[27px]">
            Pembayaran &amp; invoice
          </h1>
          <p className="mt-1 text-xs text-[#727886]">
            Tagihan bulanan yang rapi. Pembayaran lebih mudah dipantau.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="month"
            aria-label="Pilih bulan tagihan"
            value={currentFilters.month}
            onChange={(e) =>
              navigateFilters({
                month: e.target.value || workspace.currentMonth,
                page: 1,
              })
            }
            className="rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
          />

          <button
            type="button"
            onClick={() => setModal({ type: "payment-window" })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e0e3e9] bg-white px-3.5 py-2.5 text-xs font-medium text-[#505563] transition hover:bg-[#f5f8fb]"
          >
            <CalendarDays className="h-4 w-4 text-[#235F9C]" />
            Jadwal pembayaran
          </button>

          <button
            type="button"
            onClick={() => setModal({ type: "cutover" })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e0e3e9] bg-white px-3.5 py-2.5 text-xs font-medium text-[#505563] transition hover:bg-[#f5f8fb]"
          >
            <Wallet className="h-4 w-4 text-[#235F9C]" />
            Saldo awal cutover
          </button>

          <button
            type="button"
            onClick={() => setModal({ type: "generate" })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#235F9C] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#1B4B7C]"
          >
            <RefreshCw className="h-4 w-4" />
            Buat tagihan bulanan
          </button>
        </div>
      </div>

      {/* Month lock notice */}
      {workspace.isSelectedMonthLocked && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#f2dcc0] bg-[#fffaf3] px-4 py-3 text-xs text-[#7d5018]">
          <Lock className="h-4 w-4 shrink-0 text-[#b87b30]" />
          <span>
            Periode <b>{formatPeriodLabel(workspace.selectedMonth)}</b> sudah
            dikunci. Perubahan nominal atau pembayaran bertanggal di bulan ini
            memerlukan pembukaan bulan oleh Founder. Pembayaran baru tetap dapat
            dicatat dengan tanggal di bulan berjalan.
          </span>
        </div>
      )}

      {/* Feedback banner */}
      {feedback && (
        <div
          role={feedback.ok ? "status" : "alert"}
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs ${
            feedback.ok
              ? "border-[#cde9dc] bg-[#eaf8f1] text-[#218461]"
              : "border-[#edc8cc] bg-[#fff4f4] text-[#b44954]"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup pesan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Summary Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#e9ebf0] bg-white p-5">
          <div className="flex items-center justify-between text-[11px] text-[#727886]">
            <span>Total tagihan</span>
            <Receipt className="h-4 w-4 text-[#8091a3]" />
          </div>
          <strong className="mt-2.5 block text-2xl font-semibold tracking-tight text-[#20232c]">
            {formatRupiah(workspace.stats.totalBilled)}
          </strong>
          <small className="mt-1 block text-[11px] text-[#727886]">
            {workspace.stats.billCount} tagihan ·{" "}
            {formatPeriodLabel(workspace.selectedMonth)}
          </small>
        </div>

        <div className="rounded-xl border border-[#e9ebf0] bg-white p-5">
          <div className="flex items-center justify-between text-[11px] text-[#727886]">
            <span>Lunas tercatat</span>
            <CheckCircle2 className="h-4 w-4 text-[#239b79]" />
          </div>
          <strong className="mt-2.5 block text-2xl font-semibold tracking-tight text-[#20232c]">
            {formatRupiah(workspace.stats.totalPaidOnMonthBills)}
          </strong>
          <small className="mt-1 block text-[11px] text-[#727886]">
            Pembayaran non-void atas tagihan periode ini
          </small>
        </div>

        <div className="rounded-xl border border-[#e9ebf0] bg-white p-5">
          <div className="flex items-center justify-between text-[11px] text-[#727886]">
            <span>Sisa tagihan</span>
            <Clock className="h-4 w-4 text-[#b87b30]" />
          </div>
          <strong className="mt-2.5 block text-2xl font-semibold tracking-tight text-[#20232c]">
            {formatRupiah(workspace.stats.totalUnpaid)}
          </strong>
          <small className="mt-1 block text-[11px] text-[#727886]">
            {workspace.stats.unpaidOrPartialCount} tagihan belum lunas /
            sebagian
          </small>
        </div>

        <div className="rounded-xl border border-[#dceee5] bg-[#f0f8f5] p-5">
          <div className="flex items-center justify-between text-[11px] text-[#357c65]">
            <span>Uang masuk bulan ini</span>
            <Wallet className="h-4 w-4 text-[#239b79]" />
          </div>
          <strong className="mt-2.5 block text-2xl font-semibold tracking-tight text-[#218461]">
            {formatRupiah(workspace.stats.cashReceivedInMonth)}
          </strong>
          <small className="mt-1 block text-[11px] text-[#357c65]">
            Berdasarkan tanggal transaksi pembayaran
          </small>
        </div>
      </div>

      {/* Configured Payment Windows Summary for Selected Month */}
      {workspace.paymentWindows.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#e9ebf0] bg-white px-5 py-3 text-xs">
          <span className="font-semibold text-[#3b404d]">
            Jadwal pembayaran {formatPeriodLabel(workspace.selectedMonth)}:
          </span>
          {workspace.paymentWindows.map((w) => (
            <span
              key={w.classGroupId}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#dce8f5] bg-[#f4f8fc] px-2.5 py-1 text-[11px] text-[#235F9C]"
            >
              <b>{w.classGroupName}:</b>{" "}
              {formatWindowLabel(w.windowStart, w.windowEnd)}
            </span>
          ))}
        </div>
      )}

      {/* Main Bills Table Panel */}
      <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3 border-b border-[#f0f1f4] px-6 py-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigateFilters({ q: searchInput, page: 1 });
            }}
            className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-[#e1e4eb] bg-white px-3 sm:max-w-xs"
          >
            <Search className="h-4 w-4 shrink-0 text-[#a1a6b0]" />
            <input
              type="search"
              aria-label="Cari nama siswa atau nomor invoice"
              placeholder="Cari nama siswa atau invoice…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full border-0 bg-transparent py-2 text-xs text-[#20232c] outline-none"
            />
          </form>

          <select
            aria-label="Filter kelas"
            value={currentFilters.classGroupId}
            onChange={(e) =>
              navigateFilters({ classGroupId: e.target.value, page: 1 })
            }
            className="rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
          >
            <option value="">Semua kelas</option>
            {workspace.classGroups.map((cg) => (
              <option key={cg.id} value={cg.id}>
                {cg.name} · {cg.mentorName ?? "Belum ditentukan"}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter status pembayaran"
            value={currentFilters.status}
            onChange={(e) =>
              navigateFilters({ status: e.target.value, page: 1 })
            }
            className="rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
          >
            {BILL_STATUS_FILTERS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter jenis tagihan"
            value={currentFilters.billType}
            onChange={(e) =>
              navigateFilters({ billType: e.target.value, page: 1 })
            }
            className="rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
          >
            {BILL_TYPE_FILTERS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <span className="ml-auto text-[11px] text-[#727886]">
            {workspace.pagination.totalFiltered} tagihan
          </span>
        </div>

        {/* Table */}
        {workspace.rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center text-[#727886]">
            <Receipt className="mb-2.5 h-8 w-8 text-[#9195a1]" />
            <h3 className="text-sm font-semibold text-[#20232c]">
              Tidak ada tagihan pada filter ini
            </h3>
            <p className="mt-1 max-w-md text-xs">
              Klik <b>Buat tagihan bulanan</b> untuk membuat tagihan siswa aktif
              pada {formatPeriodLabel(workspace.selectedMonth)}.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#f0f1f4] bg-[#fbfcfd] text-[10px] font-semibold tracking-wider text-[#9196a1]">
                  <th className="px-6 py-3">SISWA</th>
                  <th className="px-6 py-3">KELAS</th>
                  <th className="px-6 py-3">TAGIHAN</th>
                  <th className="px-6 py-3">STATUS</th>
                  <th className="px-6 py-3 text-right">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f2f6]">
                {workspace.rows.map((b, idx) => (
                  <tr key={b.billId} className="hover:bg-[#fcfdfe]">
                    <td className="px-6 py-4">
                      <div className="flex items-start gap-3">
                        <span
                          className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                            avatarTones[idx % avatarTones.length]
                          }`}
                        >
                          {initials(b.studentName)}
                        </span>
                        <div>
                          <b className="block font-semibold text-[#20232c]">
                            {b.studentName}
                          </b>
                          <small className="mt-0.5 block text-[11px] text-[#727886]">
                            {b.guardianName || "Wali belum diisi"} ·{" "}
                            {b.invoiceNumber}
                          </small>
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#e7ecf1] bg-[#fbfcfd] px-2 py-0.5 text-[11px] font-medium text-[#505563]">
                        {b.classGroupName || b.programName}
                      </span>
                      <small className="mt-1 block text-[11px] text-[#727886]">
                        {b.mentorName ?? "Belum ditentukan"} ·{" "}
                        {b.isOpening
                          ? "Saldo awal cutover"
                          : formatPeriodLabel(b.month)}
                      </small>
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <b className="font-semibold text-[#20232c]">
                          {formatRupiah(b.amount)}
                        </b>
                        <button
                          type="button"
                          onClick={() =>
                            setModal({ type: "edit-amount", bill: b })
                          }
                          className="text-[11px] font-medium text-[#235F9C] hover:underline"
                        >
                          Ubah nominal
                        </button>
                      </div>
                      {b.paymentStart && b.paymentEnd && (
                        <small className="mt-0.5 block text-[11px] text-[#727886]">
                          Pembayaran{" "}
                          {formatWindowLabel(b.paymentStart, b.paymentEnd)}
                        </small>
                      )}
                      <small className="mt-0.5 block text-[11px] text-[#727886]">
                        {b.balance > 0 && b.paidAmount > 0
                          ? `Sisa ${formatRupiah(b.balance)}`
                          : `Jatuh tempo ${formatDateLabel(b.dueDate)}`}
                      </small>
                    </td>

                    <td className="px-6 py-4">
                      <BillStatusBadge status={b.billStatus} />
                      {b.voidedPaymentCount > 0 && (
                        <small className="mt-1 block text-[10px] text-[#727886]">
                          {b.voidedPaymentCount} transaksi void
                        </small>
                      )}
                    </td>

                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        {b.billStatus === "paid" ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setModal({ type: "invoice", bill: b })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#e0e3e9] bg-white px-2.5 py-1.5 text-xs font-medium text-[#235F9C] hover:bg-[#f5f8fb]"
                            >
                              <Receipt className="h-3.5 w-3.5" />
                              Invoice
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setModal({
                                  type: "whatsapp",
                                  bill: b,
                                  mode: "invoice",
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#cde9dc] bg-[#eaf8f1] px-2.5 py-1.5 text-xs font-medium text-[#218461] hover:bg-[#dcf2e7]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              Kirim invoice
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setModal({ type: "detail", bill: b })
                              }
                              className="text-xs font-medium text-[#505563] hover:text-[#20232c]"
                            >
                              Detail
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setModal({
                                  type: "payment",
                                  bill: b,
                                  requestId: crypto.randomUUID(),
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#235F9C] bg-white px-2.5 py-1.5 text-xs font-medium text-[#235F9C] hover:bg-[#f0f5fa]"
                            >
                              Catat bayar
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setModal({ type: "detail", bill: b })
                              }
                              className="text-xs font-medium text-[#505563] hover:text-[#20232c]"
                            >
                              Detail
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {workspace.pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#f0f1f4] px-6 py-3.5 text-xs text-[#727886]">
            <span>
              Halaman {workspace.pagination.page} dari{" "}
              {workspace.pagination.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={workspace.pagination.page <= 1}
                onClick={() =>
                  navigateFilters({ page: workspace.pagination.page - 1 })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#e0e3e9] bg-white px-3 py-1.5 font-medium text-[#505563] disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={
                  workspace.pagination.page >= workspace.pagination.totalPages
                }
                onClick={() =>
                  navigateFilters({ page: workspace.pagination.page + 1 })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#e0e3e9] bg-white px-3 py-1.5 font-medium text-[#505563] disabled:opacity-40"
              >
                Berikutnya
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* MODALS */}
      {modal && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setModal(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Dialog pembayaran dan tagihan"
            onClick={(e) => e.stopPropagation()}
            className={`max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-[#e9ebf0] bg-white p-6 shadow-xl ${
              modal.type === "invoice" ? "max-w-3xl" : "max-w-xl"
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="block text-[10px] font-semibold tracking-[1.5px] text-[#9395a1]">
                  CRYGLE ACADEMY
                </span>
                <h2 className="mt-1 text-lg font-semibold text-[#20232c]">
                  {modal.type === "generate" && "Buat tagihan bulanan"}
                  {modal.type === "payment-window" &&
                    "Atur jadwal pembayaran kelompok"}
                  {modal.type === "payment" && "Catat pembayaran"}
                  {modal.type === "detail" && "Riwayat pembayaran & nominal"}
                  {modal.type === "void" && "Koreksi (void) pembayaran"}
                  {modal.type === "edit-amount" && "Ubah nominal tagihan"}
                  {modal.type === "invoice" && "Invoice pembayaran"}
                  {modal.type === "whatsapp" &&
                    (modal.mode === "invoice"
                      ? "Kirim invoice ke wali"
                      : "Reminder pembayaran WhatsApp")}
                  {modal.type === "cutover" && "Saldo awal & tagihan cutover"}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={() => setModal(null)}
                className="rounded-lg p-1.5 text-[#727886] hover:bg-[#f4f6f9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* 1. Generate Monthly Bills */}
            {modal.type === "generate" && (
              <form action={genAction} className="mt-4 space-y-4">
                {genState.error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3.5 py-2.5 text-xs text-[#b44954]"
                  >
                    {genState.error}
                  </div>
                )}
                <p className="text-xs leading-relaxed text-[#727886]">
                  Tagihan dibuat otomatis untuk setiap keikutsertaan aktif
                  dengan tarif bulanan di atas Rp 0 dan bulan mulai tidak
                  melebihi periode ini. Aman diulang — tagihan yang sudah ada
                  tidak akan digandakan.
                </p>
                <label className="block text-xs">
                  <span className="mb-1.5 block font-medium text-[#3b404d]">
                    Periode tagihan
                  </span>
                  <input
                    name="month"
                    type="month"
                    defaultValue={workspace.selectedMonth}
                    required
                    className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                  />
                </label>
                <div className="flex justify-end gap-2.5 border-t border-[#f0f1f4] pt-4">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 text-xs font-medium text-[#505563]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={genPending}
                    className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-60"
                  >
                    {genPending ? "Memproses…" : "Buat tagihan"}
                  </button>
                </div>
              </form>
            )}

            {/* 2. Payment Window */}
            {modal.type === "payment-window" && (
              <form action={winAction} className="mt-4 space-y-4">
                {winState.error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3.5 py-2.5 text-xs text-[#b44954]"
                  >
                    {winState.error}
                  </div>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-xs">
                    <span className="mb-1.5 block font-medium text-[#3b404d]">
                      Kelompok kelas
                    </span>
                    <select
                      name="classGroupId"
                      required
                      className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs"
                    >
                      <option value="">Pilih kelas</option>
                      {workspace.classGroups.map((cg) => (
                        <option key={cg.id} value={cg.id}>
                          {cg.name} · {cg.mentorName ?? "Belum ditentukan"}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs">
                    <span className="mb-1.5 block font-medium text-[#3b404d]">
                      Bulan tagihan
                    </span>
                    <input
                      name="month"
                      type="month"
                      defaultValue={workspace.selectedMonth}
                      required
                      className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="mb-1.5 block font-medium text-[#3b404d]">
                      Tanggal mulai pembayaran
                    </span>
                    <input
                      name="windowStart"
                      type="date"
                      defaultValue={`${workspace.selectedMonth}-25`}
                      required
                      className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="mb-1.5 block font-medium text-[#3b404d]">
                      Tanggal akhir pembayaran
                    </span>
                    <input
                      name="windowEnd"
                      type="date"
                      defaultValue={`${workspace.selectedMonth}-28`}
                      required
                      className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                    />
                  </label>
                </div>
                <p className="text-[11px] leading-relaxed text-[#727886]">
                  Mengubah jadwal pembayaran dan jatuh tempo seluruh tagihan
                  reguler kelompok pada bulan tersebut, termasuk tagihan yang
                  dibuat setelah ini.
                </p>
                <div className="flex justify-end gap-2.5 border-t border-[#f0f1f4] pt-4">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 text-xs font-medium text-[#505563]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={winPending}
                    className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-60"
                  >
                    {winPending ? "Menyimpan…" : "Simpan jadwal pembayaran"}
                  </button>
                </div>
              </form>
            )}

            {/* 3. Accept Payment Form */}
            {modal.type === "payment" && (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-[#e9ebf0] bg-[#fbfcfd] p-4 text-xs">
                  <b className="block font-semibold text-[#20232c]">
                    {modal.bill.studentName}
                  </b>
                  <p className="mt-0.5 text-[#727886]">
                    {formatPeriodLabel(modal.bill.month)} ·{" "}
                    {modal.bill.classGroupName ?? modal.bill.programName} ·{" "}
                    {modal.bill.invoiceNumber}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm text-[#235F9C]">
                      Sisa {formatRupiah(modal.bill.balance)}
                    </strong>
                    <button
                      type="button"
                      onClick={() =>
                        setModal({ type: "edit-amount", bill: modal.bill })
                      }
                      className="text-xs font-medium text-[#235F9C] hover:underline"
                    >
                      Ubah nominal tagihan
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#cde9dc] bg-[#f4fbf7] px-4 py-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <MessageCircle className="h-4 w-4 shrink-0 text-[#218461]" />
                    <div>
                      <b className="block font-semibold text-[#20232c]">
                        Ingatkan wali melalui WhatsApp
                      </b>
                      <small className="text-[#727886]">
                        Nama siswa, periode, dan sisa tagihan terisi otomatis.
                      </small>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setModal({
                        type: "whatsapp",
                        bill: modal.bill,
                        mode: "reminder",
                      })
                    }
                    className="rounded-lg border border-[#b5decb] bg-white px-3 py-1.5 font-medium text-[#218461] hover:bg-[#eaf8f1]"
                  >
                    Siapkan / edit pesan
                  </button>
                </div>

                {payState.error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3.5 py-2.5 text-xs text-[#b44954]"
                  >
                    {payState.error}
                  </div>
                )}

                <form action={payAction} className="space-y-4">
                  <input type="hidden" name="billId" value={modal.bill.billId} />
                  <input
                    type="hidden"
                    name="requestId"
                    value={modal.requestId}
                  />

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-xs">
                      <span className="mb-1.5 block font-medium text-[#3b404d]">
                        Jumlah diterima (Rp){" "}
                        <span className="text-[#b73943]">*</span>
                      </span>
                      <input
                        name="amount"
                        type="number"
                        min="1"
                        max={modal.bill.balance}
                        step="1"
                        defaultValue={modal.bill.balance}
                        required
                        className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                      />
                    </label>
                    <label className="block text-xs">
                      <span className="mb-1.5 block font-medium text-[#3b404d]">
                        Tanggal pembayaran{" "}
                        <span className="text-[#b73943]">*</span>
                      </span>
                      <input
                        name="paidOn"
                        type="date"
                        defaultValue={workspace.today}
                        required
                        className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                      />
                    </label>
                    <label className="block text-xs">
                      <span className="mb-1.5 block font-medium text-[#3b404d]">
                        Metode pembayaran
                      </span>
                      <select
                        name="method"
                        className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs"
                      >
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-xs">
                      <span className="mb-1.5 block font-medium text-[#3b404d]">
                        Catatan / referensi transfer
                      </span>
                      <input
                        name="note"
                        placeholder="Opsional"
                        className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                      />
                    </label>
                  </div>

                  <p className="text-[11px] text-[#727886]">
                    Catat setelah dana diterima. Pembayaran sebagian
                    diperbolehkan. Setelah lunas, PDF invoice dapat diunduh.
                  </p>

                  <div className="flex justify-end gap-2.5 border-t border-[#f0f1f4] pt-4">
                    <button
                      type="button"
                      onClick={() => setModal(null)}
                      className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 text-xs font-medium text-[#505563]"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={payPending}
                      className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-60"
                    >
                      {payPending ? "Menyimpan…" : "Simpan pembayaran"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* 4. Bill Detail (Payments + Void + Amount Changes) */}
            {modal.type === "detail" && (
              <div className="mt-4 space-y-5 text-xs">
                <div className="rounded-xl border border-[#e9ebf0] bg-[#fbfcfd] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <b className="block text-sm font-semibold text-[#20232c]">
                        {modal.bill.studentName}
                      </b>
                      <span className="text-[#727886]">
                        {modal.bill.invoiceNumber} ·{" "}
                        {formatPeriodLabel(modal.bill.month)}
                      </span>
                    </div>
                    <BillStatusBadge status={modal.bill.billStatus} />
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    <div>
                      <span className="text-[#727886]">Total tagihan</span>
                      <b className="block font-semibold text-[#20232c]">
                        {formatRupiah(modal.bill.amount)}
                      </b>
                    </div>
                    <div>
                      <span className="text-[#727886]">Sudah dibayar</span>
                      <b className="block font-semibold text-[#218461]">
                        {formatRupiah(modal.bill.paidAmount)}
                      </b>
                    </div>
                    <div>
                      <span className="text-[#727886]">Sisa tagihan</span>
                      <b className="block font-semibold text-[#b87b30]">
                        {formatRupiah(modal.bill.balance)}
                      </b>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold text-[#20232c]">
                    Riwayat transaksi pembayaran
                  </h3>
                  {modal.bill.payments.length === 0 ? (
                    <p className="mt-2 text-[#727886]">
                      Belum ada pembayaran tercatat untuk tagihan ini.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {modal.bill.payments.map((p) => (
                        <div
                          key={p.id}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 ${
                            p.voidedAt
                              ? "border-[#edc8cc] bg-[#fff8f8]"
                              : "border-[#eef0f4] bg-white"
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <b className="font-semibold text-[#20232c]">
                                {formatRupiah(p.amount)}
                              </b>
                              <span className="text-[#727886]">
                                · {formatDateLabel(p.paidOn)}
                                {p.method ? ` · ${p.method}` : ""}
                              </span>
                              {p.voidedAt && (
                                <span className="rounded bg-[#fff1f1] px-2 py-0.5 text-[10px] font-semibold text-[#b73943]">
                                  Dibatalkan (void)
                                </span>
                              )}
                            </div>
                            {p.note && (
                              <small className="mt-0.5 block text-[11px] text-[#727886]">
                                Catatan: {p.note}
                              </small>
                            )}
                            {p.voidedAt && p.voidReason && (
                              <small className="mt-0.5 block text-[11px] text-[#b44954]">
                                Alasan void: {p.voidReason}
                              </small>
                            )}
                          </div>

                          {!p.voidedAt && isFounder && (
                            <button
                              type="button"
                              onClick={() =>
                                setModal({
                                  type: "void",
                                  bill: modal.bill,
                                  payment: p,
                                })
                              }
                              className="rounded-lg border border-[#edc8cc] bg-white px-2.5 py-1 text-[11px] font-medium text-[#b44954] hover:bg-[#fff4f4]"
                            >
                              Koreksi (void)
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {modal.bill.amountChanges.length > 0 && (
                  <div>
                    <h3 className="font-semibold text-[#20232c]">
                      Riwayat perubahan nominal
                    </h3>
                    <div className="mt-2 space-y-2">
                      {modal.bill.amountChanges.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-lg border border-[#eef0f4] bg-[#fbfcfd] px-3.5 py-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span>
                              {formatRupiah(c.oldAmount)} →{" "}
                              <b>{formatRupiah(c.newAmount)}</b>
                            </span>
                            <small className="text-[#727886]">
                              {formatWibDateTimeLabel(c.changedAt)}
                            </small>
                          </div>
                          <small className="mt-0.5 block text-[11px] text-[#727886]">
                            Alasan: {c.reason}
                          </small>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 border-t border-[#f0f1f4] pt-4">
                  {modal.bill.billStatus === "paid" && (
                    <button
                      type="button"
                      onClick={() =>
                        setModal({ type: "invoice", bill: modal.bill })
                      }
                      className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 font-medium text-[#235F9C]"
                    >
                      Lihat invoice
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="rounded-lg bg-[#235F9C] px-4 py-2 font-medium text-white"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            )}

            {/* 5. Void Payment (Founder Only) */}
            {modal.type === "void" && (
              <form action={voidAction} className="mt-4 space-y-4">
                <input
                  type="hidden"
                  name="paymentId"
                  value={modal.payment.id}
                />
                {voidState.error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3.5 py-2.5 text-xs text-[#b44954]"
                  >
                    {voidState.error}
                  </div>
                )}
                <p className="text-xs leading-relaxed text-[#727886]">
                  Batalkan pencatatan{" "}
                  <b>{formatRupiah(modal.payment.amount)}</b> untuk{" "}
                  <b>{modal.bill.studentName}</b>. Sisa tagihan akan dibuka
                  kembali dan transaksi tetap tersimpan dengan tanda dibatalkan.
                </p>
                <label className="block text-xs">
                  <span className="mb-1.5 block font-medium text-[#3b404d]">
                    Alasan koreksi pembayaran{" "}
                    <span className="text-[#b73943]">*</span>
                  </span>
                  <textarea
                    name="reason"
                    required
                    rows={3}
                    placeholder="Contoh: salah input nominal atau ganda"
                    className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                  />
                </label>
                <div className="flex justify-end gap-2.5 border-t border-[#f0f1f4] pt-4">
                  <button
                    type="button"
                    onClick={() =>
                      setModal({ type: "detail", bill: modal.bill })
                    }
                    className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 text-xs font-medium text-[#505563]"
                  >
                    Kembali
                  </button>
                  <button
                    type="submit"
                    disabled={voidPending}
                    className="rounded-lg bg-[#b73943] px-4 py-2 text-xs font-medium text-white hover:bg-[#992d36] disabled:opacity-60"
                  >
                    {voidPending
                      ? "Membatalkan…"
                      : "Ya, batalkan pembayaran"}
                  </button>
                </div>
              </form>
            )}

            {/* 6. Edit Bill Amount (Founder & Admin) */}
            {modal.type === "edit-amount" && (
              <form action={editAmountAction} className="mt-4 space-y-4">
                <input type="hidden" name="billId" value={modal.bill.billId} />
                {editAmountState.error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3.5 py-2.5 text-xs text-[#b44954]"
                  >
                    {editAmountState.error}
                  </div>
                )}
                <div className="rounded-xl border border-[#e9ebf0] bg-[#fbfcfd] p-4 text-xs">
                  <b className="block font-semibold text-[#20232c]">
                    {modal.bill.studentName}
                  </b>
                  <span className="text-[#727886]">
                    Tagihan saat ini {formatRupiah(modal.bill.amount)} · Sudah
                    dibayar {formatRupiah(modal.bill.paidAmount)}
                  </span>
                </div>
                <label className="block text-xs">
                  <span className="mb-1.5 block font-medium text-[#3b404d]">
                    Nominal tagihan baru (Rp){" "}
                    <span className="text-[#b73943]">*</span>
                  </span>
                  <input
                    name="newAmount"
                    type="number"
                    min={Math.max(1, modal.bill.paidAmount)}
                    max="1000000000"
                    step="1"
                    defaultValue={modal.bill.amount}
                    required
                    className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                  />
                </label>
                <label className="block text-xs">
                  <span className="mb-1.5 block font-medium text-[#3b404d]">
                    Alasan perubahan <span className="text-[#b73943]">*</span>
                  </span>
                  <input
                    name="reason"
                    required
                    placeholder="Contoh: penyesuaian biaya kelas"
                    className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                  />
                </label>
                {!modal.bill.isOpening && (
                  <label className="flex items-center gap-2 text-xs text-[#3b404d]">
                    <input
                      type="checkbox"
                      name="updateMonthlyFee"
                      className="h-3.5 w-3.5 rounded accent-[#235F9C]"
                    />
                    Gunakan juga sebagai tarif bulanan siswa berikutnya
                  </label>
                )}
                <div className="flex justify-end gap-2.5 border-t border-[#f0f1f4] pt-4">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 text-xs font-medium text-[#505563]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={editAmountPending}
                    className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-60"
                  >
                    {editAmountPending ? "Menyimpan…" : "Simpan nominal"}
                  </button>
                </div>
              </form>
            )}

            {/* 7. Paid Invoice Preview + Download PDF */}
            {modal.type === "invoice" && invoicePreviewModel && (
              <div className="mt-4 space-y-5 text-xs">
                <div className="rounded-xl border border-[#e9ebf0] bg-[#fbfcfd] p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e9ebf0] pb-4">
                    <div>
                      <b className="text-base font-bold text-[#235F9C]">
                        {invoicePreviewModel.company.name}
                      </b>
                      <p className="mt-1 max-w-sm text-[11px] text-[#727886]">
                        {invoicePreviewModel.company.address}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#727886]">
                        {invoicePreviewModel.company.phone} ·{" "}
                        {invoicePreviewModel.company.email}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="inline-flex rounded-md bg-[#eaf8f1] px-3 py-1 text-xs font-bold text-[#218461]">
                        LUNAS
                      </span>
                      <p className="mt-2 font-semibold text-[#20232c]">
                        {invoicePreviewModel.invoiceNumber}
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-4 rounded-xl bg-[#f0f5fa] p-4 sm:grid-cols-2">
                    <div>
                      <span className="text-[11px] text-[#5c6f82]">
                        Total dibayarkan
                      </span>
                      <strong className="mt-1 block text-xl font-bold text-[#235F9C]">
                        {invoicePreviewModel.amountLabel}
                      </strong>
                      <small className="mt-1 block text-[11px] italic text-[#505563]">
                        Terbilang: {invoicePreviewModel.words}
                      </small>
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold text-[#235F9C]">
                        Tanggal pelunasan
                      </span>
                      <b className="mt-1 block font-semibold text-[#20232c]">
                        {invoicePreviewModel.settledLabel}
                      </b>
                      <small className="mt-0.5 block text-[11px] text-[#727886]">
                        Tanggal pembayaran: {invoicePreviewModel.paymentDateLabel}
                      </small>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <dl className="space-y-1.5">
                      <div>
                        <dt className="inline text-[#727886]">Siswa: </dt>
                        <dd className="inline font-semibold text-[#20232c]">
                          {invoicePreviewModel.studentName}
                        </dd>
                      </div>
                      <div>
                        <dt className="inline text-[#727886]">Wali: </dt>
                        <dd className="inline font-semibold text-[#20232c]">
                          {invoicePreviewModel.guardianName}
                        </dd>
                      </div>
                      <div>
                        <dt className="inline text-[#727886]">Program: </dt>
                        <dd className="inline font-semibold text-[#20232c]">
                          {invoicePreviewModel.programLabel}
                        </dd>
                      </div>
                    </dl>
                    <dl className="space-y-1.5">
                      <div>
                        <dt className="inline text-[#727886]">Periode: </dt>
                        <dd className="inline font-semibold text-[#20232c]">
                          {invoicePreviewModel.periodLabel}
                        </dd>
                      </div>
                      <div>
                        <dt className="inline text-[#727886]">
                          Tanggal tagihan:{" "}
                        </dt>
                        <dd className="inline font-semibold text-[#20232c]">
                          {invoicePreviewModel.issuedLabel}
                        </dd>
                      </div>
                      <div>
                        <dt className="inline text-[#727886]">Metode: </dt>
                        <dd className="inline font-semibold text-[#20232c]">
                          {invoicePreviewModel.methodsLabel}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#f0f1f4] pt-4">
                  <button
                    type="button"
                    onClick={() =>
                      setModal({ type: "detail", bill: modal.bill })
                    }
                    className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 font-medium text-[#505563]"
                  >
                    Riwayat transaksi
                  </button>
                  <a
                    href={`/api/invoices/${modal.bill.billId}/pdf`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#235F9C] px-4 py-2 font-medium text-white hover:bg-[#1B4B7C]"
                  >
                    <Download className="h-4 w-4" />
                    Unduh PDF
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      setModal({
                        type: "whatsapp",
                        bill: modal.bill,
                        mode: "invoice",
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e8e5a] px-4 py-2 font-medium text-white hover:bg-[#177248]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    WhatsApp wali
                  </button>
                </div>
              </div>
            )}

            {/* 8. WhatsApp Composer */}
            {modal.type === "whatsapp" && (
              <div className="mt-4">
                <WhatsappComposerPanel bill={modal.bill} mode={modal.mode} />
              </div>
            )}

            {/* 9. Cutover Opening Bills & Opening Cash */}
            {modal.type === "cutover" && (
              <div className="mt-4 space-y-6">
                {isFounder && (
                  <form
                    action={openingCashAction}
                    className="space-y-3 rounded-xl border border-[#e9ebf0] bg-[#fbfcfd] p-4"
                  >
                    <h3 className="text-xs font-semibold text-[#20232c]">
                      Saldo kas awal cutover (khusus Founder)
                    </h3>
                    {openingCashState.error && (
                      <div
                        role="alert"
                        className="rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2 text-xs text-[#b44954]"
                      >
                        {openingCashState.error}
                      </div>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-xs">
                        <span className="mb-1 block font-medium text-[#3b404d]">
                          Bulan efektif cutover
                        </span>
                        <input
                          name="effectiveMonth"
                          type="month"
                          defaultValue={
                            workspace.openingBalance?.effectiveMonth ??
                            workspace.selectedMonth
                          }
                          required
                          className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs"
                        />
                      </label>
                      <label className="block text-xs">
                        <span className="mb-1 block font-medium text-[#3b404d]">
                          Saldo kas awal (Rp)
                        </span>
                        <input
                          name="openingCash"
                          type="number"
                          min="0"
                          max="1000000000"
                          step="1"
                          defaultValue={
                            workspace.openingBalance?.openingCash ?? 3400000
                          }
                          required
                          className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs"
                        />
                      </label>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={openingCashPending}
                        className="rounded-lg bg-[#235F9C] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-60"
                      >
                        {openingCashPending
                          ? "Menyimpan…"
                          : "Simpan saldo kas awal"}
                      </button>
                    </div>
                  </form>
                )}

                <form
                  action={openingBillAction}
                  className="space-y-3 rounded-xl border border-[#e9ebf0] bg-white p-4"
                >
                  <h3 className="text-xs font-semibold text-[#20232c]">
                    Catat / ubah tagihan saldo awal siswa (cutover)
                  </h3>
                  <p className="text-[11px] text-[#727886]">
                    Maksimal satu tagihan saldo awal per keikutsertaan siswa,
                    terpisah dari tagihan bulanan reguler.
                  </p>
                  {openingBillState.error && (
                    <div
                      role="alert"
                      className="rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2 text-xs text-[#b44954]"
                    >
                      {openingBillState.error}
                    </div>
                  )}
                  <label className="block text-xs">
                    <span className="mb-1 block font-medium text-[#3b404d]">
                      Siswa &amp; kelas
                    </span>
                    <select
                      name="enrollmentId"
                      required
                      className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs"
                    >
                      <option value="">Pilih siswa</option>
                      {workspace.cutoverEnrollments.map((opt) => (
                        <option key={opt.enrollmentId} value={opt.enrollmentId}>
                          {opt.studentName} ·{" "}
                          {opt.classGroupName ?? opt.programName}
                          {opt.hasOpeningBill && opt.openingAmount
                            ? ` (saldo awal: ${formatRupiah(opt.openingAmount)})`
                            : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs">
                      <span className="mb-1 block font-medium text-[#3b404d]">
                        Bulan cutover
                      </span>
                      <input
                        name="cutoverMonth"
                        type="month"
                        defaultValue={workspace.selectedMonth}
                        required
                        className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                      />
                    </label>
                    <label className="block text-xs">
                      <span className="mb-1 block font-medium text-[#3b404d]">
                        Nominal tunggakan awal (Rp)
                      </span>
                      <input
                        name="amount"
                        type="number"
                        min="1"
                        max="1000000000"
                        step="1"
                        required
                        placeholder="Contoh: 450000"
                        className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                      />
                    </label>
                  </div>
                  <label className="block text-xs">
                    <span className="mb-1 block font-medium text-[#3b404d]">
                      Catatan (opsional)
                    </span>
                    <input
                      name="reason"
                      placeholder="Contoh: tunggakan sebelum cutover sistem"
                      className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                    />
                  </label>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setModal(null)}
                      className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 text-xs font-medium text-[#505563]"
                    >
                      Tutup
                    </button>
                    <button
                      type="submit"
                      disabled={openingBillPending}
                      className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-60"
                    >
                      {openingBillPending
                        ? "Menyimpan…"
                        : "Simpan tagihan saldo awal"}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
