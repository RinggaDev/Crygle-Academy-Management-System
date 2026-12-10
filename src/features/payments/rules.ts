import { isValidRupiah } from "@/lib/money";
import type { EnrollmentStatus } from "@/features/students/constants";
import type { BillStatus } from "./constants";

const MAX_RUPIAH = 1_000_000_000;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const dt = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) {
    return false;
  }
  return dt.toISOString().slice(0, 10) === value;
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export {
  BILL_STATUS_FILTERS,
  BILL_STATUS_LABELS,
  BILL_TYPE_FILTERS,
  PAYMENT_METHODS,
  type BillStatus,
  type BillTypeFilter,
  type PaymentMethod,
} from "./constants";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MONTH_INPUT_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const INVOICE_NUMBER_REGEX = /^INV-[0-9]{6}-[A-Z0-9]{8}$/;

export function parsePositiveWholeRupiah(raw: unknown): number | null {
  if (raw === "" || raw === null || raw === undefined) {
    return null;
  }
  const parsed =
    typeof raw === "number"
      ? raw
      : /^-?\d+$/.test(String(raw).trim())
        ? Number(String(raw).trim())
        : Number.NaN;

  if (!Number.isSafeInteger(parsed) || parsed < 1 || !isValidRupiah(parsed)) {
    return null;
  }
  return parsed;
}

export function parseNonNegativeWholeRupiah(raw: unknown): number | null {
  if (raw === "" || raw === null || raw === undefined) {
    return null;
  }
  const parsed =
    typeof raw === "number"
      ? raw
      : /^-?\d+$/.test(String(raw).trim())
        ? Number(String(raw).trim())
        : Number.NaN;

  if (!Number.isSafeInteger(parsed) || !isValidRupiah(parsed)) {
    return null;
  }
  return parsed;
}

export function monthInputToDate(monthInput: string): string | null {
  const trimmed = String(monthInput ?? "").trim();
  if (!MONTH_INPUT_REGEX.test(trimmed)) {
    return null;
  }
  return `${trimmed}-01`;
}

export function jakartaMonthFromTimestamp(isoTimestamp: string): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) {
    throw new Error("Waktu tidak valid.");
  }
  return dt
    .toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" })
    .slice(0, 7);
}

export function jakartaTodayFromTimestamp(isoTimestamp: string): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) {
    throw new Error("Waktu tidak valid.");
  }
  return dt.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

export function isMonthLocked(
  targetMonth: string, // YYYY-MM or YYYY-MM-DD
  nowIso: string,
  reopenedMonths: readonly string[] = []
): boolean {
  const ym = String(targetMonth ?? "").trim().slice(0, 7);
  if (!MONTH_INPUT_REGEX.test(ym)) {
    return false;
  }
  const currentJakartaMonth = jakartaMonthFromTimestamp(nowIso);
  if (ym >= currentJakartaMonth) {
    return false;
  }
  const normalizedReopened = new Set(
    reopenedMonths.map((m) => String(m ?? "").trim().slice(0, 7))
  );
  return !normalizedReopened.has(ym);
}

export function defaultDueDateForMonth(monthInput: string): string {
  const ym = String(monthInput ?? "").trim().slice(0, 7);
  if (!MONTH_INPUT_REGEX.test(ym)) {
    throw new Error("Bulan tagihan tidak valid.");
  }
  return `${ym}-28`;
}

