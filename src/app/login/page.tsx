import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) {
    redirect("/dashboard");
  }

  const params = await searchParams;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#f7f8fa] px-4 py-10">
      <div className="w-full max-w-[400px] rounded-2xl border border-[#e9ebf0] bg-white p-8 shadow-xs">
        <div className="mb-7 flex flex-col items-center text-center">
          <Image
            src="/crygle-academy.svg"
            alt="Crygle Academy"
            width={180}
            height={53}
            priority
          />
          <h1 className="mt-5 text-xl font-semibold tracking-tight text-[#20232c]">
            Masuk ke Workspace
          </h1>
          <p className="mt-1.5 text-xs text-[#727886]">
            Gunakan akun Founder, Admin, atau Mentor Anda.
          </p>
        </div>

        <LoginForm initialReason={params.reason} />

        <div className="mt-6 border-t border-[#e9ebf0] pt-4 text-center">
          <Link
            href="/daftar"
            className="text-xs font-medium text-[#235F9C] hover:text-[#1B4B7C]"
          >
            Formulir pendaftaran siswa baru &rarr;
          </Link>
        </div>
      </div>
    </main>
  );
}
