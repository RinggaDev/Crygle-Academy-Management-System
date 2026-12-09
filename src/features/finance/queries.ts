import { requirePagePermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  jakartaMonthFromTimestamp,
  jakartaTodayFromTimestamp,
} from "@/features/schedule/rules";
import {
  computeAllTimeSummary,
  computeMonthlySummary,
  isMonthLockedPure,
  type AllTimeSummaryNumbers,
  type FinanceBillInput,
  type FinanceExpenseInput,
  type FinancePaymentInput,
  type MonthlySummaryNumbers,
} from "./rules";

export interface ExpenseCategoryOption {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface ExpenseHistoryEntry {
  id: string;
  action: "edit" | "cancel" | "restore";
  reason: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  changedAt: string;
}

export interface ExpenseRow {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  amount: number;
  spentOn: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  history: ExpenseHistoryEntry[];
}

export interface FrozenMonthSummary {
  month: string;
  registrationsCount: number;
  billed: number;
  unpaid: number;
  received: number;
  expensesTotal: number;
  mentorHonor: number;
  netCash: number;
  openingCash: number;
  closingCash: number;
  pdfPath: string | null;
  xlsxPath: string | null;
  createdAt: string;
}

export interface FinanceWorkspaceData {
  today: string;
  currentMonth: string;
  selectedMonth: string;
  isMonthLocked: boolean;
  hasOpenReopening: boolean;
  categories: ExpenseCategoryOption[];
  expenses: ExpenseRow[];
  monthlySummary: MonthlySummaryNumbers;
  allTimeSummary: AllTimeSummaryNumbers;
  sixMonthSeries: {
    month: string;
    received: number;
    expensesTotal: number;
  }[];
  frozenSummary: FrozenMonthSummary | null;
  openingBalance: { effectiveMonth: string; openingCash: number } | null;
}

export interface ExportsWorkspaceData {
  currentMonth: string;
  selectedMonth: string;
  isPastMonth: boolean;
  frozenSummary: FrozenMonthSummary | null;
  liveSummary: MonthlySummaryNumbers;
  activeExpenseCount: number;
  confirmedPaymentCount: number;
  billCount: number;
  submittedJournalCount: number;
}

const MONTH_INPUT_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

function shiftMonthYm(ym: string, delta: number): string {
  const year = Number(ym.slice(0, 4));
  const month = Number(ym.slice(5, 7)) - 1;
  const dt = new Date(Date.UTC(year, month + delta, 1));
  return dt.toISOString().slice(0, 7);
}

async function fetchCoreFinanceData() {
  const supabase = await createSupabaseServerClient();
  const [
    catRes,
    expRes,
    histRes,
    billsRes,
    payRes,
    obRes,
    reopenRes,
    frozenRes,
  ] = await Promise.all([
    supabase
      .from("expense_categories")
      .select("id, name, is_default")
      .order("is_default", { ascending: false })
      .order("name", { ascending: true }),
    supabase
      .from("expenses")
      .select(
        "id, category_id, name, amount, spent_on, cancelled_at, cancel_reason, created_at"
      )
      .order("spent_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("expense_history")
      .select("id, expense_id, action, reason, before, after, changed_at")
      .order("changed_at", { ascending: false }),
    supabase.from("bill_balances").select("month, amount, balance"),
    supabase.from("payments").select("amount, paid_on, voided_at"),
    supabase
      .from("opening_balances")
      .select("effective_month, opening_cash")
      .eq("id", 1)
      .maybeSingle(),
    supabase
      .from("month_reopenings")
      .select("month")
      .is("closed_again_at", null),
    supabase.from("month_summaries").select("*"),
  ]);

  if (catRes.error) {
    throw new Error(`Gagal memuat kategori: ${catRes.error.message}`);
  }
  if (expRes.error) {
    throw new Error(`Gagal memuat pengeluaran: ${expRes.error.message}`);
  }
  if (billsRes.error) {
    throw new Error(`Gagal memuat tagihan: ${billsRes.error.message}`);
  }
  if (payRes.error) {
    throw new Error(`Gagal memuat pembayaran: ${payRes.error.message}`);
  }

  const categories: ExpenseCategoryOption[] = (
    (catRes.data ?? []) as { id: string; name: string; is_default: boolean }[]
  ).map((c) => ({
    id: c.id,
    name: c.name,
    isDefault: c.is_default,
  }));
  const catNameById = new Map(categories.map((c) => [c.id, c.name]));

  const histByExpense = new Map<string, ExpenseHistoryEntry[]>();
  for (const h of (histRes.data ?? []) as {
    id: string;
    expense_id: string;
    action: "edit" | "cancel" | "restore";
    reason: string;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
    changed_at: string;
  }[]) {
    const arr = histByExpense.get(h.expense_id) ?? [];
    arr.push({
      id: h.id,
      action: h.action,
      reason: h.reason,
      before: h.before,
      after: h.after,
      changedAt: h.changed_at,
    });
    histByExpense.set(h.expense_id, arr);
  }

  const allExpenses: ExpenseRow[] = (
    (expRes.data ?? []) as {
      id: string;
      category_id: string;
      name: string;
      amount: number;
      spent_on: string;
      cancelled_at: string | null;
      cancel_reason: string | null;
      created_at: string;
    }[]
  ).map((e) => ({
    id: e.id,
    name: e.name,
    categoryId: e.category_id,
    categoryName: catNameById.get(e.category_id) ?? "Lainnya",
    amount: Number(e.amount),
    spentOn: e.spent_on,
    cancelledAt: e.cancelled_at,
    cancelReason: e.cancel_reason,
    createdAt: e.created_at,
    history: histByExpense.get(e.id) ?? [],
  }));

  const bills: FinanceBillInput[] = (
    (billsRes.data ?? []) as { month: string; amount: number; balance: number }[]
  ).map((b) => ({
    month: b.month,
    amount: Number(b.amount),
    balance: Number(b.balance),
  }));

  const payments: FinancePaymentInput[] = (
    (payRes.data ?? []) as {
      amount: number;
      paid_on: string;
      voided_at: string | null;
    }[]
  ).map((p) => ({
    amount: Number(p.amount),
    paidOn: p.paid_on,
    voidedAt: p.voided_at,
  }));

  const expenseInputs: FinanceExpenseInput[] = allExpenses.map((e) => ({
    amount: e.amount,
    spentOn: e.spentOn,
    categoryName: e.categoryName,
    cancelledAt: e.cancelledAt,
  }));

  const openingBalance = obRes.data
    ? {
        effectiveMonth: String(obRes.data.effective_month),
        openingCash: Number(obRes.data.opening_cash),
      }
    : null;

  const reopenedMonths = (
    (reopenRes.data ?? []) as { month: string }[]
  ).map((r) => String(r.month).slice(0, 7));

  const frozenByMonth = new Map<string, FrozenMonthSummary>();
  for (const f of (frozenRes.data ?? []) as {
    month: string;
    registrations_count: number;
    billed: number;
    unpaid: number;
    received: number;
    expenses_total: number;
    mentor_honor: number;
    net_cash: number;
    opening_cash: number;
    closing_cash: number;
    pdf_path: string | null;
    xlsx_path: string | null;
    created_at: string;
  }[]) {
    const ym = String(f.month).slice(0, 7);
    frozenByMonth.set(ym, {
      month: ym,
      registrationsCount: Number(f.registrations_count),
      billed: Number(f.billed),
      unpaid: Number(f.unpaid),
      received: Number(f.received),
      expensesTotal: Number(f.expenses_total),
      mentorHonor: Number(f.mentor_honor),
      netCash: Number(f.net_cash),
      openingCash: Number(f.opening_cash),
      closingCash: Number(f.closing_cash),
      pdfPath: f.pdf_path,
      xlsxPath: f.xlsx_path,
      createdAt: f.created_at,
    });
  }

  return {
    categories,
    allExpenses,
    bills,
    payments,
    expenseInputs,
    openingBalance,
    reopenedMonths,
    frozenByMonth,
  };
}

export async function getFinanceWorkspace(params: {
  month?: string;
  status?: string;
  categoryId?: string;
}): Promise<FinanceWorkspaceData> {
  await requirePagePermission("finance:manage");

  const nowIso = new Date().toISOString();
  const today = jakartaTodayFromTimestamp(nowIso);
  const currentMonth = jakartaMonthFromTimestamp(nowIso);
  const selectedMonth =
    params.month && MONTH_INPUT_REGEX.test(params.month.trim())
      ? params.month.trim()
      : currentMonth;

  const core = await fetchCoreFinanceData();

  const monthlySummary = computeMonthlySummary({
    month: selectedMonth,
    bills: core.bills,
    payments: core.payments,
    expenses: core.expenseInputs,
    openingBalance: core.openingBalance,
  });

  const allTimeSummary = computeAllTimeSummary({
    bills: core.bills,
    payments: core.payments,
    expenses: core.expenseInputs,
    openingBalance: core.openingBalance,
  });

  const sixMonthSeries = Array.from({ length: 6 }, (_, i) => {
    const ym = shiftMonthYm(selectedMonth, i - 5);
    const s = computeMonthlySummary({
      month: ym,
      bills: core.bills,
      payments: core.payments,
      expenses: core.expenseInputs,
      openingBalance: core.openingBalance,
    });
    return {
      month: ym,
      received: s.received,
      expensesTotal: s.expensesTotal,
    };
  });

  const statusFilter = params.status ?? "all";
  const categoryFilter = params.categoryId ?? "";

  const expenses = core.allExpenses.filter((e) => {
    if (e.spentOn.slice(0, 7) !== selectedMonth) return false;
    if (statusFilter === "active" && e.cancelledAt !== null) return false;
    if (statusFilter === "cancelled" && e.cancelledAt === null) return false;
    if (categoryFilter && e.categoryId !== categoryFilter) return false;
    return true;
  });

  return {
    today,
    currentMonth,
    selectedMonth,
    isMonthLocked: isMonthLockedPure(
      selectedMonth,
      currentMonth,
      core.reopenedMonths
    ),
    hasOpenReopening: core.reopenedMonths.includes(selectedMonth),
    categories: core.categories,
    expenses,
    monthlySummary,
    allTimeSummary,
    sixMonthSeries,
    frozenSummary: core.frozenByMonth.get(selectedMonth) ?? null,
    openingBalance: core.openingBalance,
  };
}

export async function getExportsWorkspace(params: {
  month?: string;
}): Promise<ExportsWorkspaceData> {
  await requirePagePermission("exports:run");

  const nowIso = new Date().toISOString();
  const currentMonth = jakartaMonthFromTimestamp(nowIso);
  const selectedMonth =
    params.month && MONTH_INPUT_REGEX.test(params.month.trim())
      ? params.month.trim()
      : currentMonth;

  const core = await fetchCoreFinanceData();
  const liveSummary = computeMonthlySummary({
    month: selectedMonth,
    bills: core.bills,
    payments: core.payments,
    expenses: core.expenseInputs,
    openingBalance: core.openingBalance,
  });

  const activeExpenseCount = core.expenseInputs.filter(
    (e) => e.cancelledAt === null && e.spentOn.slice(0, 7) === selectedMonth
  ).length;
  const confirmedPaymentCount = core.payments.filter(
    (p) => p.voidedAt === null && p.paidOn.slice(0, 7) === selectedMonth
  ).length;
  const billCount = core.bills.filter(
    (b) => b.month.slice(0, 7) === selectedMonth
  ).length;

  const supabase = await createSupabaseServerClient();
  const monthStart = `${selectedMonth}-01`;
  const monthEnd = `${shiftMonthYm(selectedMonth, 1)}-01`;
  const { count: journalCount } = await supabase
    .from("session_journals")
    .select("id, class_sessions!inner(session_date)", {
      count: "exact",
      head: true,
    })
    .eq("state", "submitted")
    .gte("class_sessions.session_date", monthStart)
    .lt("class_sessions.session_date", monthEnd);

  return {
    currentMonth,
    selectedMonth,
    isPastMonth: selectedMonth < currentMonth,
    frozenSummary: core.frozenByMonth.get(selectedMonth) ?? null,
    liveSummary,
    activeExpenseCount,
    confirmedPaymentCount,
    billCount,
    submittedJournalCount: journalCount ?? 0,
  };
}
