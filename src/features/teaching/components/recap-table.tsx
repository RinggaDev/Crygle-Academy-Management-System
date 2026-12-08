"use client";

import { ClipboardList } from "lucide-react";
import type { AttendanceRecapRow } from "../rules";

export function AttendanceRecapTable({
  rows,
}: {
  rows: readonly AttendanceRecapRow[];
}) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-[#727886]">
        Persentase = Hadir ÷ total H/I/S/A dari jurnal terkirim. Draf dan kolom kosong tidak dihitung. Perlu perhatian: minimal 2 Alfa atau kehadiran di bawah 75% dari minimal 3 pertemuan tercatat.
      </p>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-[#e9ebf0] bg-white px-6 py-12 text-center">
          <ClipboardList className="h-8 w-8 text-[#9aa3b2]" />
          <h3 className="mt-3 text-sm font-semibold text-[#20232c]">
            Belum ada rekap kehadiran
          </h3>
          <p className="mt-1 text-xs text-[#727886]">
            Rekap muncul setelah jurnal dan seluruh kehadiran siswa dikirim.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#e9ebf0] bg-[#f8fafc] text-[11px] font-semibold tracking-wide text-[#6b7280] uppercase">
                  <th className="px-4 py-3">Siswa / Kelas</th>
                  <th className="px-3 py-3 text-center">H</th>
                  <th className="px-3 py-3 text-center">I</th>
                  <th className="px-3 py-3 text-center">S</th>
                  <th className="px-3 py-3 text-center">A</th>
                  <th className="px-4 py-3">Kehadiran</th>
                  <th className="px-4 py-3">Pantauan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef1f6]">
                {rows.map((r) => (
                  <tr key={`${r.classGroupId}:${r.enrollmentId}`}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#20232c]">
                        {r.studentName}
                      </div>
                      <div className="text-[11px] text-[#727886]">
                        {r.classGroupName}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center font-medium text-[#218461]">
                      {r.present}
                    </td>
                    <td className="px-3 py-3 text-center text-[#304357]">
                      {r.excused}
                    </td>
                    <td className="px-3 py-3 text-center text-[#304357]">
                      {r.sick}
                    </td>
                    <td className="px-3 py-3 text-center font-medium text-[#b44954]">
                      {r.absent}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#20232c]">
                        {r.percentage}%
                      </div>
                      <div className="text-[11px] text-[#727886]">
                        {r.total} pertemuan tercatat
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-md px-2.5 py-1 text-[11px] font-medium ${
                          r.concern
                            ? "bg-[#fff5e9] text-[#b87b30]"
                            : "bg-[#eaf8f1] text-[#218461]"
                        }`}
                      >
                        {r.concern ? "Perlu perhatian" : "Terpantau"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
