"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, ClipboardList, Users } from "lucide-react";
import { JOURNAL_STATE_LABELS } from "../constants";
import type {
  TeachingJournalEntry,
  TeachingMonitorWorkspaceData,
} from "../queries";
import { JournalDetailModal } from "./journal-detail-modal";
import { AttendanceRecapTable } from "./recap-table";

const MONTH_NAMES = [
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

function formatDateId(ymd: string): string {
  const dt = new Date(`${ymd}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return ymd;
  return `${dt.getUTCDate()} ${(MONTH_NAMES[dt.getUTCMonth()] ?? "").slice(0, 3)} ${dt.getUTCFullYear()}`;
}

export function TeachingMonitorWorkspace({
  workspace,
  currentFilters,
}: {
  workspace: TeachingMonitorWorkspaceData;
  currentFilters: {
    month: string;
    mentorId: string;
    classGroupId: string;
  };
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"monitor" | "recap" | "mentors">("monitor");
  const [detailJournal, setDetailJournal] =
    useState<TeachingJournalEntry | null>(null);

  function applyFilters(next: {
    month?: string;
    mentorId?: string;
    classGroupId?: string;
  }) {
    const sp = new URLSearchParams();
    const m = next.month ?? currentFilters.month;
    const mt = next.mentorId ?? currentFilters.mentorId;
    const cg = next.classGroupId ?? currentFilters.classGroupId;
    if (m) sp.set("month", m);
    if (mt) sp.set("mentor", mt);
    if (cg) sp.set("classGroup", cg);
    const qs = sp.toString();
    router.replace(qs ? `/dashboard/teaching?${qs}` : "/dashboard/teaching");
  }

  const submittedCount = workspace.journals.filter(
    (j) => j.state === "submitted"
  ).length;
  const draftCount = workspace.journals.filter(
    (j) => j.state === "draft"
  ).length;
  const concernCount = workspace.recap.filter((r) => r.concern).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#20232c]">
            Mentor &amp; kehadiran
          </h1>
          <p className="mt-0.5 text-xs text-[#727886]">
            Pemantauan jurnal pembelajaran dan rekap kehadiran seluruh kelas (hanya-baca).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            aria-label="Bulan pemantauan"
            value={currentFilters.month}
            onChange={(e) => applyFilters({ month: e.target.value })}
            className="rounded-lg border border-[#dce2ec] bg-white px-3 py-1.5 text-xs focus:border-[#235F9C] focus:outline-none"
          />
          <select
            aria-label="Filter mentor"
            value={currentFilters.mentorId}
            onChange={(e) => applyFilters({ mentorId: e.target.value })}
            className="rounded-lg border border-[#dce2ec] bg-white px-3 py-1.5 text-xs focus:border-[#235F9C] focus:outline-none"
          >
            <option value="">Semua mentor</option>
            {workspace.mentors.map((m) => (
              <option key={m.id} value={m.id}>
                {m.fullName}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter kelompok kelas"
            value={currentFilters.classGroupId}
            onChange={(e) => applyFilters({ classGroupId: e.target.value })}
            className="rounded-lg border border-[#dce2ec] bg-white px-3 py-1.5 text-xs focus:border-[#235F9C] focus:outline-none"
          >
            <option value="">Semua kelas</option>
            {workspace.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#e9ebf0] bg-white p-1.5 text-xs">
        {(
          [
            ["monitor", "Pemantauan"],
            ["recap", "Rekap kehadiran"],
            ["mentors", "Mentor & grup"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-lg px-3.5 py-2 font-medium transition ${
              tab === id
                ? "bg-[#235F9C] text-white"
                : "text-[#5e6879] hover:bg-[#f4f7fb] hover:text-[#20232c]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab: Pemantauan */}
      {tab === "monitor" && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Jurnal terkirim", submittedCount, "Absensi siap dipantau"],
              ["Draf jurnal", draftCount, "Belum dihitung ke rekap"],
              ["Belum terkirim", workspace.overdueSessions.length, "Sesi sampai hari ini"],
              ["Perlu perhatian", concernCount, "Berdasarkan rekap tercatat"],
            ].map(([label, val, sub]) => (
              <div
                key={String(label)}
                className="rounded-xl border border-[#e9ebf0] bg-white p-4"
              >
                <span className="text-xs text-[#727886]">{label}</span>
                <strong className="mt-1 block text-2xl font-semibold text-[#20232c]">
                  {val}
                </strong>
                <small className="text-[11px] text-[#8a93a4]">{sub}</small>
              </div>
            ))}
          </div>

          <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
            <div className="border-b border-[#e9ebf0] px-5 py-4">
              <h2 className="text-sm font-semibold text-[#20232c]">
                Jurnal pembelajaran
              </h2>
            </div>
            {workspace.journals.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#e9ebf0] bg-[#f8fafc] text-[11px] font-semibold tracking-wide text-[#6b7280] uppercase">
                      <th className="px-4 py-3">Pertemuan</th>
                      <th className="px-4 py-3">Mentor / Kelas</th>
                      <th className="px-4 py-3">Materi</th>
                      <th className="px-4 py-3">Kehadiran</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef1f6]">
                    {workspace.journals.map((j) => {
                      const filled = Object.values(j.attendance).filter(
                        Boolean
                      ).length;
                      return (
                        <tr key={j.id}>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#20232c]">
                              {formatDateId(j.sessionDate)}
                            </div>
                            <div className="text-[11px] text-[#727886]">
                              {j.startTime}–{j.endTime} WIB
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#20232c]">
                              {j.mentorName}
                            </div>
                            <div className="text-[11px] text-[#727886]">
                              {j.classGroupName}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[#304357]">
                            <div>{j.material || "Belum diisi"}</div>
                            <div className="text-[11px] text-[#727886]">
                              {j.submaterial}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[#304357]">
                            {filled}/{j.roster.length} peserta
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${
                                j.state === "submitted"
                                  ? "bg-[#eaf8f1] text-[#218461]"
                                  : "bg-[#eef4fb] text-[#235F9C]"
                              }`}
                            >
                              {JOURNAL_STATE_LABELS[j.state]}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => setDetailJournal(j)}
                              className="font-medium text-[#235F9C] hover:underline"
                            >
                              Lihat detail
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                <ClipboardList className="h-7 w-7 text-[#9aa3b2]" />
                <p className="mt-2 text-xs text-[#727886]">
                  Belum ada jurnal pada filter ini.
                </p>
              </div>
            )}
          </section>

          <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
            <div className="border-b border-[#e9ebf0] px-5 py-4">
              <h2 className="text-sm font-semibold text-[#20232c]">
                Pertemuan belum terkirim
              </h2>
              <p className="text-xs text-[#727886]">
                Jadwal sampai hari ini yang belum memiliki jurnal terkirim.
              </p>
            </div>
            {workspace.overdueSessions.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#e9ebf0] bg-[#f8fafc] text-[11px] font-semibold tracking-wide text-[#6b7280] uppercase">
                      <th className="px-4 py-3">Tanggal</th>
                      <th className="px-4 py-3">Kelas</th>
                      <th className="px-4 py-3">Mentor</th>
                      <th className="px-4 py-3">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef1f6]">
                    {workspace.overdueSessions.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-3">
                          {formatDateId(s.sessionDate)} · {s.startTime}–
                          {s.endTime}
                        </td>
                        <td className="px-4 py-3 font-medium text-[#20232c]">
                          {s.classGroupName}
                        </td>
                        <td className="px-4 py-3 text-[#304357]">
                          {s.mentorName}
                        </td>
                        <td className="px-4 py-3 text-[#727886]">
                          {s.journal ? "Draf belum dikirim" : "Belum ada jurnal"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-5 py-6 text-xs text-[#727886]">
                Tidak ada pertemuan tertunda pada filter ini.
              </p>
            )}
          </section>
        </div>
      )}

      {/* Tab: Rekap kehadiran */}
      {tab === "recap" && <AttendanceRecapTable rows={workspace.recap} />}

      {/* Tab: Mentor & grup */}
      {tab === "mentors" && (
        <div className="space-y-5">
          <section className="rounded-xl border border-[#e9ebf0] bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#20232c]">
                Akun mentor
              </h2>
              <a
                href="/dashboard/users"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#235F9C] hover:underline"
              >
                Kelola pengguna
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {workspace.mentors.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-[#e9ebf0] bg-[#fafbfd] p-4 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <b className="font-semibold text-[#20232c]">{m.fullName}</b>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                        m.isEnabled
                          ? "bg-[#eaf8f1] text-[#218461]"
                          : "bg-[#fff1f2] text-[#b44954]"
                      }`}
                    >
                      {m.isEnabled ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>
                  <p className="mt-1 text-[#727886]">{m.email}</p>
                  <p className="mt-2 font-medium text-[#304357]">
                    {m.assignedGroupCount} kelas ditugaskan
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
            <div className="flex items-center justify-between border-b border-[#e9ebf0] px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-[#20232c]">
                  Penugasan kelas &amp; grup WhatsApp
                </h2>
                <p className="text-xs text-[#727886]">
                  Atur mentor pengampu dan tautan grup di menu Jadwal kelas.
                </p>
              </div>
              <a
                href="/dashboard/schedule"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#235F9C] hover:underline"
              >
                Buka jadwal kelas
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#e9ebf0] bg-[#f8fafc] text-[11px] font-semibold tracking-wide text-[#6b7280] uppercase">
                    <th className="px-4 py-3">Kelompok kelas</th>
                    <th className="px-4 py-3">Mentor</th>
                    <th className="px-4 py-3">Peserta aktif</th>
                    <th className="px-4 py-3">Grup WhatsApp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1f6]">
                  {workspace.groups.map((g) => (
                    <tr key={g.id}>
                      <td className="px-4 py-3 font-semibold text-[#20232c]">
                        {g.name}
                      </td>
                      <td className="px-4 py-3 text-[#304357]">
                        {g.mentorName}
                      </td>
                      <td className="px-4 py-3 text-[#304357]">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-[#727886]" />
                          {g.activeStudentCount}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {g.whatsappGroupUrl ? (
                          <a
                            href={g.whatsappGroupUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[#235F9C] hover:underline"
                          >
                            Buka grup
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        ) : (
                          <span className="rounded bg-[#fff5e9] px-2 py-0.5 text-[11px] text-[#b87b30]">
                            Belum diisi
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {detailJournal && (
        <JournalDetailModal
          journal={detailJournal}
          onClose={() => setDetailJournal(null)}
        />
      )}
    </div>
  );
}
