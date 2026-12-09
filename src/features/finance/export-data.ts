import { createSupabaseServerClient } from "@/lib/supabase/server";
import { BILL_STATUS_LABELS, type BillStatus } from "@/features/payments/constants";
import type { MonthlyExportPayload } from "./exports";
import { computeMonthlySummary } from "./rules";

const MONTH_NAMES_ID = [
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

function formatPeriodLabelId(ym: string): string {
  const [y, m] = ym.split("-");
  const idx = Number(m) - 1;
  if (!y || Number.isNaN(idx) || idx < 0 || idx > 11) return ym;
  return `${MONTH_NAMES_ID[idx]} ${y}`;
}

function nextMonthStart(ym: string): string {
  const year = Number(ym.slice(0, 4));
  const month = Number(ym.slice(5, 7));
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
}

export async function loadMonthlyExportPayload(
  month: string
): Promise<MonthlyExportPayload> {
  const supabase = await createSupabaseServerClient();
  const monthStart = `${month}-01`;
  const monthEnd = nextMonthStart(month);

  const [
    settingsRes,
    frozenRes,
    regCountRes,
    billsRes,
    payRes,
    expRes,
    catRes,
    obRes,
    groupsRes,
    enrollRes,
  ] = await Promise.all([
    supabase
      .from("app_settings")
      .select("course_name, address, founder_name")
      .eq("id", 1)
      .single(),
    supabase
      .from("month_summaries")
      .select("*")
      .eq("month", monthStart)
      .maybeSingle(),
    supabase
      .from("registrations")
      .select("id", { count: "exact", head: true })
      .gte("submitted_at", `${monthStart}T00:00:00+07:00`)
      .lt("submitted_at", `${monthEnd}T00:00:00+07:00`),
    supabase
      .from("bill_balances")
      .select(
        "id, enrollment_id, invoice_number, month, is_opening, amount, paid_amount, balance, status"
      ),
    supabase
      .from("payments")
      .select("bill_id, amount, paid_on, method, voided_at"),
    supabase
      .from("expenses")
      .select("category_id, name, amount, spent_on, cancelled_at"),
    supabase.from("expense_categories").select("id, name"),
    supabase
      .from("opening_balances")
      .select("effective_month, opening_cash")
      .eq("id", 1)
      .maybeSingle(),
    supabase.from("class_groups").select("id, name"),
    supabase
      .from("enrollments")
      .select("id, class_group_id, students(full_name)"),
  ]);

  const catMap = new Map(
    ((catRes.data ?? []) as { id: string; name: string }[]).map((c) => [
      c.id,
      c.name,
    ])
  );
  const groupMap = new Map(
    ((groupsRes.data ?? []) as { id: string; name: string }[]).map((g) => [
      g.id,
      g.name,
    ])
  );

  const enrollInfoMap = new Map<
    string,
    { studentName: string; classGroupName: string }
  >();
  for (const e of (enrollRes.data ?? []) as unknown as {
    id: string;
    class_group_id: string | null;
    students: { full_name: string } | { full_name: string }[] | null;
  }[]) {
    const stObj = Array.isArray(e.students) ? e.students[0] : e.students;
    enrollInfoMap.set(e.id, {
      studentName: stObj?.full_name ?? "Siswa",
      classGroupName: e.class_group_id
        ? (groupMap.get(e.class_group_id) ?? "-")
        : "-",
    });
  }

  const allBills = (billsRes.data ?? []) as {
    id: string;
    enrollment_id: string;
    invoice_number: string;
    month: string;
    is_opening: boolean;
    amount: number;
    paid_amount: number;
    balance: number;
    status: BillStatus;
  }[];
  const billById = new Map(allBills.map((b) => [b.id, b]));

  const allPayments = (payRes.data ?? []) as {
    bill_id: string;
    amount: number;
    paid_on: string;
    method: string | null;
    voided_at: string | null;
  }[];

  const allExpenses = (expRes.data ?? []) as {
    category_id: string;
    name: string;
    amount: number;
    spent_on: string;
    cancelled_at: string | null;
  }[];

  const liveSummary = computeMonthlySummary({
    month,
    bills: allBills.map((b) => ({
      month: b.month,
      amount: Number(b.amount),
      balance: Number(b.balance),
    })),
    payments: allPayments.map((p) => ({
      amount: Number(p.amount),
      paidOn: p.paid_on,
      voidedAt: p.voided_at,
    })),
    expenses: allExpenses.map((e) => ({
      amount: Number(e.amount),
      spentOn: e.spent_on,
      categoryName: catMap.get(e.category_id) ?? "Lainnya",
      cancelledAt: e.cancelled_at,
    })),
    openingBalance: obRes.data
      ? {
          effectiveMonth: String(obRes.data.effective_month),
          openingCash: Number(obRes.data.opening_cash),
        }
      : null,
  });

  const frozen = frozenRes.data;
  const summary = frozen
    ? {
        month,
        billed: Number(frozen.billed),
        unpaid: Number(frozen.unpaid),
        received: Number(frozen.received),
        expensesTotal: Number(frozen.expenses_total),
        mentorHonor: Number(frozen.mentor_honor),
        netCash: Number(frozen.net_cash),
        openingCash: Number(frozen.opening_cash),
        closingCash: Number(frozen.closing_cash),
      }
    : liveSummary;

  const monthPayments = allPayments
    .filter((p) => p.voided_at === null && p.paid_on.slice(0, 7) === month)
    .map((p) => {
      const b = billById.get(p.bill_id);
      const info = b ? enrollInfoMap.get(b.enrollment_id) : undefined;
      return {
        invoiceNumber: b?.invoice_number ?? "-",
        studentName: info?.studentName ?? "Siswa",
        classGroupName: info?.classGroupName ?? "-",
        paidOn: p.paid_on,
        amount: Number(p.amount),
        method: p.method ?? "-",
      };
    });

  const monthExpenses = allExpenses
    .filter((e) => e.cancelled_at === null && e.spent_on.slice(0, 7) === month)
    .map((e) => ({
      spentOn: e.spent_on,
      name: e.name,
      categoryName: catMap.get(e.category_id) ?? "Lainnya",
      amount: Number(e.amount),
    }));

  const monthBills = allBills
    .filter((b) => b.month.slice(0, 7) === month)
    .map((b) => {
      const info = enrollInfoMap.get(b.enrollment_id);
      return {
        invoiceNumber: b.invoice_number,
        studentName: info?.studentName ?? "Siswa",
        classGroupName: info?.classGroupName ?? "-",
        billType: b.is_opening ? "Saldo awal" : "Reguler",
        amount: Number(b.amount),
        paidAmount: Number(b.paid_amount),
        balance: Number(b.balance),
        status: BILL_STATUS_LABELS[b.status] ?? b.status,
      };
    });

  return {
    month,
    periodLabel: formatPeriodLabelId(month),
    companyName: settingsRes.data?.course_name ?? "Crygle Academy",
    companyAddress: settingsRes.data?.address ?? "",
    founderName: settingsRes.data?.founder_name ?? "Founder",
    isFrozen: Boolean(frozen),
    registrationsCount: frozen
      ? Number(frozen.registrations_count)
      : (regCountRes.count ?? 0),
    summary,
    payments: monthPayments,
    expenses: monthExpenses,
    bills: monthBills,
  };
}
