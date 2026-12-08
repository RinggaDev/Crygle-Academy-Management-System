"use client";

import { useActionState, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Copy,
  MessageCircle,
  Search,
  Users,
  X,
} from "lucide-react";
import { saveSessionJournalAction, type TeachingActionResult } from "../actions";
import {
  ATTENDANCE_LABELS,
  ATTENDANCE_SHORT_LABELS,
  ATTENDANCE_STATUSES,
  JOURNAL_REASON_MAX_LENGTH,
  JOURNAL_TEXT_MAX_LENGTH,
  TEACHING_HOURS_MAX_LENGTH,
  type AttendanceStatus,
} from "../constants";
import type {
  MentorStudentDirectoryRow,
  MentorTeachingWorkspaceData,
  TeachingJournalEntry,
  TeachingSessionRow,
} from "../queries";
import { buildJournalBroadcastMessage } from "../rules";
import { JournalDetailModal } from "./journal-detail-modal";
import { AttendanceRecapTable } from "./recap-table";

const emptyActionState: TeachingActionResult = { ok: false, error: null };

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

const STATUS_LABELS: Record<MentorStudentDirectoryRow["status"], string> = {
  active: "Aktif",
  pending: "Menunggu",
  graduated: "Lulus",
  rejected: "Reject",
  stopped: "Nonaktif",
};

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-");
  const idx = Number(m) - 1;
  if (!y || Number.isNaN(idx) || idx < 0 || idx > 11) return ym;
  return `${MONTH_NAMES[idx]} ${y}`;
}