export function buildInvoiceNumber(
  monthInput: string,
  enrollmentId: string,
  isOpening = false
): string {
  const ym = String(monthInput ?? "").trim().slice(0, 7);
  if (!MONTH_INPUT_REGEX.test(ym)) {
    throw new Error("Bulan tagihan tidak valid.");
  }
  const compact = ym.replace("-", "");
  const cleanUuid = String(enrollmentId ?? "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();
  const suffix = isOpening
    ? `OP${cleanUuid.slice(0, 6).padEnd(6, "0")}`
    : cleanUuid.slice(0, 8).padEnd(8, "0");
  return `INV-${compact}-${suffix}`;
}

export function isValidInvoiceNumber(value: string): boolean {
  return INVOICE_NUMBER_REGEX.test(String(value ?? "").trim());
}

export function isEnrollmentEligibleForMonthlyBill(
  enrollment: {
    status: EnrollmentStatus;
    classGroupId: string | null;
    monthlyFee: number;
    startMonth: string; // YYYY-MM or YYYY-MM-DD
  },
  targetMonth: string // YYYY-MM or YYYY-MM-DD
): boolean {
  const startYm = String(enrollment.startMonth ?? "").trim().slice(0, 7);
  const targetYm = String(targetMonth ?? "").trim().slice(0, 7);
  if (!MONTH_INPUT_REGEX.test(startYm) || !MONTH_INPUT_REGEX.test(targetYm)) {
    return false;
  }

  return (
    enrollment.status === "active" &&
    Boolean(enrollment.classGroupId) &&
    Number.isSafeInteger(enrollment.monthlyFee) &&
    enrollment.monthlyFee > 0 &&
    startYm <= targetYm
  );
}

export function deriveBillStatus(
  amount: number,
  paidAmount: number
): BillStatus {
  if (paidAmount >= amount) {
    return "paid";
  }
  if (paidAmount > 0) {
    return "partial";
  }
  return "unpaid";
}

export function validateRecordPaymentInput(
  raw: {
    billId: unknown;
    amount: unknown;
    paidOn: unknown;
    method?: unknown;
    note?: unknown;
    requestId: unknown;
  },
  context?: {
    remainingBalance?: number;
    nowIso?: string;
    reopenedMonths?: readonly string[];
  }
):
  | {
      ok: true;
      data: {
        billId: string;
        amount: number;
        paidOn: string;
        method: string | null;
        note: string | null;
        requestId: string;
      };
    }
  | { ok: false; error: string } {
  const billId = String(raw.billId ?? "").trim();
  if (!UUID_REGEX.test(billId)) {
    return { ok: false, error: "ID tagihan tidak valid." };
  }

  const requestId = String(raw.requestId ?? "").trim();
  if (!UUID_REGEX.test(requestId)) {
    return { ok: false, error: "Request ID pembayaran tidak valid." };
  }

  const amount = parsePositiveWholeRupiah(raw.amount);
  if (amount === null) {
    return {
      ok: false,
      error:
        "Jumlah pembayaran harus berupa rupiah bulat lebih dari 0 (maksimal Rp 1.000.000.000).",
    };
  }

  const paidOn = String(raw.paidOn ?? "").trim();
  if (!isValidIsoDate(paidOn)) {
    return { ok: false, error: "Tanggal pembayaran tidak valid." };
  }

  if (
    context?.nowIso &&
    isMonthLocked(paidOn.slice(0, 7), context.nowIso, context.reopenedMonths)
  ) {
    return {
      ok: false,
      error: `Bulan ${paidOn.slice(0, 7)} sudah dikunci. Hubungi Founder untuk membuka kembali bulan tersebut.`,
    };
  }

  if (
    typeof context?.remainingBalance === "number" &&
    amount > context.remainingBalance
  ) {
    return {
      ok: false,
      error: "Nominal pembayaran melebihi sisa tagihan.",
    };
  }

  const method = String(raw.method ?? "").trim() || null;
  const note = String(raw.note ?? "").trim() || null;

  return {
    ok: true,
    data: { billId, amount, paidOn, method, note, requestId },
  };
}

export function validateVoidPaymentInput(raw: {
  paymentId: unknown;
  reason: unknown;
}):
  | { ok: true; data: { paymentId: string; reason: string } }
  | { ok: false; error: string } {
  const paymentId = String(raw.paymentId ?? "").trim();
  if (!UUID_REGEX.test(paymentId)) {
    return { ok: false, error: "ID transaksi pembayaran tidak valid." };
  }

  const reason = String(raw.reason ?? "").trim();
  if (!reason) {
    return { ok: false, error: "Alasan koreksi pembayaran wajib diisi." };
  }
  if (reason.length > 500) {
    return { ok: false, error: "Alasan koreksi maksimal 500 karakter." };
  }

  return { ok: true, data: { paymentId, reason } };
}

export function validateChangeBillAmountInput(
  raw: {
    billId: unknown;
    newAmount: unknown;
    reason: unknown;
    updateMonthlyFee?: unknown;
  },
  context?: {
    paidAmount?: number;
    billMonth?: string;
    nowIso?: string;
    reopenedMonths?: readonly string[];
  }
):
  | {
      ok: true;
      data: {
        billId: string;
        newAmount: number;
        reason: string;
        updateMonthlyFee: boolean;
      };
    }
  | { ok: false; error: string } {
  const billId = String(raw.billId ?? "").trim();
  if (!UUID_REGEX.test(billId)) {
    return { ok: false, error: "ID tagihan tidak valid." };
  }

  const newAmount = parsePositiveWholeRupiah(raw.newAmount);
  if (newAmount === null) {
    return {
      ok: false,
      error:
        "Nominal tagihan baru harus berupa rupiah bulat lebih dari 0 (maksimal Rp 1.000.000.000).",
    };
  }

  const reason = String(raw.reason ?? "").trim();
  if (!reason) {
    return { ok: false, error: "Isi alasan perubahan nominal tagihan." };
  }
  if (reason.length > 500) {
    return { ok: false, error: "Alasan perubahan maksimal 500 karakter." };
  }

  if (
    context?.billMonth &&
    context.nowIso &&
    isMonthLocked(context.billMonth, context.nowIso, context.reopenedMonths)
  ) {
    return {
      ok: false,
      error: `Bulan tagihan ${context.billMonth.slice(0, 7)} sudah dikunci.`,
    };
  }

  if (
    typeof context?.paidAmount === "number" &&
    newAmount < context.paidAmount
  ) {
    return {
      ok: false,
      error: `Nominal tagihan tidak boleh lebih kecil dari pembayaran yang sudah tercatat (${formatRupiah(context.paidAmount)}).`,
    };
  }

  const updateMonthlyFee =
    raw.updateMonthlyFee === true ||
    raw.updateMonthlyFee === "true" ||
    raw.updateMonthlyFee === "on";

  return {
    ok: true,
    data: { billId, newAmount, reason, updateMonthlyFee },
  };
}

export function validatePaymentWindowInput(raw: {
  classGroupId: unknown;
  month: unknown;
  windowStart: unknown;
  windowEnd: unknown;
}):
  | {
      ok: true;
      data: {
        classGroupId: string;
        month: string;
        monthDate: string;
        windowStart: string;
        windowEnd: string;
      };
    }
  | { ok: false; error: string } {
  const classGroupId = String(raw.classGroupId ?? "").trim();
  if (!UUID_REGEX.test(classGroupId)) {
    return {
      ok: false,
      error: "Pilih kelompok kelas untuk jadwal pembayaran.",
    };
  }

  const month = String(raw.month ?? "").trim().slice(0, 7);
  const monthDate = monthInputToDate(month);
  if (!monthDate) {
    return { ok: false, error: "Bulan tagihan wajib berformat YYYY-MM." };
  }

  const windowStart = String(raw.windowStart ?? "").trim();
  const windowEnd = String(raw.windowEnd ?? "").trim();
  if (!isValidIsoDate(windowStart) || !isValidIsoDate(windowEnd)) {
    return {
      ok: false,
      error: "Tanggal mulai dan akhir jadwal pembayaran tidak valid.",
    };
  }

  if (windowStart > windowEnd) {
    return {
      ok: false,
      error:
        "Tanggal akhir pembayaran harus sama atau setelah tanggal mulai.",
    };
  }

  return {
    ok: true,
    data: { classGroupId, month, monthDate, windowStart, windowEnd },
  };
}

export function validateOpeningBalanceInput(raw: {
  effectiveMonth: unknown;
  openingCash: unknown;
}):
  | {
      ok: true;
      data: {
        effectiveMonth: string;
        effectiveMonthDate: string;
        openingCash: number;
      };
    }
  | { ok: false; error: string } {
  const effectiveMonth = String(raw.effectiveMonth ?? "").trim().slice(0, 7);
  const effectiveMonthDate = monthInputToDate(effectiveMonth);
  if (!effectiveMonthDate) {
    return { ok: false, error: "Bulan efektif cutover wajib berformat YYYY-MM." };
  }

  const openingCash = parseNonNegativeWholeRupiah(raw.openingCash);
  if (openingCash === null) {
    return {
      ok: false,
      error:
        "Saldo kas awal harus berupa rupiah bulat dari 0 sampai Rp 1.000.000.000.",
    };
  }

  return {
    ok: true,
    data: { effectiveMonth, effectiveMonthDate, openingCash },
  };
}

export function validateOpeningBillInput(raw: {
  enrollmentId: unknown;
  cutoverMonth: unknown;
  amount: unknown;
  dueDate?: unknown;
  reason?: unknown;
}):
  | {
      ok: true;
      data: {
        enrollmentId: string;
        cutoverMonth: string;
        cutoverMonthDate: string;
        amount: number;
        dueDate: string;
        reason: string | null;
      };
    }
  | { ok: false; error: string } {
  const enrollmentId = String(raw.enrollmentId ?? "").trim();
  if (!UUID_REGEX.test(enrollmentId)) {
    return { ok: false, error: "Pilih siswa/keikutsertaan terlebih dahulu." };
  }

  const cutoverMonth = String(raw.cutoverMonth ?? "").trim().slice(0, 7);
  const cutoverMonthDate = monthInputToDate(cutoverMonth);
  if (!cutoverMonthDate) {
    return { ok: false, error: "Bulan cutover wajib berformat YYYY-MM." };
  }

  const amount = parsePositiveWholeRupiah(raw.amount);
  if (amount === null) {
    return {
      ok: false,
      error:
        "Nominal saldo awal harus berupa rupiah bulat lebih dari 0 (maksimal Rp 1.000.000.000).",
    };
  }

  const rawDue = String(raw.dueDate ?? "").trim();
  const dueDate = rawDue || defaultDueDateForMonth(cutoverMonth);
  if (!isValidIsoDate(dueDate)) {
    return { ok: false, error: "Tanggal jatuh tempo tidak valid." };
  }

  const reason = String(raw.reason ?? "").trim() || null;

  return {
    ok: true,
    data: {
      enrollmentId,
      cutoverMonth,
      cutoverMonthDate,
      amount,
      dueDate,
      reason,
    },
  };
}

export function checkOpeningBillsReconciliation(
  openingBills: readonly { amount: number }[],
  expectedTotal: number
): {
  count: number;
  total: number;
  expectedTotal: number;
  difference: number;
  isMatched: boolean;
} {
  const total = openingBills.reduce((sum, b) => sum + b.amount, 0);
  const difference = total - expectedTotal;
  return {
    count: openingBills.length,
    total,
    expectedTotal,
    difference,
    isMatched: difference === 0,
  };
}

// =========================================================================
// Indonesian Labels, Terbilang, Invoice Eligibility & WhatsApp (PAY-12, PAY-13, T5-4, T5-5)
// =========================================================================

export function formatPeriodLabel(month: string): string {
  const ym = String(month ?? "").trim().slice(0, 7);
  if (!MONTH_INPUT_REGEX.test(ym)) return month;
  return new Date(`${ym}-01T12:00:00Z`).toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

export function formatDateLabel(date: string): string {
  const clean = String(date ?? "").trim().slice(0, 10);
  if (!isValidIsoDate(clean)) return date;
  return new Date(`${clean}T12:00:00Z`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

export function formatWibDateTimeLabel(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) {
    return "Waktu pencatatan tidak tersedia";
  }
  const datePart = dt.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
  const timePart = dt
    .toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
      timeZone: "Asia/Jakarta",
    })
    .replaceAll(".", ":");
  return `${datePart} pukul ${timePart} WIB`;
}

export function resolveDefaultPaymentWindow(bill: {
  month: string;
  dueDate?: string | null;
  paymentStart?: string | null;
  paymentEnd?: string | null;
}): { start: string; end: string } {
  if (bill.paymentStart && bill.paymentEnd) {
    return {
      start: bill.paymentStart.slice(0, 10),
      end: bill.paymentEnd.slice(0, 10),
    };
  }
  const due =
    bill.dueDate && isValidIsoDate(bill.dueDate.slice(0, 10))
      ? bill.dueDate.slice(0, 10)
      : null;
  const ym = due ? due.slice(0, 7) : bill.month.slice(0, 7);
  const day = due ? Number(due.slice(8, 10)) : 28;
  const lastDay = new Date(
    Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)
  ).getUTCDate();
  return {
    start: `${ym}-${String(Math.min(day, lastDay)).padStart(2, "0")}`,
    end: `${ym}-${String(Math.min(day + 2, lastDay)).padStart(2, "0")}`,
  };
}

