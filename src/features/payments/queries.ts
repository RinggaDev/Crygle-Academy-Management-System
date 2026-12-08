import { requirePagePermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  ClassGroupOption,
  ProgramOption,
} from "@/features/admissions/queries";
import {
  buildInvoiceModel,
  isMonthLocked,
  jakartaMonthFromTimestamp,
  jakartaTodayFromTimestamp,
  type AcademyInvoiceSettings,
  type BillStatus,
  type BillTypeFilter,
  type InvoiceModel,
} from "./rules";

export type { BillStatus, BillTypeFilter, ClassGroupOption, InvoiceModel, ProgramOption };

export interface PaymentHistoryEntry {
  id: string;
  billId: string;
  amount: number;
  paidOn: string;
  method: string | null;
  note: string | null;
  requestId: string;
  createdAt: string;
  voidedAt: string | null;
  voidReason: string | null;
}

export interface BillAmountChangeEntry {
  id: string;
  billId: string;
  oldAmount: number;
  newAmount: number;
  reason: string;
  changedAt: string;
}

export interface BillDirectoryRow {
  billId: string;
  enrollmentId: string;
  studentId: string;
  studentName: string;
  guardianName: string;
  phone: string;
  programId: string;
  programName: string;
  classGroupId: string | null;
  classGroupName: string | null;
  mentorName: string | null;
  enrollmentMonthlyFee: number;
  month: string; // YYYY-MM
  amount: number;
  paidAmount: number;
  balance: number;
  billStatus: BillStatus;
  confirmedPaymentCount: number;
  voidedPaymentCount: number;
  isOpening: boolean;
  invoiceNumber: string;
  dueDate: string;
  paymentStart: string | null;
  paymentEnd: string | null;
  settledAt: string | null;
  createdAt: string;
  payments: PaymentHistoryEntry[];
  amountChanges: BillAmountChangeEntry[];
}

export interface PaymentWindowRow {
  classGroupId: string;
  classGroupName: string;
  mentorName: string | null;
  month: string; // YYYY-MM
  windowStart: string;
  windowEnd: string;
}

export interface OpeningBalanceInfo {
  effectiveMonth: string; // YYYY-MM
  openingCash: number;
  updatedAt: string;
}

export interface CutoverEnrollmentOption {
  enrollmentId: string;
  studentName: string;
  classGroupName: string | null;
  programName: string;
  status: string;
  hasOpeningBill: boolean;
  openingAmount: number | null;
}

export interface PaymentsWorkspaceData {
  today: string;
  currentMonth: string;
  selectedMonth: string;
  isSelectedMonthLocked: boolean;
  reopenedMonths: string[];
  stats: {
    totalBilled: number;
    totalPaidOnMonthBills: number;
    totalUnpaid: number;
    cashReceivedInMonth: number;
    billCount: number;
    unpaidOrPartialCount: number;
  };
  rows: BillDirectoryRow[];
  paymentWindows: PaymentWindowRow[];
  classGroups: ClassGroupOption[];
  openingBalance: OpeningBalanceInfo | null;
  cutoverEnrollments: CutoverEnrollmentOption[];
  academySettings: AcademyInvoiceSettings;
  pagination: {
    page: number;
    pageSize: number;
    totalFiltered: number;
    totalPages: number;
  };
}

interface RawBillBalanceRow {
  bill_id: string;
  enrollment_id: string;
  student_id: string;
  student_name: string;
  guardian_name: string;
  phone: string;
  program_id: string;
  program_name: string;
  class_group_id: string | null;
  class_group_name: string | null;
  mentor_id: string | null;
  mentor_name: string | null;
  enrollment_monthly_fee: number | string;
  month: string;
  amount: number | string;
  paid_amount: number | string;
  balance: number | string;
  bill_status: BillStatus;
  confirmed_payment_count?: number;
  active_payments_count: number;
  voided_payments_count: number;
  is_opening: boolean;
  invoice_number: string;
  due_date: string;
  payment_start: string | null;
  payment_end: string | null;
  settled_at: string | null;
  created_at: string;
}

interface RawPaymentRow {
  id: string;
  bill_id: string;
  amount: number | string;
  paid_on: string;
  method: string | null;
  note: string | null;
  request_id: string;
  created_at: string;
  voided_at: string | null;
  void_reason: string | null;
}

