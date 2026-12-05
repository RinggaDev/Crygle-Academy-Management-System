import type { Metadata } from "next";
import { PublicRegistrationForm } from "./registration-form";

export const metadata: Metadata = {
  title: "Formulir Pendaftaran Siswa Baru — Crygle Academy",
  description:
    "Daftarkan putra/putri Anda ke kelas digital Crygle Academy (Illustration, UI/UX Design, Web Programming, 3D Design).",
};

export default function DaftarPage() {
  return (
    <div className="space-y-6">
      <section className="rounded-[14px] border border-[#e3ecf5] bg-[#eef3f9] p-6 sm:p-8">
        <span className="inline-block rounded-md bg-white/85 px-2.5 py-1 text-[10px] font-semibold tracking-[1.2px] text-[#235F9C]">
          FORMULIR PENDAFTARAN KURSUS
        </span>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#304357] sm:text-[27px]">
          Daftar Kelas Crygle Academy
        </h1>
        <p className="mt-2 max-w-xl text-xs leading-relaxed text-[#64788c] sm:text-[13px]">
          Isi data siswa dan wali di bawah ini tanpa perlu masuk akun. Tim admin
          kami akan meninjau pendaftaran dan menghubungi WhatsApp wali untuk
          konfirmasi jadwal kelompok kelas serta biaya bulanan.
        </p>
      </section>

      <PublicRegistrationForm />
    </div>
  );
}
