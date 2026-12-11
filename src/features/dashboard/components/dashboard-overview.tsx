"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  GraduationCap,
  Plus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker, MonthPicker, SelectField } from "@/components/ui/pickers";
import { formatMonthLabelId } from "@/lib/dates";
import {
  changeBillAmountAction,
  recordPaymentAction,
  type PaymentsActionResult,
} from "@/features/payments/actions";
import { BILL_STATUS_LABELS, PAYMENT_METHODS } from "@/features/payments/constants";
import { formatRupiah } from "@/features/payments/rules";
import type {
  DashboardFollowUpBill,
  StaffDashboardOverviewData,
} from "../queries";

const initialPaymentResult: PaymentsActionResult = { ok: false, error: null };

type QuickModal =
  | null
  | { type: "payment"; bill: DashboardFollowUpBill; requestId: string }
  | { type: "edit-amount"; bill: DashboardFollowUpBill };

function createRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "00000000-0000-4000-8000-000000000000";
}

function PaymentDonut({
  paidPercent,
  paidCount,
  unpaidOrPartialCount,
  totalBilled,
}: {
  paidPercent: number;
  paidCount: number;
  unpaidOrPartialCount: number;
  totalBilled: number;
}) {
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, paidPercent));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative flex size-32 shrink-0 items-center justify-center">
        <svg viewBox="0 0 120 120" className="size-32 -rotate-90" aria-hidden="true">
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="#e8a352"
            strokeWidth="14"
          />
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="#239b79"
            strokeWidth="14"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="butt"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <strong className="text-xl font-bold text-[#20232c]">
            {clamped}%
          </strong>
          <small className="text-[10px] text-[#727886]">Tagihan lunas</small>
        </div>
      </div>

      <div className="w-full flex-1 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-[#505563]">
            <i className="inline-block size-2.5 rounded-full bg-[#239b79]" />
            Lunas
          </span>
          <b className="font-semibold text-[#20232c]">{paidCount} tagihan</b>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-[#505563]">
            <i className="inline-block size-2.5 rounded-full bg-[#e8a352]" />
            Belum / sebagian
          </span>
          <b className="font-semibold text-[#20232c]">
            {unpaidOrPartialCount} tagihan
          </b>
        </div>
        <hr className="border-[#e9ebf0]" />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#727886]">Total tagihan</span>
          <b className="font-semibold text-[#20232c]">
            {formatRupiah(totalBilled)}
          </b>
        </div>
      </div>
    </div>
  );
}