export function formatWindowLabel(start: string, end: string): string {
  if (start === end) return formatDateLabel(start);
  if (start.slice(0, 7) === end.slice(0, 7)) {
    return `${Number(start.slice(8, 10))}–${formatDateLabel(end)}`;
  }
  return `${formatDateLabel(start)}–${formatDateLabel(end)}`;
}

export function terbilang(n: number): string {
  const words = [
    "",
    "Satu",
    "Dua",
    "Tiga",
    "Empat",
    "Lima",
    "Enam",
    "Tujuh",
    "Delapan",
    "Sembilan",
    "Sepuluh",
    "Sebelas",
  ];
  if (!Number.isSafeInteger(n) || n < 0 || n > MAX_RUPIAH) {
    throw new Error("Nominal terbilang tidak valid.");
  }

  const convert = (v: number): string => {
    if (v < 12) return words[v];
    if (v < 20) return `${convert(v - 10)} Belas`;
    if (v < 100) return `${convert(Math.floor(v / 10))} Puluh ${convert(v % 10)}`;
    if (v < 200) return `Seratus ${convert(v - 100)}`;
    if (v < 1000) return `${convert(Math.floor(v / 100))} Ratus ${convert(v % 100)}`;
    if (v < 2000) return `Seribu ${convert(v - 1000)}`;
    if (v < 1_000_000) {
      return `${convert(Math.floor(v / 1000))} Ribu ${convert(v % 1000)}`;
    }
    if (v < 1_000_000_000) {
      return `${convert(Math.floor(v / 1_000_000))} Juta ${convert(v % 1_000_000)}`;
    }
    return `${convert(Math.floor(v / 1_000_000_000))} Miliar ${convert(
      v % 1_000_000_000
    )}`;
  };

  return `${n === 0 ? "Nol" : convert(n).replace(/\s+/g, " ").trim()} Rupiah`;
}