interface RawBillAmountChangeRow {
  id: string;
  bill_id: string;
  old_amount: number | string;
  new_amount: number | string;
  reason: string;
  changed_at: string;
}

interface RawPaymentWindowRow {
  class_group_id: string;
  month: string;
  window_start: string;
  window_end: string;
}

interface RawAppSettingsRow {
  course_name: string;
  address: string | null;
  bank: string | null;
  phone: string | null;
  email: string | null;
  founder_name: string | null;
  founder_role: string | null;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MONTH_INPUT_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

const BILL_BALANCE_COLUMNS =
  "bill_id, enrollment_id, student_id, student_name, guardian_name, phone, program_id, program_name, class_group_id, class_group_name, mentor_id, mentor_name, enrollment_monthly_fee, month, amount, paid_amount, balance, bill_status, active_payments_count, voided_payments_count, is_opening, invoice_number, due_date, payment_start, payment_end, settled_at, created_at";

function nextMonthStart(ym: string): string {
  const year = Number(ym.slice(0, 4));
  const month = Number(ym.slice(5, 7));
  const next = new Date(Date.UTC(year, month, 1));
  return next.toISOString().slice(0, 10);
}

function toAcademySettings(
  row: RawAppSettingsRow | null | undefined
): AcademyInvoiceSettings {
  return {
    name: row?.course_name || "Crygle Academy",
    address:
      row?.address ||
      "Jl. Cipta Karya, Sidomulyo Bar., Kec. Tampan, Kota Pekanbaru, Riau",
    phone: row?.phone || "085283812211",
    email: row?.email || "crygleacademy@gmail.com",
    bank:
      row?.bank || "Bank: Bank Jago Syariah\nNo. Rekening: 500649640047",
    founder: row?.founder_name || "Founder Crygle Academy",
    founderRole: row?.founder_role || "Founder Crygle Academy",
  };
}

export async function listPaymentsWorkspace(params: {
  month?: string;
  classGroupId?: string;
  status?: string;
  billType?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaymentsWorkspaceData> {
  await requirePagePermission("payments:record");

  const supabase = await createSupabaseServerClient();
  const nowIso = new Date().toISOString();
  const today = jakartaTodayFromTimestamp(nowIso);
  const currentMonth = jakartaMonthFromTimestamp(nowIso);

  const selectedMonth =
    params.month && MONTH_INPUT_REGEX.test(params.month.trim())
      ? params.month.trim()
      : currentMonth;
  const selectedMonthDate = `${selectedMonth}-01`;
  const monthEndExclusive = nextMonthStart(selectedMonth);

  const pageSize = Math.max(1, Math.min(50, params.pageSize ?? 20));
  const requestedPage = Math.max(1, params.page ?? 1);
  const offset = (requestedPage - 1) * pageSize;

  let billsQuery = supabase
    .from("bill_balances")
    .select(BILL_BALANCE_COLUMNS, { count: "exact" })
    .eq("month", selectedMonthDate);

  if (params.classGroupId && UUID_REGEX.test(params.classGroupId)) {
    billsQuery = billsQuery.eq("class_group_id", params.classGroupId);
  }

  if (
    params.status === "unpaid" ||
    params.status === "partial" ||
    params.status === "paid"
  ) {
    billsQuery = billsQuery.eq("bill_status", params.status);
  }

  if (params.billType === "regular") {
    billsQuery = billsQuery.eq("is_opening", false);
  } else if (params.billType === "opening") {
    billsQuery = billsQuery.eq("is_opening", true);
  }

  const rawSearch = String(params.q ?? "").trim();
  if (rawSearch) {
    const safeText = rawSearch.replace(/[%_,()]/g, " ").trim();
    if (safeText) {
      billsQuery = billsQuery.or(
        `student_name.ilike.%${safeText}%,invoice_number.ilike.%${safeText}%`
      );
    }
  }

  const [
    pagedBillsRes,
    monthStatsRes,
    monthCashRes,
    windowsRes,
    classGroupsRes,
    programsRes,
    mentorsRes,
    reopeningsRes,
    openingBalanceRes,
    cutoverEnrollmentsRes,
    existingOpeningBillsRes,
    settingsRes,
  ] = await Promise.all([
    billsQuery
      .order("is_opening", { ascending: false })
      .order("student_name", { ascending: true })
      .order("bill_id", { ascending: true })
      .range(offset, offset + pageSize - 1),
    supabase
      .from("bill_balances")
      .select("amount, paid_amount, balance, bill_status")
      .eq("month", selectedMonthDate),
    supabase
      .from("payments")
      .select("amount")
      .is("voided_at", null)
      .gte("paid_on", selectedMonthDate)
      .lt("paid_on", monthEndExclusive),
    supabase
      .from("payment_windows")
      .select("class_group_id, month, window_start, window_end")
      .eq("month", selectedMonthDate),
    supabase
      .from("class_groups")
      .select("id, name, program_id, mentor_id, whatsapp_group_url, is_active")
      .order("name", { ascending: true }),
    supabase.from("programs").select("id, name").order("name"),
    supabase
      .from("profiles")
      .select("id, full_name")
      .eq("role", "mentor")
      .eq("is_enabled", true),
    supabase
      .from("month_reopenings")
      .select("month")
      .is("closed_again_at", null),
    supabase
      .from("opening_balances")
      .select("effective_month, opening_cash, updated_at")
      .eq("id", 1)
      .maybeSingle<{
        effective_month: string;
        opening_cash: number | string;
        updated_at: string;
      }>(),
    supabase
      .from("student_enrollment_list")
      .select("enrollment_id, full_name, class_group_name, program_name, status")
      .in("status", ["active", "graduated", "stopped"])
      .order("full_name", { ascending: true })
      .limit(100),
    supabase
      .from("bills")
      .select("enrollment_id, amount")
      .eq("is_opening", true),
    supabase
      .from("app_settings")
      .select("course_name, address, bank, phone, email, founder_name, founder_role")
      .eq("id", 1)
      .maybeSingle<RawAppSettingsRow>(),
  ]);

  if (pagedBillsRes.error) {
    throw new Error(`Gagal memuat tagihan: ${pagedBillsRes.error.message}`);
  }
  if (monthStatsRes.error) {
    throw new Error(
      `Gagal memuat ringkasan tagihan: ${monthStatsRes.error.message}`
    );
  }
  if (monthCashRes.error) {
    throw new Error(
      `Gagal memuat penerimaan kas: ${monthCashRes.error.message}`
    );
  }

  const rawBills = (pagedBillsRes.data ?? []) as RawBillBalanceRow[];
  const totalFiltered = pagedBillsRes.count ?? rawBills.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const safePage = Math.min(totalPages, requestedPage);

  const visibleBillIds = rawBills.map((b) => b.bill_id);

  const paymentsMap = new Map<string, PaymentHistoryEntry[]>();
  const changesMap = new Map<string, BillAmountChangeEntry[]>();

  if (visibleBillIds.length > 0) {
    const [paymentsRes, changesRes] = await Promise.all([
      supabase
        .from("payments")
        .select(
          "id, bill_id, amount, paid_on, method, note, request_id, created_at, voided_at, void_reason"
        )
        .in("bill_id", visibleBillIds)
        .order("created_at", { ascending: false }),
      supabase
        .from("bill_amount_changes")
        .select("id, bill_id, old_amount, new_amount, reason, changed_at")
        .in("bill_id", visibleBillIds)
        .order("changed_at", { ascending: false }),
    ]);

    if (paymentsRes.error) {
      throw new Error(
        `Gagal memuat riwayat pembayaran: ${paymentsRes.error.message}`
      );
    }
    if (changesRes.error) {
      throw new Error(
        `Gagal memuat riwayat nominal tagihan: ${changesRes.error.message}`
      );
    }

    for (const p of (paymentsRes.data ?? []) as RawPaymentRow[]) {
      const list = paymentsMap.get(p.bill_id) ?? [];
      list.push({
        id: p.id,
        billId: p.bill_id,
        amount: Number(p.amount),
        paidOn: p.paid_on,
        method: p.method,
        note: p.note,
        requestId: p.request_id,
        createdAt: p.created_at,
        voidedAt: p.voided_at,
        voidReason: p.void_reason,
      });
      paymentsMap.set(p.bill_id, list);
    }

    for (const c of (changesRes.data ?? []) as RawBillAmountChangeRow[]) {
      const list = changesMap.get(c.bill_id) ?? [];
      list.push({
        id: c.id,
        billId: c.bill_id,
        oldAmount: Number(c.old_amount),
        newAmount: Number(c.new_amount),
        reason: c.reason,
        changedAt: c.changed_at,
      });
      changesMap.set(c.bill_id, list);
    }
  }

  const programNameById = new Map(
    ((programsRes.data ?? []) as { id: string; name: string }[]).map((p) => [
      p.id,
      p.name,
    ])
  );
  const mentorNameById = new Map(
    ((mentorsRes.data ?? []) as { id: string; full_name: string }[]).map(
      (m) => [m.id, m.full_name]
    )
  );

  const classGroups: ClassGroupOption[] = (
    (classGroupsRes.data ?? []) as {
      id: string;
      name: string;
      program_id: string | null;
      mentor_id: string | null;
      whatsapp_group_url: string | null;
      is_active: boolean;
    }[]
  )
    .filter((cg) => cg.is_active)
    .map((cg) => ({
      id: cg.id,
      name: cg.name,
      programId: cg.program_id,
      programName: cg.program_id
        ? (programNameById.get(cg.program_id) ?? null)
        : null,
      mentorId: cg.mentor_id,
      mentorName: cg.mentor_id ? (mentorNameById.get(cg.mentor_id) ?? null) : null,
      whatsappGroupUrl: cg.whatsapp_group_url,
      isActive: cg.is_active,
    }));

  const groupMap = new Map(classGroups.map((cg) => [cg.id, cg]));

  const paymentWindows: PaymentWindowRow[] = (
    (windowsRes.data ?? []) as RawPaymentWindowRow[]
  ).map((w) => {
    const grp = groupMap.get(w.class_group_id);
    return {
      classGroupId: w.class_group_id,
      classGroupName: grp?.name ?? "Kelompok kelas",
      mentorName: grp?.mentorName ?? null,
      month: w.month.slice(0, 7),
      windowStart: w.window_start,
      windowEnd: w.window_end,
    };
  });

  const rows: BillDirectoryRow[] = rawBills.map((b) => ({
    billId: b.bill_id,
    enrollmentId: b.enrollment_id,
    studentId: b.student_id,
    studentName: b.student_name,
    guardianName: b.guardian_name,
    phone: b.phone,
    programId: b.program_id,
    programName: b.program_name,
    classGroupId: b.class_group_id,
    classGroupName: b.class_group_name,
    mentorName: b.mentor_name,
    enrollmentMonthlyFee: Number(b.enrollment_monthly_fee ?? 0),
    month: b.month.slice(0, 7),
    amount: Number(b.amount),
    paidAmount: Number(b.paid_amount ?? 0),
    balance: Number(b.balance ?? 0),
    billStatus: b.bill_status,
    confirmedPaymentCount: b.active_payments_count,
    voidedPaymentCount: b.voided_payments_count,
    isOpening: Boolean(b.is_opening),
    invoiceNumber: b.invoice_number,
    dueDate: b.due_date,
    paymentStart: b.payment_start,
    paymentEnd: b.payment_end,
    settledAt: b.settled_at,
    createdAt: b.created_at,
    payments: paymentsMap.get(b.bill_id) ?? [],
    amountChanges: changesMap.get(b.bill_id) ?? [],
  }));

  const statsRows = (monthStatsRes.data ?? []) as {
    amount: number | string;
    paid_amount: number | string;
    balance: number | string;
    bill_status: BillStatus;
  }[];

  const totalBilled = statsRows.reduce((s, r) => s + Number(r.amount), 0);
  const totalPaidOnMonthBills = statsRows.reduce(
    (s, r) => s + Number(r.paid_amount ?? 0),
    0
  );
  const totalUnpaid = statsRows.reduce(
    (s, r) => s + Math.max(0, Number(r.balance ?? 0)),
    0
  );
  const unpaidOrPartialCount = statsRows.filter(
    (r) => r.bill_status !== "paid"
  ).length;

  const cashReceivedInMonth = (
    (monthCashRes.data ?? []) as { amount: number | string }[]
  ).reduce((s, p) => s + Number(p.amount), 0);

  const reopenedMonths = (
    (reopeningsRes.data ?? []) as { month: string }[]
  ).map((r) => r.month.slice(0, 7));

  const openingBillByEnrollment = new Map<string, number>(
    (
      (existingOpeningBillsRes.data ?? []) as {
        enrollment_id: string;
        amount: number | string;
      }[]
    ).map((b) => [b.enrollment_id, Number(b.amount)])
  );

  const cutoverEnrollments: CutoverEnrollmentOption[] = (
    (cutoverEnrollmentsRes.data ?? []) as {
      enrollment_id: string;
      full_name: string;
      class_group_name: string | null;
      program_name: string;
      status: string;
    }[]
  ).map((e) => ({
    enrollmentId: e.enrollment_id,
    studentName: e.full_name,
    classGroupName: e.class_group_name,
    programName: e.program_name,
    status: e.status,
    hasOpeningBill: openingBillByEnrollment.has(e.enrollment_id),
    openingAmount: openingBillByEnrollment.get(e.enrollment_id) ?? null,
  }));

  const openingBalance: OpeningBalanceInfo | null = openingBalanceRes.data
    ? {
        effectiveMonth: openingBalanceRes.data.effective_month.slice(0, 7),
        openingCash: Number(openingBalanceRes.data.opening_cash),
        updatedAt: openingBalanceRes.data.updated_at,
      }
    : null;

  return {
    today,
    currentMonth,
    selectedMonth,
    isSelectedMonthLocked: isMonthLocked(selectedMonth, nowIso, reopenedMonths),
    reopenedMonths,
    stats: {
      totalBilled,
      totalPaidOnMonthBills,
      totalUnpaid,
      cashReceivedInMonth,
      billCount: statsRows.length,
      unpaidOrPartialCount,
    },
    rows,
    paymentWindows,
    classGroups,
    openingBalance,
    cutoverEnrollments,
    academySettings: toAcademySettings(settingsRes.data),
    pagination: {
      page: safePage,
      pageSize,
      totalFiltered,
      totalPages,
    },
  };
}

export async function getPaidInvoiceModelByBillId(
  billId: string
): Promise<
  | { ok: true; model: InvoiceModel }
  | { ok: false; status: 400 | 403 | 404 | 409; error: string }
> {
  if (!UUID_REGEX.test(String(billId ?? "").trim())) {
    return { ok: false, status: 400, error: "ID tagihan tidak valid." };
  }

  const supabase = await createSupabaseServerClient();

  const [billRes, paymentsRes, settingsRes] = await Promise.all([
    supabase
      .from("bill_balances")
      .select(BILL_BALANCE_COLUMNS)
      .eq("bill_id", billId)
      .maybeSingle<RawBillBalanceRow>(),
    supabase
      .from("payments")
      .select("paid_on, method")
      .eq("bill_id", billId)
      .is("voided_at", null)
      .order("paid_on", { ascending: true }),
    supabase
      .from("app_settings")
      .select("course_name, address, bank, phone, email, founder_name, founder_role")
      .eq("id", 1)
      .maybeSingle<RawAppSettingsRow>(),
  ]);

  if (billRes.error) {
    return { ok: false, status: 403, error: billRes.error.message };
  }
  if (!billRes.data) {
    return { ok: false, status: 404, error: "Tagihan tidak ditemukan." };
  }

  const bill = billRes.data;
  const amount = Number(bill.amount);
  const paidAmount = Number(bill.paid_amount ?? 0);

  if (paidAmount < amount || bill.bill_status !== "paid") {
    return {
      ok: false,
      status: 409,
      error: "Invoice PDF hanya tersedia setelah tagihan lunas.",
    };
  }

  const validPayments = (paymentsRes.data ?? []) as {
    paid_on: string;
    method: string | null;
  }[];

  const model = buildInvoiceModel({
    billId: bill.bill_id,
    invoiceNumber: bill.invoice_number,
    studentName: bill.student_name,
    guardianName: bill.guardian_name,
    programName: bill.program_name,
    classGroupName: bill.class_group_name,
    month: bill.month,
    amount,
    paidAmount,
    isOpening: Boolean(bill.is_opening),
    createdAt: bill.created_at,
    settledAt: bill.settled_at,
    paymentDates: validPayments.map((p) => p.paid_on),
    paymentMethods: validPayments.map((p) => p.method),
    settings: toAcademySettings(settingsRes.data),
  });

  return { ok: true, model };
}
