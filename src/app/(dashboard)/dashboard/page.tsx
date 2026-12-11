import Link from "next/link";
import { ArrowRight, CalendarDays, ClipboardList, ShieldCheck } from "lucide-react";
import { ROLE_LABELS } from "@/lib/permissions";
import { getDashboardOverview } from "@/features/dashboard/queries";
import { DashboardOverview } from "@/features/dashboard/components/dashboard-overview";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const params = await searchParams;
  const overview = await getDashboardOverview(params.month);

  if (overview.role === "mentor") {
    const { user } = overview;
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
            Menu Anda menampilkan kelas yang ditugaskan, daftar peserta, jurnal mengajar, rekap kehadiran, dan laporan grup.
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/dashboard/my-classes"
              className="inline-flex items-center gap-2 rounded-lg bg-[#235F9C] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#1B4B7C]"
            >
              <ClipboardList className="h-4 w-4" />
              Kelas saya
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/dashboard/journals"
              className="inline-flex items-center gap-2 rounded-lg border border-[#d6e2ef] bg-white px-3.5 py-2 text-xs font-medium text-[#506f8e] transition hover:bg-[#f7fafe]"
            >
              Jurnal &amp; absensi
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/dashboard/schedule"
              className="inline-flex items-center gap-2 rounded-lg border border-[#d6e2ef] bg-white px-3.5 py-2 text-xs font-medium text-[#506f8e] transition hover:bg-[#f7fafe]"
            >
              <CalendarDays className="h-4 w-4" />
              Jadwal mengajar saya
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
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

  return <DashboardOverview data={overview} />;
}
