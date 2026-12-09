import Link from "next/link";
import { ArrowRight, CalendarDays, Mail, ShieldCheck, Upload, UserCog, Users, Wallet } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { can, ROLE_LABELS } from "@/lib/permissions";

export default async function DashboardPage() {
  const user = await requireAuth();

  return (
    <div className="space-y-6">
      <section className="rounded-[14px] border border-[#e3ecf5] bg-[#eef3f9] p-7 md:p-9">
        <span className="inline-flex items-center rounded-md bg-white/80 px-2.5 py-1 text-[11px] font-medium text-[#688aad]">
          {ROLE_LABELS[user.role]}
        </span>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#304357]">
          Selamat datang, {user.fullName}
        </h1>
        <p className="mt-2 max-w-xl text-xs leading-relaxed text-[#708295]">
          {user.role === "mentor"
            ? "Menu Anda menampilkan kelas yang ditugaskan, daftar peserta, jurnal mengajar, rekap kehadiran, dan laporan grup."
            : "Gunakan menu di sebelah kiri untuk mengelola operasional Crygle Academy."}
        </p>

        <div className="mt-5 flex flex-wrap gap-3">
          {can(user.role, "admissions:approve") && (
            <Link
              href="/dashboard/admissions"
              className="inline-flex items-center gap-2 rounded-lg bg-[#235F9C] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#1B4B7C]"
            >
              <Mail className="h-4 w-4" />
              Kotak masuk pendaftaran
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}

          {can(user.role, "students:write") && (
            <Link
              href="/dashboard/students"
              className="inline-flex items-center gap-2 rounded-lg border border-[#d6e2ef] bg-white px-3.5 py-2 text-xs font-medium text-[#506f8e] transition hover:bg-[#f7fafe]"
            >
              <Users className="h-4 w-4" />
              Data siswa
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}

          {can(user.role, "students:import") && (
            <Link
              href="/dashboard/students/import"
              className="inline-flex items-center gap-2 rounded-lg border border-[#d6e2ef] bg-white px-3.5 py-2 text-xs font-medium text-[#506f8e] transition hover:bg-[#f7fafe]"
            >
              <Upload className="h-4 w-4" />
              Impor Excel siswa
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}

          {can(user.role, "payments:record") && (
            <Link
              href="/dashboard/payments"
              className="inline-flex items-center gap-2 rounded-lg border border-[#d6e2ef] bg-white px-3.5 py-2 text-xs font-medium text-[#506f8e] transition hover:bg-[#f7fafe]"
            >
              <Wallet className="h-4 w-4" />
              Pembayaran &amp; invoice
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}

          {(can(user.role, "schedule:manage") ||
            can(user.role, "teaching:write_own")) && (
            <Link
              href="/dashboard/schedule"
              className="inline-flex items-center gap-2 rounded-lg border border-[#d6e2ef] bg-white px-3.5 py-2 text-xs font-medium text-[#506f8e] transition hover:bg-[#f7fafe]"
            >
              <CalendarDays className="h-4 w-4" />
              {can(user.role, "schedule:manage")
                ? "Jadwal kelas"
                : "Jadwal mengajar saya"}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}

          {can(user.role, "teaching:write_own") && (
            <Link
              href="/dashboard/journals"
              className="inline-flex items-center gap-2 rounded-lg bg-[#235F9C] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#1B4B7C]"
            >
              Jurnal &amp; absensi
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}

          {can(user.role, "teaching:monitor") && (
            <Link
              href="/dashboard/teaching"
              className="inline-flex items-center gap-2 rounded-lg border border-[#d6e2ef] bg-white px-3.5 py-2 text-xs font-medium text-[#506f8e] transition hover:bg-[#f7fafe]"
            >
              Mentor &amp; kehadiran
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}

          {can(user.role, "finance:manage") && (
            <Link
              href="/dashboard/finance"
              className="inline-flex items-center gap-2 rounded-lg border border-[#d6e2ef] bg-white px-3.5 py-2 text-xs font-medium text-[#506f8e] transition hover:bg-[#f7fafe]"
            >
              Keuangan
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}

          {can(user.role, "exports:run") && (
            <Link
              href="/dashboard/exports"
              className="inline-flex items-center gap-2 rounded-lg border border-[#d6e2ef] bg-white px-3.5 py-2 text-xs font-medium text-[#506f8e] transition hover:bg-[#f7fafe]"
            >
              Ekspor laporan
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}

          {can(user.role, "users:manage") && (
            <Link
              href="/dashboard/users"
              className="inline-flex items-center gap-2 rounded-lg border border-[#d6e2ef] bg-white px-3.5 py-2 text-xs font-medium text-[#506f8e] transition hover:bg-[#f7fafe]"
            >
              <UserCog className="h-4 w-4" />
              Kelola pengguna &amp; peran
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-[#e9ebf0] bg-white p-6">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-[#20232c]">
          <ShieldCheck className="h-4 w-4 text-[#239b79]" />
          Status akses akun
        </div>
        <dl className="mt-4 grid gap-4 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-[#727886]">Nama</dt>
            <dd className="mt-1 font-medium text-[#20232c]">{user.fullName}</dd>
          </div>
          <div>
            <dt className="text-[#727886]">Email</dt>
            <dd className="mt-1 font-medium text-[#20232c]">{user.email}</dd>
          </div>
          <div>
            <dt className="text-[#727886]">Peran</dt>
            <dd className="mt-1 font-medium text-[#20232c]">{ROLE_LABELS[user.role]}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