export interface AcademyInvoiceSettings {
  name: string;
  address: string;
  phone: string;
  email: string;
  bank: string;
  founder: string;
  founderRole: string;
}

export interface InvoiceModel {
  billId: string;
  invoiceNumber: string;
  studentName: string;
  guardianName: string;
  programLabel: string;
  description: string;
  periodLabel: string;
  issuedLabel: string;
  settledLabel: string;
  settledAt: string | null;
  paymentDateLabel: string;
  methodsLabel: string;
  amount: number;
  amountLabel: string;
  words: string;
  company: AcademyInvoiceSettings;
}

export function buildInvoiceModel(input: {
  billId: string;
  invoiceNumber: string;
  studentName: string;
  guardianName: string;
  programName: string;
  classGroupName: string | null;
  month: string;
  amount: number;
  paidAmount: number;
  isOpening: boolean;
  createdAt: string;
  settledAt: string | null;
  paymentDates: readonly string[];
  paymentMethods: readonly (string | null)[];
  settings: Partial<AcademyInvoiceSettings> & { courseName?: string | null };
}): InvoiceModel {
  if (input.paidAmount < input.amount) {
    throw new Error(
      "Invoice lunas hanya tersedia untuk tagihan yang sudah lunas."
    );
  }

  const groupLabel = input.classGroupName || input.programName;
  const sortedDates = [...input.paymentDates].filter(Boolean).sort();
  const lastDate = sortedDates[sortedDates.length - 1];
  const methods = Array.from(
    new Set(
      input.paymentMethods
        .map((m) => String(m ?? "").trim())
        .filter(Boolean)
    )
  );

  const company: AcademyInvoiceSettings = {
    name: input.settings.name || input.settings.courseName || "Crygle Academy",
    address:
      input.settings.address ||
      "Jl. Cipta Karya, Sidomulyo Bar., Kec. Tampan, Kota Pekanbaru, Riau",
    phone: input.settings.phone || "085283812211",
    email: input.settings.email || "crygleacademy@gmail.com",
    bank:
      input.settings.bank ||
      "Bank: Bank Jago Syariah\nNo. Rekening: 500649640047",
    founder: input.settings.founder || "Founder Crygle Academy",
    founderRole: input.settings.founderRole || "Founder Crygle Academy",
  };

  return {
    billId: input.billId,
    invoiceNumber: input.invoiceNumber,
    studentName: input.studentName,
    guardianName: input.guardianName || "Wali siswa",
    programLabel: input.isOpening
      ? `${groupLabel} (Saldo awal)`
      : `${groupLabel} (Bulanan)`,
    description: input.isOpening
      ? `Saldo awal tagihan — ${groupLabel}`
      : `Les IT Bulanan — ${groupLabel}`,
    periodLabel: formatPeriodLabel(input.month),
    issuedLabel: input.createdAt
      ? formatDateLabel(input.createdAt.slice(0, 10))
      : "Tidak tercatat",
    settledLabel: input.settledAt
      ? formatWibDateTimeLabel(input.settledAt)
      : "Waktu pencatatan tidak tersedia",
    settledAt: input.settledAt,
    paymentDateLabel: lastDate
      ? formatDateLabel(lastDate)
      : "Tanggal pembayaran tidak tercatat",
    methodsLabel: methods.length > 0 ? methods.join(", ") : "Transfer",
    amount: input.amount,
    amountLabel: formatRupiah(input.amount),
    words: terbilang(input.amount),
    company,
  };
}

