import { isValidRupiah } from "@/lib/money";
import { jakartaMonthFromTimestamp } from "@/features/schedule/rules";
import {
  MAX_CATEGORY_NAME_LENGTH,
  MAX_EXPENSE_NAME_LENGTH,
  MAX_EXPENSE_RUPIAH,
  MAX_FINANCE_REASON_LENGTH,
} from "./constants";

export { jakartaMonthFromTimestamp };

export interface FinanceBillInput {
  month: string; // YYYY-MM or YYYY-MM-DD
  amount: number;
  balance: number;
}

export interface FinancePaymentInput {
  amount: number;
  paidOn: string; // YYYY-MM-DD
  voidedAt: string | null;
}

export interface FinanceExpenseInput {
  amount: number;
  spentOn: string; // YYYY-MM-DD
  categoryName: string;
  cancelledAt: string | null;
}

export interface MonthlySummaryNumbers {
  month: string; // YYYY-MM
  billed: number;
  unpaid: number;
  received: number;
  expensesTotal: number;
  mentorHonor: number;
  netCash: number;
  openingCash: number;
  closingCash: number;
}

export interface AllTimeSummaryNumbers {
  billed: number;
  unpaid: number;
  received: number;
  expensesTotal: number;
  mentorHonor: number;
  netCash: number;
  openingCash: number;
  closingCash: number;
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function isMonthLockedPure(
  targetMonthYm: string,
  currentJakartaMonthYm: string,
  reopenedMonths: readonly string[]
): boolean {
  if (targetMonthYm >= currentJakartaMonthYm) return false;
  return !reopenedMonths.includes(targetMonthYm);
}

export function computeMonthlySummary(params: {
  month: string; // YYYY-MM
  bills: readonly FinanceBillInput[];
  payments: readonly FinancePaymentInput[];
  expenses: readonly FinanceExpenseInput[];
  openingBalance?: { effectiveMonth: string; openingCash: number } | null;
}): MonthlySummaryNumbers {
  const { month, bills, payments, expenses, openingBalance } = params;

  const billed = bills
    .filter((b) => b.month.slice(0, 7) === month)
    .reduce((sum, b) => sum + b.amount, 0);

  const unpaid = bills
    .filter((b) => b.month.slice(0, 7) === month)
    .reduce((sum, b) => sum + Math.max(0, b.balance), 0);

  const received = payments
    .filter((p) => p.voidedAt === null && p.paidOn.slice(0, 7) === month)
    .reduce((sum, p) => sum + p.amount, 0);

  const activeMonthExpenses = expenses.filter(
    (e) => e.cancelledAt === null && e.spentOn.slice(0, 7) === month
  );

  const expensesTotal = activeMonthExpenses.reduce(
    (sum, e) => sum + e.amount,
    0
  );

  const mentorHonor = activeMonthExpenses
    .filter((e) => e.categoryName.trim().toLowerCase() === "honor mentor")
    .reduce((sum, e) => sum + e.amount, 0);

  const netCash = received - expensesTotal;

  let openingCash = 0;
  if (openingBalance && month >= openingBalance.effectiveMonth.slice(0, 7)) {
    const effYm = openingBalance.effectiveMonth.slice(0, 7);
    const priorReceived = payments
      .filter(
        (p) =>
          p.voidedAt === null &&
          p.paidOn.slice(0, 7) >= effYm &&
          p.paidOn.slice(0, 7) < month
      )
      .reduce((sum, p) => sum + p.amount, 0);
    const priorExpenses = expenses
      .filter(
        (e) =>
          e.cancelledAt === null &&
          e.spentOn.slice(0, 7) >= effYm &&
          e.spentOn.slice(0, 7) < month
      )
      .reduce((sum, e) => sum + e.amount, 0);
    openingCash = openingBalance.openingCash + (priorReceived - priorExpenses);
  }

  const closingCash = openingCash + netCash;

  return {
    month,
    billed,
    unpaid,
    received,
    expensesTotal,
    mentorHonor,
    netCash,
    openingCash,
    closingCash,
  };
}

export function computeAllTimeSummary(params: {
  bills: readonly FinanceBillInput[];
  payments: readonly FinancePaymentInput[];
  expenses: readonly FinanceExpenseInput[];
  openingBalance?: { effectiveMonth: string; openingCash: number } | null;
}): AllTimeSummaryNumbers {
  const billed = params.bills.reduce((s, b) => s + b.amount, 0);
  const unpaid = params.bills.reduce((s, b) => s + Math.max(0, b.balance), 0);
  const received = params.payments
    .filter((p) => p.voidedAt === null)
    .reduce((s, p) => s + p.amount, 0);
  const activeExpenses = params.expenses.filter((e) => e.cancelledAt === null);
  const expensesTotal = activeExpenses.reduce((s, e) => s + e.amount, 0);
  const mentorHonor = activeExpenses
    .filter((e) => e.categoryName.trim().toLowerCase() === "honor mentor")
    .reduce((s, e) => s + e.amount, 0);
  const netCash = received - expensesTotal;

  const openingCash = params.openingBalance?.openingCash ?? 0;
  const effYm = params.openingBalance?.effectiveMonth.slice(0, 7) ?? "";
  const netSinceCutover = params.openingBalance
    ? params.payments
        .filter((p) => p.voidedAt === null && p.paidOn.slice(0, 7) >= effYm)
        .reduce((s, p) => s + p.amount, 0) -
      activeExpenses
        .filter((e) => e.spentOn.slice(0, 7) >= effYm)
        .reduce((s, e) => s + e.amount, 0)
    : netCash;

  return {
    billed,
    unpaid,
    received,
    expensesTotal,
    mentorHonor,
    netCash,
    openingCash,
    closingCash: openingCash + netSinceCutover,
  };
}

export function validateExpenseCategoryInput(
  rawName: unknown,
  existingNames: readonly string[]
): { ok: true; name: string } | { ok: false; error: string } {
  const name = String(rawName ?? "").trim();
  if (!name || name.length > MAX_CATEGORY_NAME_LENGTH) {
    return {
      ok: false,
      error: `Nama kategori wajib diisi (maksimal ${MAX_CATEGORY_NAME_LENGTH} karakter).`,
    };
  }
  const normalized = name.toLowerCase();
  if (existingNames.some((n) => n.trim().toLowerCase() === normalized)) {
    return { ok: false, error: `Kategori "${name}" sudah tersedia.` };
  }
  return { ok: true, name };
}

export function validateExpenseInput(input: {
  name: unknown;
  categoryId: unknown;
  amount: unknown;
  spentOn: unknown;
  reason?: unknown;
  requireReason?: boolean;
}):
  | {
      ok: true;
      data: {
        name: string;
        categoryId: string;
        amount: number;
        spentOn: string;
        reason: string | null;
      };
    }
  | { ok: false; error: string } {
  const name = String(input.name ?? "").trim();
  if (!name || name.length > MAX_EXPENSE_NAME_LENGTH) {
    return {
      ok: false,
      error: `Keterangan pengeluaran wajib diisi (maksimal ${MAX_EXPENSE_NAME_LENGTH} karakter).`,
    };
  }

  const categoryId = String(input.categoryId ?? "").trim();
  if (!categoryId) {
    return { ok: false, error: "Kategori pengeluaran wajib dipilih." };
  }

  const parsedAmount = Number(input.amount);
  if (
    !isValidRupiah(parsedAmount) ||
    parsedAmount < 1 ||
    parsedAmount > MAX_EXPENSE_RUPIAH
  ) {
    return {
      ok: false,
      error: "Nominal pengeluaran harus berupa rupiah bulat antara 1 dan 1.000.000.000.",
    };
  }

  const spentOn = String(input.spentOn ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(spentOn)) {
    return { ok: false, error: "Tanggal pengeluaran tidak valid." };
  }

  const reason = String(input.reason ?? "").trim();
  if (input.requireReason) {
    if (!reason || reason.length > MAX_FINANCE_REASON_LENGTH) {
      return {
        ok: false,
        error: `Alasan wajib diisi (maksimal ${MAX_FINANCE_REASON_LENGTH} karakter).`,
      };
    }
  }

  return {
    ok: true,
    data: {
      name,
      categoryId,
      amount: parsedAmount,
      spentOn,
      reason: reason || null,
    },
  };
}