export function DashboardOverview({
  data,
}: {
  data: StaffDashboardOverviewData;
}) {
  const router = useRouter();
  const [modal, setModal] = useState<QuickModal>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [updateMonthlyFee, setUpdateMonthlyFee] = useState(false);

  const firstName = data.user.fullName.split(" ")[0] || data.user.fullName;
  const monthLabel = formatMonthLabelId(data.selectedMonth);
  const attentionTotal =
    data.attention.needsReviewCount +
    data.attention.unpaidBillCount +
    data.attention.sessionsWithoutMentorCount;

  const [payState, payFormAction, payPending] = useActionState(
    async (prev: PaymentsActionResult, formData: FormData) => {
      const res = await recordPaymentAction(prev, formData);
      if (res.ok) {
        setModal(null);
        setNotice(res.message ?? "Pembayaran berhasil dicatat.");
        router.refresh();
      }
      return res;
    },
    initialPaymentResult
  );

  const [editAmountState, editAmountFormAction, editAmountPending] =
    useActionState(async (prev: PaymentsActionResult, formData: FormData) => {
      const res = await changeBillAmountAction(prev, formData);
      if (res.ok) {
        setModal(null);
        setUpdateMonthlyFee(false);
        setNotice(res.message ?? "Nominal tagihan berhasil diubah.");
        router.refresh();
      }
      return res;
    }, initialPaymentResult);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold tracking-[1.5px] text-[#9195a1] uppercase">
            RUANG KERJA ANDA
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#20232c]">
            Selamat datang, {firstName}
          </h1>
          <p className="mt-0.5 text-xs text-[#727886]">
            Pantau kelas, pembayaran, dan perkembangan kursus Anda.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <MonthPicker
            ariaLabel="Pilih bulan ringkasan"
            value={data.selectedMonth}
            onChange={(value) => router.replace(`/dashboard?month=${value}`)}
            className="w-44"
          />
          <Link
            href="/dashboard/students"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#235F9C] px-3.5 text-xs font-medium text-white transition hover:bg-[#1B4B7C]"
          >
            <Plus className="h-4 w-4" />
            Tambah siswa
          </Link>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-[#bde6d6] bg-[#eefaf4] px-4 py-3 text-xs font-medium text-[#1f6d50]"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Tutup pemberitahuan"
            className="text-[#1f6d50]/70 hover:text-[#1f6d50]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Welcome Banner */}
      <section className="relative flex min-h-[238px] items-center justify-between gap-6 overflow-hidden rounded-[14px] border border-[#e3ecf5] bg-gradient-to-br from-[#eaf2fa] via-[#eef3f9] to-[#f6f9fc] px-6 py-7 md:px-9 md:py-8">
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 rounded-[5px] bg-white/70 px-2.5 py-1 text-[10px] font-medium text-[#688aad]">
            <span aria-hidden="true">✦</span> Operasional lebih sederhana
          </span>
          <h2 className="mt-3 text-2xl leading-[1.3] font-semibold tracking-tight text-[#304357] md:text-[26px]">
            Administrasi beres.
            <br />
            Saatnya fokus mengajar.
          </h2>
          <p className="mt-2.5 max-w-md text-xs leading-relaxed text-[#708295]">
            Dari pendaftaran sampai laporan keuangan,
            <br className="hidden sm:inline" /> kelola perjalanan kursus di satu dashboard.
          </p>
          <Link
            href={`/dashboard/payments?month=${data.selectedMonth}`}
            className="mt-4 inline-flex items-center gap-2 rounded-[7px] border border-[#d6e2ef] bg-white px-3.5 py-2 text-[11px] font-medium text-[#506f8e] shadow-2xs transition hover:bg-[#f7fafe]"
          >
            Kelola pembayaran
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div
          className="relative mr-2 hidden h-[220px] w-[340px] shrink-0 md:block lg:mr-6"
          aria-hidden="true"
        >
          <div className="absolute -top-5 left-[60px] size-[250px] -rotate-[25deg] rounded-full border border-[#d3e2f0]" />
          <div className="absolute -top-[50px] left-[26px] size-[320px] -rotate-[25deg] rounded-full border border-dashed border-[#d3e2f0] opacity-70" />

          <span className="absolute top-4 left-10 text-[30px] leading-none text-[#9cb8d5]">
            ✧
          </span>

          <div className="absolute top-1.5 left-[104px] w-[204px] rotate-[7deg] rounded-xl border border-[#e1eaf2] bg-white p-4 shadow-[0_12px_25px_rgba(50,82,115,0.06)]">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 shrink-0 text-[#235F9C]" />
              <b className="text-[11px] font-semibold text-[#20232c]">
                Jadwal terorganisir
              </b>
            </div>
            <div className="mt-4 mb-1.5 grid grid-cols-7 gap-1 text-center text-[8px] font-medium text-[#959ea6]">
              {["S", "S", "R", "K", "J", "S", "M"].map((d, i) => (
                <span key={i}>{d}</span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-[8px] text-[#8b9daf]">
              {Array.from({ length: 14 }, (_, i) => (
                <span
                  key={i}
                  className={`rounded-[4px] py-1 ${
                    i % 3 === 0
                      ? "bg-[#e2ecf5] font-semibold text-[#235F9C]"
                      : ""
                  }`}
                >
                  {i + 12}
                </span>
              ))}
            </div>
          </div>

          <div className="absolute top-[142px] left-7 flex w-[256px] -rotate-[4deg] items-center gap-2.5 rounded-xl border border-[#e1eaf2] bg-white p-3.5 shadow-[0_12px_25px_rgba(50,82,115,0.06)]">
            <span className="grid size-[31px] shrink-0 place-items-center rounded-full bg-[#e9f7ef] text-[#579f78]">
              <Check className="h-[18px] w-[18px]" />
            </span>
            <div>
              <b className="block text-[11px] font-semibold text-[#20232c]">
                Semua terhubung
              </b>
              <small className="mt-0.5 block text-[9px] text-[#727886]">
                Siswa · Tagihan · Jadwal
              </small>
            </div>
            <span className="ml-auto text-lg leading-none text-[#b2cbe4]">
              ✦
            </span>
          </div>
        </div>
      </section>

      {/* Stats Cards: 4 for Founder, 3 for Admin */}
      <section
        className={`grid gap-4 ${
          data.role === "founder"
            ? "sm:grid-cols-2 lg:grid-cols-4"
            : "sm:grid-cols-3"
        }`}
      >
        <div className="rounded-xl border border-[#e9ebf0] bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#727886]">
            <span>Siswa terdaftar</span>
            <Users className="h-4 w-4 text-[#9195a1]" />
          </div>
          <strong className="mt-2 block text-2xl font-bold text-[#20232c]">
            {data.stats.studentCount}
          </strong>
          <p className="mt-1 text-[11px] text-[#727886]">
            Total profil siswa tercatat
          </p>
        </div>

        <div className="rounded-xl border border-[#e9ebf0] bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#727886]">
            <span>Pendapatan diterima</span>
            <Wallet className="h-4 w-4 text-[#9195a1]" />
          </div>
          <strong className="mt-2 block text-2xl font-bold text-[#20232c]">
            {formatRupiah(data.stats.received)}
          </strong>
          <p className="mt-1 text-[11px] text-[#727886]">
            Pembayaran tercatat · {monthLabel}
          </p>
        </div>

        <div className="rounded-xl border border-[#e9ebf0] bg-white p-5">
          <div className="flex items-center justify-between text-xs text-[#727886]">
            <span>Tagihan belum lunas</span>
            <Clock className="h-4 w-4 text-[#9195a1]" />
          </div>
          <strong className="mt-2 block text-2xl font-bold text-[#20232c]">
            {formatRupiah(data.stats.unpaidTotal)}
          </strong>
          <p className="mt-1 text-[11px] text-[#727886]">
            {data.stats.unpaidBillCount} tagihan perlu ditindaklanjuti
          </p>
        </div>

        {data.role === "founder" && data.stats.netCash !== null && (
          <div className="rounded-xl border border-[#cde9dc] bg-[#f4fbf7] p-5">
            <div className="flex items-center justify-between text-xs text-[#218461]">
              <span>Hasil bersih kas</span>
              <ChartNoAxesCombined className="h-4 w-4 text-[#239b79]" />
            </div>
            <strong className="mt-2 block text-2xl font-bold text-[#1f6d50]">
              {formatRupiah(data.stats.netCash)}
            </strong>
            <p className="mt-1 text-[11px] text-[#218461]">
              Penerimaan dikurangi pengeluaran
            </p>
          </div>
        )}
      </section>

      {/* Donut + Attention Grid */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-[#e9ebf0] bg-white p-5">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#20232c]">
                Status pembayaran
              </h2>
              <p className="text-xs text-[#727886]">
                Ringkasan tagihan {monthLabel}
              </p>
            </div>
            <Link
              href={
                data.role === "founder"
                  ? `/dashboard/finance?month=${data.selectedMonth}`
                  : `/dashboard/payments?month=${data.selectedMonth}`
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-[#235F9C] hover:underline"
            >
              {data.role === "founder" ? "Lihat laporan" : "Lihat pembayaran"}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <PaymentDonut
            paidPercent={data.paymentOverview.paidPercent}
            paidCount={data.paymentOverview.paidCount}
            unpaidOrPartialCount={data.paymentOverview.unpaidOrPartialCount}
            totalBilled={data.paymentOverview.totalBilled}
          />

          <div className="mt-4 flex items-center gap-2 rounded-lg bg-[#f7f8fa] px-3 py-2 text-[11px] text-[#626877]">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#235F9C]" />
            <span>
              Pendapatan dihitung dari pembayaran yang dicatat, sesuai tanggal transaksi.
            </span>
          </div>
        </section>

        <section className="rounded-xl border border-[#e9ebf0] bg-white p-5">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#20232c]">
                Perlu perhatian
              </h2>
              <p className="text-xs text-[#727886]">
                Selesaikan agar operasional tetap lancar
              </p>
            </div>
            <span className="rounded-full bg-[#f0f5fa] px-2.5 py-0.5 text-xs font-semibold text-[#235F9C]">
              {attentionTotal}
            </span>
          </div>

          <div className="space-y-2.5">
            <Link
              href="/dashboard/students?needsReview=true"
              className="flex items-center gap-3 rounded-xl border border-[#eef1f6] p-3 text-xs transition hover:bg-[#f9fbfd]"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#fff5e9] text-[#b87b30]">
                <Users className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <b className="block text-[#20232c]">
                  {data.attention.needsReviewCount} siswa perlu ditinjau
                </b>
                <small className="text-[11px] text-[#727886]">
                  Tarif 0 atau kelompok kelas belum diisi
                </small>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#9195a1]" />
            </Link>

            <Link
              href={`/dashboard/payments?month=${data.selectedMonth}`}
              className="flex items-center gap-3 rounded-xl border border-[#eef1f6] p-3 text-xs transition hover:bg-[#f9fbfd]"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#f0f5fa] text-[#235F9C]">
                <Wallet className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <b className="block text-[#20232c]">
                  {data.attention.unpaidBillCount} tagihan belum lunas
                </b>
                <small className="text-[11px] text-[#727886]">
                  Pantau pembayaran bulan ini
                </small>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#9195a1]" />
            </Link>

            <Link
              href={`/dashboard/schedule?month=${data.selectedMonth}`}
              className="flex items-center gap-3 rounded-xl border border-[#eef1f6] p-3 text-xs transition hover:bg-[#f9fbfd]"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#eaf8f1] text-[#239b79]">
                <CalendarDays className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <b className="block text-[#20232c]">
                  Periksa mentor jadwal kelas
                </b>
                <small className="text-[11px] text-[#727886]">
                  {data.attention.sessionsWithoutMentorCount} sesi bulan ini belum memiliki mentor
                </small>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#9195a1]" />
            </Link>
          </div>
        </section>
      </div>

      {/* Follow-up Bills Table */}
      <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e9ebf0] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-[#20232c]">
              Tagihan yang perlu ditindaklanjuti
            </h2>
            <p className="text-xs text-[#727886]">
              Catat pembayaran begitu dana diterima.
            </p>
          </div>
          <Link
            href={`/dashboard/payments?month=${data.selectedMonth}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#235F9C] hover:underline"
          >
            Lihat semua
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#e9ebf0] bg-[#f8fafc] text-[11px] font-semibold tracking-wide text-[#6b7280] uppercase">
                <th className="px-4 py-3">Siswa</th>
                <th className="px-4 py-3">Kelas</th>
                <th className="px-4 py-3">Nominal</th>
                <th className="px-4 py-3">Sisa tagihan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1f6]">
              {data.followUpBills.map((bill) => (
                <tr key={bill.billId} className="hover:bg-[#fafbfd]">
                  <td className="px-4 py-3">
                    <b className="block font-semibold text-[#20232c]">
                      {bill.studentName}
                    </b>
                    <small className="text-[11px] text-[#727886]">
                      {bill.invoiceNumber}
                    </small>
                  </td>
                  <td className="px-4 py-3 text-[#505563]">
                    {bill.classGroupName ?? bill.programName}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-[#505563]">
                    {formatRupiah(bill.amount)}
                  </td>
                  <td className="px-4 py-3 font-semibold whitespace-nowrap text-[#20232c]">
                    {formatRupiah(bill.balance)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        bill.billStatus === "partial"
                          ? "bg-[#fff5e9] text-[#b87b30]"
                          : "bg-[#fff1f1] text-[#b73943]"
                      }`}
                    >
                      {BILL_STATUS_LABELS[bill.billStatus]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setModal({
                            type: "payment",
                            bill,
                            requestId: createRequestId(),
                          })
                        }
                        className="rounded-lg bg-[#235F9C] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#1B4B7C]"
                      >
                        Catat bayar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUpdateMonthlyFee(false);
                          setModal({ type: "edit-amount", bill });
                        }}
                        className="rounded-lg border border-[#dfe2e9] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#505563] hover:bg-[#f7f8fa]"
                      >
                        Ubah nominal
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {data.followUpBills.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-xs text-[#727886]"
                  >
                    Semua tagihan pada {monthLabel} sudah lunas atau belum ada tagihan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom Overview Bar */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e9ebf0] bg-white px-5 py-4 text-xs">
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-2.5">
            <GraduationCap className="h-5 w-5 text-[#235F9C]" />
            <div>
              <b className="block text-[#20232c]">
                {data.bottom.activeGroupCount} kelompok kelas
              </b>
              <span className="text-[11px] text-[#727886]">
                Aktif berjalan
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <CalendarDays className="h-5 w-5 text-[#239b79]" />
            <div>
              <b className="block text-[#20232c]">
                {data.bottom.scheduledSessionCount} sesi bulan ini
              </b>
              <span className="text-[11px] text-[#727886]">
                Online dan offline
              </span>
            </div>
          </div>
        </div>
        <Link
          href={`/dashboard/schedule?month=${data.selectedMonth}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe2e9] bg-white px-3.5 py-2 font-medium text-[#20232c] hover:bg-[#f7f8fa]"
        >
          Buka jadwal
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </section>

      {/* Quick Modals */}
      {modal?.type === "payment" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141d27]/40 p-4 backdrop-blur-[2px]">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-pay-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 id="quick-pay-title" className="text-base font-semibold">
                Catat pembayaran
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Tutup dialog"
                className="rounded-md p-1 text-[#9296a1] hover:text-[#20232c]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 rounded-xl bg-[#f4f8fb] p-3.5 text-xs">
              <b className="block text-[#20232c]">{modal.bill.studentName}</b>
              <p className="mt-0.5 text-[#727886]">
                {modal.bill.invoiceNumber} ·{" "}
                {modal.bill.classGroupName ?? modal.bill.programName}
              </p>
              <strong className="mt-1.5 block text-sm text-[#235F9C]">
                Sisa {formatRupiah(modal.bill.balance)}
              </strong>
            </div>

            <form action={payFormAction} className="space-y-3.5">
              <input type="hidden" name="billId" value={modal.bill.billId} />
              <input type="hidden" name="requestId" value={modal.requestId} />

              {payState.error && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2 text-xs text-[#b44954]"
                >
                  {payState.error}
                </div>
              )}

              <label className="block text-xs">
                <span className="mb-1 block font-medium text-[#3b404d]">
                  Jumlah diterima (Rp) *
                </span>
                <input
                  name="amount"
                  type="number"
                  min={1}
                  max={modal.bill.balance}
                  step={1}
                  defaultValue={modal.bill.balance}
                  required
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="block text-xs">
                  <span className="mb-1 block font-medium text-[#3b404d]">
                    Tanggal pembayaran *
                  </span>
                  <DatePicker
                    name="paidOn"
                    defaultValue={data.today}
                    required
                    ariaLabel="Tanggal pembayaran"
                  />
                </div>
                <div className="block text-xs">
                  <span className="mb-1 block font-medium text-[#3b404d]">
                    Metode pembayaran
                  </span>
                  <SelectField
                    name="method"
                    defaultValue={PAYMENT_METHODS[0]}
                    ariaLabel="Metode pembayaran"
                    options={PAYMENT_METHODS.map((m) => ({
                      value: m,
                      label: m,
                    }))}
                    className="text-xs"
                  />
                </div>
              </div>

              <label className="block text-xs">
                <span className="mb-1 block font-medium text-[#3b404d]">
                  Catatan / referensi transfer
                </span>
                <input
                  name="note"
                  placeholder="Opsional"
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                />
              </label>

              <div className="flex justify-end gap-2 border-t border-[#e9ebf0] pt-4">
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
          </section>
        </div>
      )}

      {modal?.type === "edit-amount" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141d27]/40 p-4 backdrop-blur-[2px]">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-edit-amount-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2
                id="quick-edit-amount-title"
                className="text-base font-semibold"
              >
                Ubah nominal tagihan
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Tutup dialog"
                className="rounded-md p-1 text-[#9296a1] hover:text-[#20232c]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 rounded-xl bg-[#f4f8fb] p-3.5 text-xs">
              <b className="block text-[#20232c]">{modal.bill.studentName}</b>
              <p className="mt-0.5 text-[#727886]">
                {modal.bill.invoiceNumber} · Tagihan saat ini{" "}
                {formatRupiah(modal.bill.amount)}
              </p>
            </div>

            <form action={editAmountFormAction} className="space-y-3.5">
              <input type="hidden" name="billId" value={modal.bill.billId} />

              {editAmountState.error && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2 text-xs text-[#b44954]"
                >
                  {editAmountState.error}
                </div>
              )}

              <label className="block text-xs">
                <span className="mb-1 block font-medium text-[#3b404d]">
                  Nominal tagihan baru (Rp) *
                </span>
                <input
                  name="amount"
                  type="number"
                  min={Math.max(1, modal.bill.paidAmount)}
                  max={1000000000}
                  step={1}
                  defaultValue={modal.bill.amount}
                  required
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                />
              </label>

              <label className="block text-xs">
                <span className="mb-1 block font-medium text-[#3b404d]">
                  Alasan perubahan *
                </span>
                <input
                  name="reason"
                  required
                  placeholder="Contoh: penyesuaian biaya kelas"
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs"
                />
              </label>

              {!modal.bill.isOpening && (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#3b404d] select-none">
                  <input
                    type="hidden"
                    name="updateMonthlyFee"
                    value={updateMonthlyFee ? "on" : ""}
                  />
                  <Checkbox
                    checked={updateMonthlyFee}
                    onCheckedChange={(v) => setUpdateMonthlyFee(Boolean(v))}
                    aria-label="Gunakan juga sebagai tarif bulanan siswa berikutnya"
                  />
                  Gunakan juga sebagai tarif bulanan siswa berikutnya
                </label>
              )}

              <div className="flex justify-end gap-2 border-t border-[#e9ebf0] pt-4">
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
          </section>
        </div>
      )}
    </div>
  );
}