/**
 * SPEC section 3:
 * Keep digits, leading 0 becomes 62, 62 stays, 8 gets 62 in front.
 * Returns "" if invalid (<10 or >15 digits after normalization).
 */
export function normalizeWhatsAppNumber(raw: unknown): string {
  let digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith("8")) {
    digits = `62${digits}`;
  }
  return /^[1-9]\d{9,14}$/.test(digits) ? digits : "";
}

export function buildReminderMessage(input: {
  invoiceNumber: string;
  studentName: string;
  month: string;
  amount: number;
  paidAmount: number;
  dueDate?: string | null;
  paymentStart?: string | null;
  paymentEnd?: string | null;
}): string {
  const win = resolveDefaultPaymentWindow({
    month: input.month,
    dueDate: input.dueDate,
    paymentStart: input.paymentStart,
    paymentEnd: input.paymentEnd,
  });
  const outstanding = Math.max(0, input.amount - input.paidAmount);

  return `PENGUMUMAN ADMINISTRASI

Bismillah,

Abu dan Ummu yang semoga senantiasa dirahmati Allah Subhanahu wa Ta'ala.

Izin menginformasikan bahwa administrasi pembelajaran ananda ${input.studentName} untuk bulan ${formatPeriodLabel(input.month)} (${input.invoiceNumber}) sudah dapat dilakukan.

Sisa administrasi yang perlu dibayarkan adalah ${formatRupiah(outstanding)}.${
    input.paidAmount > 0 ? " Pembayaran sebelumnya sudah kami catat." : ""
  }

Pembayaran administrasi dapat dilakukan pada tanggal ${formatWindowLabel(win.start, win.end)}.

Setelah melakukan pembayaran, mohon Abu dan Ummu melakukan konfirmasi melalui chat pribadi ana. InsyaAllah pembayaran akan langsung didata.

Apabila terdapat kendala dalam pembayaran, Abu dan Ummu dapat menghubungi ana melalui chat pribadi.

Jazakumullahu khairan atas perhatian, kepercayaan, dan kerja sama Abu serta Ummu dalam mendukung proses pembelajaran ananda.

Semoga Allah Subhanahu wa Ta'ala senantiasa memberikan keberkahan pada rezeki, keluarga, dan ilmu yang dipelajari ananda. Allahumma Aamiin.

Syukron,
Barakallahu fiikum.
Crygle Academy`;
}

export function buildInvoiceMessage(input: {
  invoiceNumber: string;
  studentName: string;
  month: string;
  amount: number;
}): string {
  return `Bismillah,

Abu dan Ummu yang semoga senantiasa dirahmati Allah Subhanahu wa Ta'ala.

Alhamdulillah, pembayaran administrasi ananda ${input.studentName} untuk bulan ${formatPeriodLabel(input.month)} sebesar ${formatRupiah(input.amount)} sudah kami catat LUNAS.

Berikut PDF invoice pembayaran ${input.invoiceNumber} sebagai bukti pembayaran.

Jazakumullahu khairan atas perhatian dan kepercayaannya.
Barakallahu fiikum.
Crygle Academy`;
}

export function buildWhatsappUrl(phone: string, message: string): string {
  const normalized = normalizeWhatsAppNumber(phone);
  if (!normalized || !String(message ?? "").trim()) {
    return "";
  }
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