function formatDateId(ymd: string): string {
  const dt = new Date(`${ymd}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return ymd;
  return `${dt.getUTCDate()} ${(MONTH_NAMES[dt.getUTCMonth()] ?? "").slice(0, 3)} ${dt.getUTCFullYear()}`;
}

export type MentorWorkspaceTab =
  | "overview"
  | "students"
  | "journals"
  | "recap"
  | "broadcast";

export function MentorWorkspace({
  workspace,
  currentFilters,
  initialTab = "overview",
}: {
  workspace: MentorTeachingWorkspaceData;
  currentFilters: {
    month: string;
    classGroupId: string;
  };
  initialTab?: MentorWorkspaceTab;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<MentorWorkspaceTab>(initialTab);
  const [notice, setNotice] = useState<string | null>(null);

  // Student directory filters
  const [studentQuery, setStudentQuery] = useState("");
  const [studentStatus, setStudentStatus] = useState<string>("active");
  const [selectedStudent, setSelectedStudent] =
    useState<MentorStudentDirectoryRow | null>(null);

  // Journal editor / detail / broadcast modals
  const [editingSession, setEditingSession] =
    useState<TeachingSessionRow | null>(null);
  const [attendanceDraft, setAttendanceDraft] = useState<
    Record<string, AttendanceStatus | null>
  >({});
  const [detailJournal, setDetailJournal] =
    useState<TeachingJournalEntry | null>(null);
  const [broadcastJournal, setBroadcastJournal] =
    useState<TeachingJournalEntry | null>(null);
  const [broadcastMessage, setBroadcastMessage] = useState("");

  const [saveState, saveFormAction, savePending] = useActionState(
    async (prev: TeachingActionResult, fd: FormData) => {
      const res = await saveSessionJournalAction(prev, fd);
      if (res.ok) {
        setNotice(res.message ?? "Jurnal disimpan.");
        setEditingSession(null);
        router.refresh();
      }
      return res;
    },
    emptyActionState
  );

  function applyFilters(next: { month?: string; classGroupId?: string }) {
    const sp = new URLSearchParams();
    const m = next.month ?? currentFilters.month;
    const cg = next.classGroupId ?? currentFilters.classGroupId;
    if (m) sp.set("month", m);
    if (cg) sp.set("classGroup", cg);
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  }

  function openEditor(session: TeachingSessionRow) {
    const initialAtt: Record<string, AttendanceStatus | null> = {};
    for (const st of session.roster) {
      initialAtt[st.enrollmentId] =
        session.journal?.attendance[st.enrollmentId] ?? null;
    }
    setAttendanceDraft(initialAtt);
    setEditingSession(session);
  }

  function openBroadcast(j: TeachingJournalEntry) {
    setBroadcastJournal(j);
    setBroadcastMessage(
      buildJournalBroadcastMessage({
        classGroupName: j.classGroupName,
        sessionDate: j.sessionDate,
        startTime: j.startTime,
        endTime: j.endTime,
        mentorName: j.mentorName,
        material: j.material,
        submaterial: j.submaterial,
        indicator: j.indicator,
        obstacle: j.obstacle || null,
        solution: j.solution || null,
        note: j.note || null,
        roster: j.roster,
        attendance: j.attendance,
      })
    );
  }

  async function handleCopyBroadcast(openGroup = false) {
    try {
      await navigator.clipboard.writeText(broadcastMessage);
      setNotice("Pesan disalin. Tempel dan kirim di grup WhatsApp.");
      if (openGroup && broadcastJournal) {
        const grp = workspace.groups.find(
          (g) => g.id === broadcastJournal.classGroupId
        );
        if (grp?.whatsappGroupUrl) {
          window.open(grp.whatsappGroupUrl, "_blank", "noopener,noreferrer");
        }
      }
    } catch {
      setNotice("Salin teks secara manual, lalu buka grup WhatsApp.");
    }
  }

  const submittedJournals = workspace.sessions
    .map((s) => s.journal)
    .filter((j): j is TeachingJournalEntry => j !== null && j.state === "submitted");

  const dueSessions = workspace.sessions.filter(
    (s) =>
      s.state === "scheduled" &&
      s.sessionDate <= workspace.today &&
      s.journal?.state !== "submitted"
  );

  const concernCount = workspace.recap.filter((r) => r.concern).length;

  const filteredStudents = workspace.students.filter((st) => {
    if (
      currentFilters.classGroupId &&
      st.classGroupId !== currentFilters.classGroupId
    ) {
      return false;
    }
    if (studentStatus !== "all" && st.status !== studentStatus) {
      return false;
    }
    const q = studentQuery.trim().toLowerCase();
    if (!q) return true;
    return [st.studentName, st.grade ?? "", st.classGroupName]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });

  const isEditingFuture =
    editingSession !== null && editingSession.sessionDate > workspace.today;
  const isEditingSubmitted = editingSession?.journal?.state === "submitted";

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-semibold tracking-wider text-[#235F9C] uppercase">
            Ruang belajar Crygle
          </span>
          <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-[#20232c]">
            Halo, {workspace.mentorName.split(" ")[0]}.
          </h1>
          <p className="mt-0.5 text-xs text-[#727886]">
            {formatMonthLabel(workspace.selectedMonth)} · Seluruh waktu dalam WIB
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            aria-label="Bulan pembelajaran"
            value={currentFilters.month}
            onChange={(e) => applyFilters({ month: e.target.value })}
            className="rounded-lg border border-[#dce2ec] bg-white px-3 py-1.5 text-xs text-[#20232c] focus:border-[#235F9C] focus:outline-none"
          />
          <select
            aria-label="Filter kelompok kelas"
            value={currentFilters.classGroupId}
            onChange={(e) => applyFilters({ classGroupId: e.target.value })}
            className="rounded-lg border border-[#dce2ec] bg-white px-3 py-1.5 text-xs text-[#20232c] focus:border-[#235F9C] focus:outline-none"
          >
            <option value="">Semua kelas saya</option>
            {workspace.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#bde6d6] bg-[#eefaf4] px-4 py-3 text-xs text-[#1f6d50]"
        >
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Tutup pemberitahuan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#e9ebf0] bg-white p-1.5 text-xs">
        {(
          [
            ["overview", "Ringkasan", CalendarDays],
            ["students", "Siswa kelas saya", Users],
            ["journals", "Absensi & jurnal", ClipboardList],
            ["recap", "Rekap kehadiran", Users],
            ["broadcast", "Broadcast", MessageCircle],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-medium transition ${
              tab === id
                ? "bg-[#235F9C] text-white"
                : "text-[#5e6879] hover:bg-[#f4f7fb] hover:text-[#20232c]"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab: Ringkasan */}
      {tab === "overview" && (
        <div className="space-y-5">
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#dce6f2] bg-[#eef3f9] p-6">
            <div>
              <span className="text-[10px] font-semibold tracking-wider text-[#235F9C] uppercase">
                Pertemuan berikutnya
              </span>
              <h2 className="mt-1 text-lg font-semibold text-[#20232c]">
                {workspace.nextSession
                  ? workspace.nextSession.classGroupName
                  : "Belum ada jadwal berikutnya"}
              </h2>
              <p className="mt-0.5 text-xs text-[#5e6879]">
                {workspace.nextSession
                  ? `${formatDateId(workspace.nextSession.sessionDate)} · ${workspace.nextSession.startTime}–${workspace.nextSession.endTime} WIB`
                  : "Pilih bulan lain atau minta Admin/Founder menambahkan jadwal kelas."}
              </p>
            </div>
            {workspace.nextSession && (
              <button
                type="button"
                onClick={() => openEditor(workspace.nextSession!)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C]"
              >
                Siapkan jurnal
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </section>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Kelas ditugaskan", workspace.groups.length, "Dikelola Founder/Admin"],
              ["Jurnal terkirim", submittedJournals.length, formatMonthLabel(workspace.selectedMonth)],
              ["Belum terkirim", dueSessions.length, "Jadwal sampai hari ini"],
              ["Perlu perhatian", concernCount, "Siswa dari kehadiran tercatat"],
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

          <section className="rounded-xl border border-[#e9ebf0] bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#20232c]">
                Kelas &amp; peserta saya
              </h2>
              <button
                type="button"
                onClick={() => setTab("students")}
                className="text-xs font-medium text-[#235F9C] hover:underline"
              >
                Semua siswa
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {workspace.groups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    applyFilters({ classGroupId: g.id });
                    setTab("students");
                  }}
                  className="rounded-xl border border-[#e2e8f0] bg-[#fafbfd] p-4 text-left transition hover:border-[#235F9C]"
                >
                  <div className="font-semibold text-[#20232c]">{g.name}</div>
                  <div className="mt-0.5 text-[11px] text-[#727886]">
                    {g.programName}
                  </div>
                  <div className="mt-3 text-xs font-medium text-[#235F9C]">
                    {g.activeStudentCount} siswa aktif
                  </div>
                </button>
              ))}
              {workspace.groups.length === 0 && (
                <p className="text-xs text-[#727886]">
                  Belum ada kelompok kelas yang ditugaskan kepada Anda.
                </p>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-[#e9ebf0] bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#20232c]">
                Pertemuan perlu dilengkapi
              </h2>
              <button
                type="button"
                onClick={() => setTab("journals")}
                className="text-xs font-medium text-[#235F9C] hover:underline"
              >
                Semua pertemuan
              </button>
            </div>
            {dueSessions.length > 0 ? (
              <div className="divide-y divide-[#eef1f6]">
                {dueSessions.slice(0, 5).map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div>
                      <b className="font-semibold text-[#20232c]">
                        {s.classGroupName}
                      </b>
                      <p className="text-[#727886]">
                        {formatDateId(s.sessionDate)} · {s.startTime}–{s.endTime}{" "}
                        WIB · {s.roster.length} peserta
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditor(s)}
                      className="rounded-lg border border-[#d6e2ef] px-3 py-1.5 font-medium text-[#235F9C] hover:bg-[#f7fafe]"
                    >
                      Isi jurnal
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#727886]">
                Tidak ada jurnal tertunda sampai hari ini.
              </p>
            )}
          </section>
        </div>
      )}

      {/* Tab: Siswa kelas saya (from mentor_class_students) */}
      {tab === "students" && (
        <section className="space-y-4 rounded-xl border border-[#e9ebf0] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#20232c]">
                Peserta kelas saya
              </h2>
              <p className="text-xs text-[#727886]">
                Data peserta dari penugasan kelas Anda (tanpa informasi tagihan atau kontak wali).
              </p>
            </div>
            <span className="rounded-md bg-[#eef3f9] px-2.5 py-1 text-xs font-medium text-[#235F9C]">
              {filteredStudents.length} siswa
            </span>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-[#8a93a4]" />
              <input
                type="search"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="Cari nama, tingkat, atau kelas…"
                className="w-full rounded-lg border border-[#dce2ec] py-1.5 pr-3 pl-8 text-xs focus:border-[#235F9C] focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter status peserta"
              value={studentStatus}
              onChange={(e) => setStudentStatus(e.target.value)}
              className="rounded-lg border border-[#dce2ec] px-3 py-1.5 text-xs focus:border-[#235F9C] focus:outline-none"
            >
              <option value="active">Aktif</option>
              <option value="pending">Menunggu</option>
              <option value="graduated">Lulus</option>
              <option value="rejected">Reject</option>
              <option value="stopped">Nonaktif</option>
              <option value="all">Semua status</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#e9ebf0] bg-[#f8fafc] text-[11px] font-semibold tracking-wide text-[#6b7280] uppercase">
                  <th className="px-4 py-3">Nama siswa</th>
                  <th className="px-4 py-3">Kelompok kelas</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Mulai mengikuti</th>
                  <th className="px-4 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef1f6]">
                {filteredStudents.map((st) => (
                  <tr key={st.enrollmentId}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#20232c]">
                        {st.studentName}
                      </div>
                      <div className="text-[11px] text-[#727886]">
                        {st.grade || "Tingkat belum dicatat"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#304357]">
                      {st.classGroupName}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${
                          st.status === "active"
                            ? "bg-[#eaf8f1] text-[#218461]"
                            : st.status === "graduated"
                              ? "bg-[#eef4fb] text-[#235F9C]"
                              : "bg-[#fff5e9] text-[#b87b30]"
                        }`}
                      >
                        {STATUS_LABELS[st.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#304357]">
                      {st.courseStartedOn
                        ? formatDateId(st.courseStartedOn)
                        : st.startMonth
                          ? formatMonthLabel(st.startMonth.slice(0, 7))
                          : "Belum dicatat"}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setSelectedStudent(st)}
                        className="font-medium text-[#235F9C] hover:underline"
                      >
                        Detail peserta
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredStudents.length === 0 && (
              <p className="py-8 text-center text-xs text-[#727886]">
                Tidak ada siswa pada filter ini.
              </p>
            )}
          </div>
        </section>
      )}

      {/* Tab: Absensi & jurnal */}
      {tab === "journals" && (
        <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
          <div className="flex items-center justify-between border-b border-[#e9ebf0] px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-[#20232c]">
                Pertemuan &amp; jurnal
              </h2>
              <p className="text-xs text-[#727886]">
                Hadir, Izin, Sakit, Alfa dicatat secara eksplisit. Data kosong bukan Alfa.
              </p>
            </div>
            <span className="rounded-md bg-[#eef3f9] px-2.5 py-1 text-xs font-medium text-[#235F9C]">
              {workspace.sessions.length} sesi
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#e9ebf0] bg-[#f8fafc] text-[11px] font-semibold tracking-wide text-[#6b7280] uppercase">
                  <th className="px-4 py-3">Tanggal / Waktu</th>
                  <th className="px-4 py-3">Kelas</th>
                  <th className="px-4 py-3">Lokasi</th>
                  <th className="px-4 py-3">Status jurnal</th>
                  <th className="px-4 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef1f6]">
                {workspace.sessions.map((s) => {
                  const j = s.journal;
                  const isCancelled = s.state === "cancelled";
                  return (
                    <tr key={s.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#20232c]">
                          {formatDateId(s.sessionDate)}
                        </div>
                        <div className="text-[11px] text-[#727886]">
                          {s.startTime}–{s.endTime} WIB
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#20232c]">
                          {s.classGroupName}
                        </div>
                        <div className="text-[11px] text-[#727886]">
                          {s.roster.length} peserta
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#304357]">
                        <div>{s.mode === "online" ? "Online" : "Offline"}</div>
                        <div className="text-[11px] text-[#727886]">
                          {s.room || "Belum diatur"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            isCancelled
                              ? "bg-[#fff1f2] text-[#b44954]"
                              : j?.state === "submitted"
                                ? "bg-[#eaf8f1] text-[#218461]"
                                : j
                                  ? "bg-[#eef4fb] text-[#235F9C]"
                                  : "bg-[#f3f4f6] text-[#6b7280]"
                          }`}
                        >
                          {isCancelled
                            ? "Dibatalkan"
                            : j?.state === "submitted"
                              ? "Terkirim"
                              : j
                                ? "Draf"
                                : "Belum diisi"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {!isCancelled && (
                            <button
                              type="button"
                              onClick={() => openEditor(s)}
                              className="rounded-lg border border-[#d6e2ef] px-2.5 py-1 font-medium text-[#235F9C] hover:bg-[#f7fafe]"
                            >
                              {j?.state === "submitted"
                                ? "Koreksi"
                                : "Isi jurnal"}
                            </button>
                          )}
                          {j && (
                            <button
                              type="button"
                              onClick={() => setDetailJournal(j)}
                              className="font-medium text-[#506f8e] hover:underline"
                            >
                              Detail
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {workspace.sessions.length === 0 && (
              <p className="py-10 text-center text-xs text-[#727886]">
                Belum ada pertemuan pada bulan ini.
              </p>
            )}
          </div>
        </section>
      )}

      {/* Tab: Rekap kehadiran */}
      {tab === "recap" && <AttendanceRecapTable rows={workspace.recap} />}

      {/* Tab: Broadcast */}
      {tab === "broadcast" && (
        <section className="rounded-xl border border-[#e9ebf0] bg-white p-5">
          <h2 className="text-sm font-semibold text-[#20232c]">
            Laporan untuk grup kelas
          </h2>
          <p className="mt-0.5 text-xs text-[#727886]">
            Pilih jurnal terkirim, tinjau teks laporan, lalu salin dan buka grup WhatsApp.
          </p>

          <div className="mt-4 divide-y divide-[#eef1f6]">
            {submittedJournals.map((j) => (
              <div
                key={j.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div>
                  <b className="font-semibold text-[#20232c]">
                    {j.classGroupName}
                  </b>
                  <p className="text-[#727886]">
                    {formatDateId(j.sessionDate)} · {j.material}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openBroadcast(j)}
                  className="rounded-lg border border-[#d6e2ef] px-3 py-1.5 font-medium text-[#235F9C] hover:bg-[#f7fafe]"
                >
                  Siapkan pesan
                </button>
              </div>
            ))}
            {submittedJournals.length === 0 && (
              <p className="py-8 text-center text-xs text-[#727886]">
                Belum ada jurnal terkirim pada bulan ini.
              </p>
            )}
          </div>
        </section>
      )}

      {/* Modal: Student Detail (allowed columns only) */}
      {selectedStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setSelectedStudent(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Detail peserta kelas"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#eef1f6] pb-3">
              <div>
                <span className="text-[10px] font-semibold tracking-wider text-[#235F9C] uppercase">
                  Peserta kelas
                </span>
                <h2 className="mt-0.5 text-lg font-semibold text-[#20232c]">
                  {selectedStudent.studentName}
                </h2>
                <p className="text-xs text-[#727886]">
                  {selectedStudent.classGroupName} · {selectedStudent.programName}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setSelectedStudent(null)}
              >
                <X className="h-5 w-5 text-[#727886]" />
              </button>
            </div>

            <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-[#727886]">Tingkat</dt>
                <dd className="mt-0.5 font-medium text-[#20232c]">
                  {selectedStudent.grade || "Belum dicatat"}
                </dd>
              </div>
              <div>
                <dt className="text-[#727886]">Status</dt>
                <dd className="mt-0.5 font-medium text-[#20232c]">
                  {STATUS_LABELS[selectedStudent.status]}
                </dd>
              </div>
              <div>
                <dt className="text-[#727886]">Tanggal pendaftaran</dt>
                <dd className="mt-0.5 font-medium text-[#20232c]">
                  {selectedStudent.registeredOn
                    ? formatDateId(selectedStudent.registeredOn)
                    : "Belum dicatat"}
                </dd>
              </div>
              <div>
                <dt className="text-[#727886]">Mulai kelas</dt>
                <dd className="mt-0.5 font-medium text-[#20232c]">
                  {selectedStudent.courseStartedOn
                    ? formatDateId(selectedStudent.courseStartedOn)
                    : selectedStudent.startMonth
                      ? formatMonthLabel(selectedStudent.startMonth.slice(0, 7))
                      : "Belum dicatat"}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      )}

      {/* Modal: Journal & Attendance Editor */}
      {editingSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !savePending && setEditingSession(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Form absensi dan jurnal"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#eef1f6] pb-4">
              <div>
                <span className="text-[10px] font-semibold tracking-wider text-[#235F9C] uppercase">
                  Absensi &amp; jurnal
                </span>
                <h2 className="mt-0.5 text-lg font-semibold text-[#20232c]">
                  {editingSession.classGroupName}
                </h2>
                <p className="text-xs text-[#727886]">
                  {formatDateId(editingSession.sessionDate)} ·{" "}
                  {editingSession.startTime}–{editingSession.endTime} WIB
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setEditingSession(null)}
              >
                <X className="h-5 w-5 text-[#727886]" />
              </button>
            </div>

            {saveState.error && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2.5 text-xs text-[#b44954]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                {saveState.error}
              </div>
            )}

            <form action={saveFormAction} className="mt-4 space-y-4">
              <input type="hidden" name="sessionId" value={editingSession.id} />
              <input
                type="hidden"
                name="expectedUpdatedAt"
                value={editingSession.journal?.updatedAt ?? ""}
              />
              <input
                type="hidden"
                name="attendanceJson"
                value={JSON.stringify(attendanceDraft)}
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Materi
                  </span>
                  <textarea
                    name="material"
                    rows={2}
                    maxLength={JOURNAL_TEXT_MAX_LENGTH}
                    defaultValue={editingSession.journal?.material ?? ""}
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Sub materi
                  </span>
                  <textarea
                    name="submaterial"
                    rows={2}
                    maxLength={JOURNAL_TEXT_MAX_LENGTH}
                    defaultValue={editingSession.journal?.submaterial ?? ""}
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Indikator sukses
                  </span>
                  <textarea
                    name="indicator"
                    rows={2}
                    maxLength={JOURNAL_TEXT_MAX_LENGTH}
                    defaultValue={editingSession.journal?.indicator ?? ""}
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Jumlah JP (opsional, maks {TEACHING_HOURS_MAX_LENGTH} karakter)
                  </span>
                  <input
                    name="teachingHours"
                    maxLength={TEACHING_HOURS_MAX_LENGTH}
                    placeholder="Contoh: 2 JP"
                    defaultValue={editingSession.journal?.teachingHours ?? ""}
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Kendala (opsional)
                  </span>
                  <input
                    name="obstacle"
                    maxLength={JOURNAL_TEXT_MAX_LENGTH}
                    defaultValue={editingSession.journal?.obstacle ?? ""}
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Penanganan (opsional)
                  </span>
                  <input
                    name="solution"
                    maxLength={JOURNAL_TEXT_MAX_LENGTH}
                    defaultValue={editingSession.journal?.solution ?? ""}
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Catatan untuk wali (opsional)
                  </span>
                  <input
                    name="note"
                    maxLength={JOURNAL_TEXT_MAX_LENGTH}
                    defaultValue={editingSession.journal?.note ?? ""}
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                  />
                </label>
              </div>

              <div className="space-y-2 border-t border-[#eef1f6] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[#20232c]">
                      Daftar hadir ({editingSession.roster.length} peserta)
                    </h3>
                    <p className="text-[11px] text-[#727886]">
                      {
                        Object.values(attendanceDraft).filter((v) => v !== null)
                          .length
                      }{" "}
                      sudah diisi · kolom kosong bukan Alfa
                    </p>
                  </div>
                  {editingSession.roster.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const next: Record<string, AttendanceStatus | null> = {};
                        for (const s of editingSession.roster) {
                          next[s.enrollmentId] = "present";
                        }
                        setAttendanceDraft(next);
                      }}
                      className="rounded-lg border border-[#d6e2ef] px-3 py-1 text-[11px] font-medium text-[#235F9C] hover:bg-[#f7fafe]"
                    >
                      Tandai semua Hadir
                    </button>
                  )}
                </div>

                {editingSession.roster.length === 0 && (
                  <p className="rounded-lg border border-[#f5d5a7] bg-[#fffaf0] px-3 py-2 text-xs text-[#9a6324]">
                    Belum ada siswa aktif pada jadwal ini. Hubungi Admin/Founder.
                  </p>
                )}

                <div className="divide-y divide-[#eef1f6] rounded-xl border border-[#e9ebf0]">
                  {editingSession.roster.map((st) => (
                    <div
                      key={st.enrollmentId}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-medium text-[#20232c]">
                        {st.studentName}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {ATTENDANCE_STATUSES.map((status) => {
                          const checked =
                            attendanceDraft[st.enrollmentId] === status;
                          return (
                            <button
                              key={status}
                              type="button"
                              onClick={() =>
                                setAttendanceDraft((prev) => ({
                                  ...prev,
                                  [st.enrollmentId]: status,
                                }))
                              }
                              className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                                checked
                                  ? "border-[#235F9C] bg-[#235F9C] text-white"
                                  : "border-[#dce2ec] bg-white text-[#5e6879] hover:bg-[#f4f7fb]"
                              }`}
                            >
                              {ATTENDANCE_SHORT_LABELS[status]} ·{" "}
                              {ATTENDANCE_LABELS[status]}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {isEditingSubmitted && (
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#8a323c]">
                    Alasan koreksi jurnal terkirim (wajib)
                  </span>
                  <textarea
                    name="reason"
                    required
                    rows={2}
                    maxLength={JOURNAL_REASON_MAX_LENGTH}
                    placeholder="Contoh: koreksi status kehadiran siswa"
                    className="w-full rounded-lg border border-[#e3b8bd] px-3 py-2 text-xs focus:border-[#b44954] focus:outline-none"
                  />
                </label>
              )}

              {isEditingFuture && (
                <p className="text-[11px] text-[#9a6324]">
                  Pertemuan mendatang hanya dapat disimpan sebagai draf.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#eef1f6] pt-4">
                <button
                  type="button"
                  onClick={() => setEditingSession(null)}
                  className="rounded-lg border border-[#dce2ec] px-4 py-2 text-xs font-medium text-[#304357]"
                >
                  Tutup
                </button>
                {!isEditingSubmitted && (
                  <button
                    type="submit"
                    name="submit"
                    value="false"
                    disabled={savePending}
                    className="rounded-lg border border-[#d6e2ef] bg-white px-4 py-2 text-xs font-medium text-[#235F9C] hover:bg-[#f7fafe] disabled:opacity-50"
                  >
                    Simpan draf
                  </button>
                )}
                <button
                  type="submit"
                  name="submit"
                  value="true"
                  disabled={
                    savePending ||
                    isEditingFuture ||
                    editingSession.roster.length === 0
                  }
                  className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-50"
                >
                  {savePending
                    ? "Menyimpan…"
                    : isEditingSubmitted
                      ? "Simpan koreksi"
                      : "Kirim jurnal & absensi"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {detailJournal && (
        <JournalDetailModal
          journal={detailJournal}
          onClose={() => setDetailJournal(null)}
        />
      )}

      {/* Modal: Broadcast WhatsApp */}
      {broadcastJournal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setBroadcastJournal(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Laporan grup kelas"
            className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#eef1f6] pb-3">
              <div>
                <h2 className="text-lg font-semibold text-[#20232c]">
                  Laporan grup kelas
                </h2>
                <p className="text-xs text-[#727886]">
                  Tujuan: <b>{broadcastJournal.classGroupName}</b>
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setBroadcastJournal(null)}
              >
                <X className="h-5 w-5 text-[#727886]" />
              </button>
            </div>

            <label className="mt-4 block">
              <span className="mb-1 block text-xs font-medium text-[#304357]">
                Tinjau dan edit pesan
              </span>
              <textarea
                rows={14}
                value={broadcastMessage}
                onChange={(e) => setBroadcastMessage(e.target.value)}
                className="w-full rounded-lg border border-[#dce2ec] p-3 text-xs focus:border-[#235F9C] focus:outline-none"
              />
            </label>

            <p className="mt-2 text-[11px] text-[#727886]">
              Salin pesan, buka grup WhatsApp kelas, lalu tempel dan kirim sendiri.
            </p>

            {(() => {
              const grp = workspace.groups.find(
                (g) => g.id === broadcastJournal.classGroupId
              );
              const url = grp?.whatsappGroupUrl;
              return (
                <>
                  {!url && (
                    <p className="mt-2 rounded-lg border border-[#f5d5a7] bg-[#fffaf0] px-3 py-2 text-xs text-[#9a6324]">
                      Tautan grup WhatsApp belum diisi pada kelompok kelas ini.
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyBroadcast(false)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce2ec] px-3.5 py-2 text-xs font-medium text-[#304357]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Salin pesan
                    </button>
                    <button
                      type="button"
                      disabled={!url}
                      onClick={() => handleCopyBroadcast(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#235F9C] px-3.5 py-2 text-xs font-medium text-white disabled:opacity-50"
                    >
                      Salin &amp; buka grup
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </>
              );
            })()}
          </section>
        </div>
      )}
    </div>
  );
}
