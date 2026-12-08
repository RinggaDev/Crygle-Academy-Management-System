"use client";

import { AlertCircle } from "lucide-react";

export default function ScheduleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-[#edc8cc] bg-[#fff4f4] p-6 text-xs text-[#b44954]"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
        <div className="space-y-2">
          <b className="block text-sm font-semibold">
            Gagal memuat halaman Jadwal kelas
          </b>
          <p>
            {error.message || "Terjadi kesalahan saat mengambil data jadwal."}
          </p>
          <button
            type="button"
            onClick={reset}
            className="rounded-lg border border-[#dfb0b6] bg-white px-3.5 py-1.5 font-medium text-[#b44954] hover:bg-[#fff9f9]"
          >
            Coba lagi
          </button>
        </div>
      </div>
    </div>
  );
}
