import { requireAuth, type CurrentUser } from "@/lib/auth";
import {
  jakartaMonthFromTimestamp,
  jakartaTodayFromTimestamp,
} from "@/features/payments/rules";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { BillStatus } from "@/features/payments/constants";

const MONTH_INPUT_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export interface DashboardFollowUpBill {
  billId: string;
  invoiceNumber: string;
  studentName: string;
  guardianName: string;
  classGroupName: string | null;
  programName: string;
  month: string;
  amount: number;
  paidAmount: number;
  balance: number;
  billStatus: BillStatus;
  isOpening: boolean;
}

export interface MentorDashboardOverviewData {
  role: "mentor";
  user: CurrentUser;
}

export interface StaffDashboardOverviewData {
  role: "founder" | "admin";
  user: CurrentUser;
  selectedMonth: string;
  today: string;
  stats: {
    studentCount: number;
    received: number;
    unpaidTotal: number;
    unpaidBillCount: number;
    netCash: number | null; // Founder only; null for Admin
  };
  paymentOverview: {
    paidCount: number;
    unpaidOrPartialCount: number;
    totalBillCount: number;
    paidPercent: number;
    totalBilled: number;
  };
  attention: {
    needsReviewCount: number;
    unpaidBillCount: number;
    sessionsWithoutMentorCount: number;
  };
  followUpBills: DashboardFollowUpBill[];
  bottom: {
    activeGroupCount: number;
    scheduledSessionCount: number;
  };
}

export type DashboardOverviewData =
  | MentorDashboardOverviewData
  | StaffDashboardOverviewData;

function getMonthBounds(ym: string): { start: string; endExclusive: string } {
  const [y, m] = ym.split("-").map(Number);
  const start = `${ym}-01`;
  const nextYear = m === 12 ? y + 1 : y;
  const nextMonth = m === 12 ? 1 : m + 1;
  const endExclusive = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
  return { start, endExclusive };
}

export async function getDashboardOverview(
  requestedMonth?: string
): Promise<DashboardOverviewData> {
  const user = await requireAuth();

  if (user.role === "mentor") {
    return { role: "mentor", user };
  }

  const nowIso = new Date().toISOString();
  const currentMonth = jakartaMonthFromTimestamp(nowIso);
  const selectedMonth =
    requestedMonth && MONTH_INPUT_REGEX.test(requestedMonth.trim())
      ? requestedMonth.trim()
      : currentMonth;
  const today = jakartaTodayFromTimestamp(nowIso);
  const { start: monthStart, endExclusive: nextMonthStart } =
    getMonthBounds(selectedMonth);

  const supabase = await createSupabaseServerClient();

  const [
    studentsRes,
    needsReviewRes,
    billsRes,
    paymentsRes,
    groupsRes,
    sessionsRes,
    expensesRes,
  ] = await Promise.all([
    supabase.from("students").select("id", { count: "exact", head: true }),
    supabase
      .from("student_enrollment_list")
      .select("enrollment_id", { count: "exact", head: true })
      .eq("needs_review", true),
    supabase
      .from("bill_balances")
      .select(
        "bill_id, invoice_number, student_name, guardian_name, class_group_name, program_name, month, amount, paid_amount, balance, bill_status, is_opening"
      )
      .eq("month", monthStart),
    supabase
      .from("payments")
      .select("amount")
      .is("voided_at", null)
      .gte("paid_on", monthStart)
      .lt("paid_on", nextMonthStart),
    supabase
      .from("class_groups")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("class_sessions")
      .select("id, mentor_id")
      .eq("state", "scheduled")
      .gte("session_date", monthStart)
      .lt("session_date", nextMonthStart),
    user.role === "founder"
      ? supabase
          .from("expenses")
          .select("amount")
          .is("cancelled_at", null)
          .gte("spent_on", monthStart)
          .lt("spent_on", nextMonthStart)
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (studentsRes.error) {
    throw new Error(`Gagal memuat jumlah siswa: ${studentsRes.error.message}`);
  }
  if (needsReviewRes.error) {
    throw new Error(
      `Gagal memuat siswa perlu ditinjau: ${needsReviewRes.error.message}`
    );
  }
  if (billsRes.error) {
    throw new Error(`Gagal memuat ringkasan tagihan: ${billsRes.error.message}`);
  }
  if (paymentsRes.error) {
    throw new Error(
      `Gagal memuat penerimaan pembayaran: ${paymentsRes.error.message}`
    );
  }
  if (groupsRes.error) {
    throw new Error(`Gagal memuat kelompok kelas: ${groupsRes.error.message}`);
  }
  if (sessionsRes.error) {
    throw new Error(`Gagal memuat sesi kelas: ${sessionsRes.error.message}`);
  }
  if (expensesRes.error) {
    throw new Error(`Gagal memuat pengeluaran: ${expensesRes.error.message}`);
  }

  const received = (paymentsRes.data ?? []).reduce(
    (sum, r) => sum + Number(r.amount ?? 0),
    0
  );

  const billRows = (billsRes.data ?? []).map((b) => ({
    billId: b.bill_id as string,
    invoiceNumber: b.invoice_number as string,
    studentName: b.student_name as string,
    guardianName: b.guardian_name as string,
    classGroupName: (b.class_group_name as string | null) ?? null,
    programName: b.program_name as string,
    month: String(b.month).slice(0, 7),
    amount: Number(b.amount ?? 0),
    paidAmount: Number(b.paid_amount ?? 0),
    balance: Math.max(0, Number(b.balance ?? 0)),
    billStatus: b.bill_status as BillStatus,
    isOpening: Boolean(b.is_opening),
  }));

  const totalBilled = billRows.reduce((sum, b) => sum + b.amount, 0);
  const unpaidBills = billRows.filter((b) => b.billStatus !== "paid");
  const paidCount = billRows.filter((b) => b.billStatus === "paid").length;
  const unpaidOrPartialCount = unpaidBills.length;
  const totalBillCount = billRows.length;
  const paidPercent =
    totalBillCount > 0 ? Math.round((paidCount / totalBillCount) * 100) : 0;
  const unpaidTotal = unpaidBills.reduce((sum, b) => sum + b.balance, 0);

  const followUpBills = [...unpaidBills]
    .sort((a, b) => b.balance - a.balance || a.studentName.localeCompare(b.studentName))
    .slice(0, 8);

  const sessions = sessionsRes.data ?? [];
  const sessionsWithoutMentorCount = sessions.filter((s) => !s.mentor_id).length;

  let netCash: number | null = null;
  if (user.role === "founder") {
    const expensesTotal = (expensesRes.data ?? []).reduce(
      (sum, e) => sum + Number(e.amount ?? 0),
      0
    );
    netCash = received - expensesTotal;
  }

  return {
    role: user.role,
    user,
    selectedMonth,
    today,
    stats: {
      studentCount: studentsRes.count ?? 0,
      received,
      unpaidTotal,
      unpaidBillCount: unpaidOrPartialCount,
      netCash,
    },
    paymentOverview: {
      paidCount,
      unpaidOrPartialCount,
      totalBillCount,
      paidPercent,
      totalBilled,
    },
    attention: {
      needsReviewCount: needsReviewRes.count ?? 0,
      unpaidBillCount: unpaidOrPartialCount,
      sessionsWithoutMentorCount,
    },
    followUpBills,
    bottom: {
      activeGroupCount: groupsRes.count ?? 0,
      scheduledSessionCount: sessions.length,
    },
  };
}
