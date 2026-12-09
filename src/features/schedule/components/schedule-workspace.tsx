"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  FileText,
  Layers,
  MapPin,
  Plus,
  Search,
  Video,
  X,
} from "lucide-react";
import {
  cancelClassSessionAction,
  generateClassSessionsAction,
  rescheduleClassSessionAction,
  saveClassGroupAction,
  type ScheduleActionResult,
} from "../actions";
import {
  SESSION_STATE_LABELS,
  WEEKDAY_OPTIONS,
  type SessionState,
} from "../constants";
import type {
  ClassGroupOption,
  ScheduleSessionRow,
  ScheduleWorkspaceData,
} from "../queries";

const emptyActionState: ScheduleActionResult = { ok: false, error: null };

const MONTH_NAMES_ID = [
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

const SHORT_DAY_NAMES_ID = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-");
  const idx = Number(m) - 1;
  if (!y || Number.isNaN(idx) || idx < 0 || idx > 11) return ym;
  return `${MONTH_NAMES_ID[idx]} ${y}`;
}

function formatSessionDateLabel(ymd: string): string {
  const dt = new Date(`${ymd}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return ymd;
  const dayName = SHORT_DAY_NAMES_ID[dt.getUTCDay()] ?? "";
  const day = String(dt.getUTCDate()).padStart(2, "0");
  const month = MONTH_NAMES_ID[dt.getUTCMonth()] ?? "";
  return `${dayName}, ${day} ${month.slice(0, 3)} ${dt.getUTCFullYear()}`;
}

function getMonthGridDays(ym: string): {
  leadingBlanks: number;
  days: string[];
} {
  const year = Number(ym.slice(0, 4));
  const month = Number(ym.slice(5, 7));
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const lastDate = new Date(Date.UTC(year, month, 0)).getUTCDate();
  // Monday = 0, ..., Sunday = 6
  const leadingBlanks = (firstDay.getUTCDay() + 6) % 7;
  const days: string[] = [];
  for (let d = 1; d <= lastDate; d += 1) {
    days.push(`${ym}-${String(d).padStart(2, "0")}`);
  }
  return { leadingBlanks, days };
}

function getMonthWeeks(ym: string): string[][] {
  const { leadingBlanks, days } = getMonthGridDays(ym);
  const cells: (string | null)[] = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...days,
  ];
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  const weeks: string[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7).map((c) => c ?? ""));
  }
  return weeks;
}

function SessionStateBadge({ state }: { state: SessionState }) {
  if (state === "cancelled") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-[#fff1f2] px-2 py-0.5 text-[11px] font-medium text-[#b44954]">
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
        {SESSION_STATE_LABELS[state]}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-[#eaf8f1] px-2 py-0.5 text-[11px] font-medium text-[#218461]">
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {SESSION_STATE_LABELS[state]}
    </span>
  );
}

type ModalState =
  | null
  | { type: "groups"; editing?: ClassGroupOption | null; creating?: boolean }
  | { type: "generate" }
  | { type: "session"; session: ScheduleSessionRow };

export function ScheduleWorkspace({
  workspace,
  currentFilters,
}: {
  workspace: ScheduleWorkspaceData;
  currentFilters: {
    month: string;
    classGroupId: string;
    mentorId: string;
    q: string;
  };
}) {
  const router = useRouter();
  const [viewTab, setViewTab] = useState<"calendar" | "list">("calendar");
  const [calendarScale, setCalendarScale] = useState<"month" | "week">("month");
  const [selectedWeekIndex, setSelectedWeekIndex] = useState(0);
  const [modal, setModal] = useState<ModalState>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [searchDraft, setSearchDraft] = useState(currentFilters.q);
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Selected class group in recurring generator to auto-hint mentor
  const [genGroupId, setGenGroupId] = useState<string>("");
  const [genMentorId, setGenMentorId] = useState<string>("");

  const [groupState, groupFormAction, groupPending] = useActionState(
    async (prev: ScheduleActionResult, fd: FormData) => {
      const res = await saveClassGroupAction(prev, fd);
      if (res.ok) {
        setNotice(res.message ?? "Kelompok kelas disimpan.");
        setModal({ type: "groups", editing: null, creating: false });
        router.refresh();
      }
      return res;
    },
    emptyActionState
  );

  const [genState, genFormAction, genPending] = useActionState(
    async (prev: ScheduleActionResult, fd: FormData) => {
      const res = await generateClassSessionsAction(prev, fd);
      if (res.ok) {
        setNotice(res.message ?? "Jadwal berulang dibuat.");
        setModal(null);
        router.refresh();
      }
      return res;
    },
    emptyActionState
  );

  const [rescheduleState, rescheduleFormAction, reschedulePending] =
    useActionState(async (prev: ScheduleActionResult, fd: FormData) => {
      const res = await rescheduleClassSessionAction(prev, fd);
      if (res.ok) {
        setNotice(res.message ?? "Sesi jadwal diperbarui.");
        setModal(null);
        setConfirmCancel(false);
        router.refresh();
      }
      return res;
    }, emptyActionState);

  const [cancelState, cancelFormAction, cancelPending] = useActionState(
    async (prev: ScheduleActionResult, fd: FormData) => {
      const res = await cancelClassSessionAction(prev, fd);
      if (res.ok) {
        setNotice(res.message ?? "Sesi jadwal dibatalkan.");
        setModal(null);
        setConfirmCancel(false);
        router.refresh();
      }
      return res;
    },
    emptyActionState
  );

  function applyFilters(next: {
    month?: string;
    classGroupId?: string;
    mentorId?: string;
    q?: string;
  }) {
    const sp = new URLSearchParams();
    const m = next.month ?? currentFilters.month;
    const cg = next.classGroupId ?? currentFilters.classGroupId;
    const mt = next.mentorId ?? currentFilters.mentorId;
    const q = next.q ?? searchDraft;

    if (m) sp.set("month", m);
    if (cg) sp.set("classGroup", cg);
    if (mt) sp.set("mentor", mt);
    if (q.trim()) sp.set("q", q.trim());

    const qs = sp.toString();
    router.replace(qs ? `/dashboard/schedule?${qs}` : "/dashboard/schedule");
  }

  const scheduledCount = workspace.sessions.filter(
    (s) => s.state === "scheduled"
  ).length;
  const cancelledCount = workspace.sessions.filter(
    (s) => s.state === "cancelled"
  ).length;

  const { leadingBlanks, days } = getMonthGridDays(workspace.selectedMonth);
  const weeks = getMonthWeeks(workspace.selectedMonth);
  const safeWeekIndex = Math.min(selectedWeekIndex, Math.max(0, weeks.length - 1));
  const activeWeekDays = weeks[safeWeekIndex] ?? [];

  const sessionsByDate = new Map<string, ScheduleSessionRow[]>();
  for (const s of workspace.sessions) {
    const arr = sessionsByDate.get(s.sessionDate) ?? [];
    arr.push(s);
    sessionsByDate.set(s.sessionDate, arr);
  }

  const activeGroups = workspace.classGroups.filter((g) => g.isActive);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#20232c]">
            {workspace.canManage ? "Jadwal kelas" : "Jadwal mengajar saya"}
          </h1>
          <p className="mt-0.5 text-xs text-[#727886]">
            Periode {formatMonthLabel(workspace.selectedMonth)} · Waktu Indonesia Barat (WIB)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/schedule/pdf?${new URLSearchParams({
              month: currentFilters.month,
              ...(currentFilters.classGroupId
                ? { classGroup: currentFilters.classGroupId }
                : {}),
              ...(currentFilters.mentorId
                ? { mentor: currentFilters.mentorId }
                : {}),
              ...(currentFilters.q ? { q: currentFilters.q } : {}),
            }).toString()}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6e2ef] bg-white px-3.5 py-2 text-xs font-medium text-[#304357] transition hover:bg-[#f7fafe]"
          >
            <Download className="h-3.5 w-3.5 text-[#235F9C]" />
            Unduh PDF jadwal
          </a>
          {workspace.canManage && (
            <>
              <button
                type="button"
                onClick={() =>
                  setModal({ type: "groups", editing: null, creating: false })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6e2ef] bg-white px-3.5 py-2 text-xs font-medium text-[#304357] transition hover:bg-[#f7fafe]"
              >
                <Layers className="h-3.5 w-3.5 text-[#235F9C]" />
                Kelompok kelas ({workspace.classGroups.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  const defaultGroup = activeGroups[0];
                  setGenGroupId(defaultGroup?.id ?? "");
                  setGenMentorId(defaultGroup?.mentorId ?? "");
                  setModal({ type: "generate" });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#235F9C] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#1B4B7C]"
              >
                <Plus className="h-3.5 w-3.5" />
                Buat jadwal berulang
              </button>
            </>
          )}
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
            className="text-[#1f6d50]/70 hover:text-[#1f6d50]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* View Switcher & Filters */}
      <section className="rounded-xl border border-[#e9ebf0] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#e2e7ef] bg-[#f7f9fc] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewTab("calendar")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                  viewTab === "calendar"
                    ? "bg-white text-[#235F9C] shadow-xs"
                    : "text-[#6c7382] hover:text-[#20232c]"
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                Kalender
              </button>
              <button
                type="button"
                onClick={() => setViewTab("list")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                  viewTab === "list"
                    ? "bg-white text-[#235F9C] shadow-xs"
                    : "text-[#6c7382] hover:text-[#20232c]"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Daftar
              </button>
            </div>

            {viewTab === "calendar" && (
              <div className="inline-flex rounded-lg border border-[#e2e7ef] bg-[#f7f9fc] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCalendarScale("month")}
                  className={`rounded-md px-2.5 py-1.5 font-medium transition ${
                    calendarScale === "month"
                      ? "bg-white text-[#20232c] shadow-xs"
                      : "text-[#6c7382]"
                  }`}
                >
                  Bulan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWeekIndex(0);
                    setCalendarScale("week");
                  }}
                  className={`rounded-md px-2.5 py-1.5 font-medium transition ${
                    calendarScale === "week"
                      ? "bg-white text-[#20232c] shadow-xs"
                      : "text-[#6c7382]"
                  }`}
                >
                  Minggu
                </button>
              </div>
            )}
          </div>

          <div className="text-xs text-[#727886]">
            <b className="font-semibold text-[#20232c]">{scheduledCount}</b> sesi terjadwal
            {cancelledCount > 0 && (
              <span> · {cancelledCount} dibatalkan</span>
            )}
          </div>
        </div>

        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-[#727886]">
              Bulan
            </span>
            <input
              type="month"
              value={currentFilters.month}
              onChange={(e) => {
                setSelectedWeekIndex(0);
                applyFilters({ month: e.target.value });
              }}
              className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-1.5 text-xs text-[#20232c] focus:border-[#235F9C] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-[#727886]">
              Kelompok kelas
            </span>
            <select
              value={currentFilters.classGroupId}
              onChange={(e) => applyFilters({ classGroupId: e.target.value })}
              className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-1.5 text-xs text-[#20232c] focus:border-[#235F9C] focus:outline-none"
            >
              <option value="">Semua kelas</option>
              {workspace.classGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                  {g.mentorName ? ` · ${g.mentorName}` : ""}
                  {!g.isActive ? " (Nonaktif)" : ""}
                </option>
              ))}
            </select>
          </label>

          {workspace.canManage && (
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#727886]">
                Mentor
              </span>
              <select
                value={currentFilters.mentorId}
                onChange={(e) => applyFilters({ mentorId: e.target.value })}
                className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-1.5 text-xs text-[#20232c] focus:border-[#235F9C] focus:outline-none"
              >
                <option value="">Semua mentor</option>
                {workspace.mentors.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName}
                  </option>
                ))}
              </select>
            </label>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyFilters({ q: searchDraft });
            }}
            className="block"
          >
            <span className="mb-1 block text-[11px] font-medium text-[#727886]">
              Cari kelas / ruang
            </span>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-[#8a93a4]" />
              <input
                type="search"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                onBlur={() => {
                  if (searchDraft !== currentFilters.q) {
                    applyFilters({ q: searchDraft });
                  }
                }}
                placeholder="Cari kelas, mentor, ruang…"
                className="w-full rounded-lg border border-[#dce2ec] bg-white py-1.5 pr-3 pl-8 text-xs text-[#20232c] focus:border-[#235F9C] focus:outline-none"
              />
            </div>
          </form>
        </div>
      </section>

      {/* Calendar View */}
      {viewTab === "calendar" && calendarScale === "month" && (
        <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
          <div className="flex items-center justify-between border-b border-[#e9ebf0] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#20232c]">
              {formatMonthLabel(workspace.selectedMonth)}
            </h2>
            <span className="text-[11px] text-[#727886]">
              Waktu Indonesia Barat (WIB)
            </span>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[760px]">
              <div className="grid grid-cols-7 border-b border-[#e9ebf0] bg-[#f8fafc] text-center text-[11px] font-semibold text-[#5e6879]">
                {[
                  "Senin",
                  "Selasa",
                  "Rabu",
                  "Kamis",
                  "Jumat",
                  "Sabtu",
                  "Minggu",
                ].map((d) => (
                  <div key={d} className="border-r border-[#e9ebf0] py-2 last:border-r-0">
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7">
                {Array.from({ length: leadingBlanks }, (_, idx) => (
                  <div
                    key={`blank-${idx}`}
                    className="min-h-[110px] border-r border-b border-[#e9ebf0] bg-[#fafbfd]"
                  />
                ))}

                {days.map((ymd) => {
                  const daySessions = sessionsByDate.get(ymd) ?? [];
                  const isToday = ymd === workspace.today;
                  const dayNum = Number(ymd.slice(8, 10));

                  return (
                    <div
                      key={ymd}
                      className={`min-h-[110px] border-r border-b border-[#e9ebf0] p-1.5 ${
                        isToday ? "bg-[#f3f8ff]" : "bg-white"
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${
                            isToday
                              ? "bg-[#235F9C] text-white"
                              : "text-[#4c5565]"
                          }`}
                        >
                          {dayNum}
                        </span>
                      </div>

                      <div className="space-y-1">
                        {daySessions.map((s) => {
                          const isCancelled = s.state === "cancelled";
                          const cardClass = isCancelled
                            ? "border-[#e6d1d4] bg-[#fff6f7] text-[#8a555d] line-through opacity-80"
                            : s.mode === "online"
                              ? "border-[#cfe0f5] bg-[#eef5fd] text-[#1f4d7a] hover:bg-[#e2effc]"
                              : "border-[#c8e9da] bg-[#edf9f3] text-[#1a684b] hover:bg-[#e1f5ec]";

                          return (
                            <button
                              key={s.id}
                              type="button"
                              disabled={!workspace.canManage}
                              onClick={() => {
                                if (!workspace.canManage) return;
                                setConfirmCancel(false);
                                setModal({ type: "session", session: s });
                              }}
                              className={`block w-full rounded-md border px-2 py-1 text-left text-[11px] transition ${cardClass} ${
                                workspace.canManage ? "cursor-pointer" : "cursor-default"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 font-semibold">
                                <span>{s.startTime}</span>
                                <span className="text-[10px] font-normal uppercase">
                                  {isCancelled ? "Batal" : s.mode}
                                </span>
                              </div>
                              <div className="truncate font-medium">
                                {s.classGroupName}
                              </div>
                              {s.mentorName && (
                                <div className="truncate text-[10px] opacity-80">
                                  {s.mentorName}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Calendar Week View */}
      {viewTab === "calendar" && calendarScale === "week" && (
        <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e9ebf0] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#20232c]">
              Minggu {safeWeekIndex + 1} · {formatMonthLabel(workspace.selectedMonth)}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safeWeekIndex <= 0}
                onClick={() => setSelectedWeekIndex((w) => Math.max(0, w - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-[#dce2ec] px-2.5 py-1 text-xs text-[#304357] disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Minggu sebelumnya
              </button>
              <button
                type="button"
                disabled={safeWeekIndex >= weeks.length - 1}
                onClick={() =>
                  setSelectedWeekIndex((w) => Math.min(weeks.length - 1, w + 1))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#dce2ec] px-2.5 py-1 text-xs text-[#304357] disabled:opacity-40"
              >
                Minggu berikutnya
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid divide-y divide-[#e9ebf0] md:grid-cols-7 md:divide-x md:divide-y-0">
            {activeWeekDays.map((ymd, idx) => {
              const dayName =
                ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"][idx] ?? "";
              const daySessions = ymd ? (sessionsByDate.get(ymd) ?? []) : [];
              const isToday = ymd === workspace.today;

              return (
                <div
                  key={`${idx}-${ymd}`}
                  className={`min-h-[220px] p-2.5 ${
                    !ymd ? "bg-[#fafbfd]" : isToday ? "bg-[#f3f8ff]" : "bg-white"
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between border-b border-[#eef1f6] pb-1.5 text-xs">
                    <span className="font-semibold text-[#5e6879]">{dayName}</span>
                    {ymd && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                          isToday
                            ? "bg-[#235F9C] text-white"
                            : "text-[#20232c]"
                        }`}
                      >
                        {Number(ymd.slice(8, 10))}
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    {daySessions.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        disabled={!workspace.canManage}
                        onClick={() => {
                          if (!workspace.canManage) return;
                          setConfirmCancel(false);
                          setModal({ type: "session", session: s });
                        }}
                        className={`block w-full rounded-lg border p-2 text-left text-xs transition ${
                          s.state === "cancelled"
                            ? "border-[#e6d1d4] bg-[#fff6f7] text-[#8a555d]"
                            : "border-[#dce6f2] bg-[#f8fbff] text-[#20232c] hover:border-[#235F9C]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-[#235F9C]">
                            {s.startTime}–{s.endTime}
                          </span>
                          <SessionStateBadge state={s.state} />
                        </div>
                        <p className="mt-1 font-semibold">{s.classGroupName}</p>
                        {s.mentorName && (
                          <p className="mt-0.5 text-[11px] text-[#5e6879]">
                            {s.mentorName}
                          </p>
                        )}
                        <p className="mt-0.5 text-[11px] text-[#727886]">
                          {s.mode === "online" ? "Online" : "Offline"}
                          {s.room ? ` · ${s.room}` : ""}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* List View */}
      {viewTab === "list" && (
        <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#e9ebf0] bg-[#f8fafc] text-[11px] font-semibold tracking-wide text-[#6b7280] uppercase">
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Kelompok kelas</th>
                  <th className="px-4 py-3">Waktu WIB</th>
                  <th className="px-4 py-3">Mentor</th>
                  <th className="px-4 py-3">Mode &amp; Ruang</th>
                  <th className="px-4 py-3">Status</th>
                  {workspace.canManage && <th className="px-4 py-3">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef1f6]">
                {workspace.sessions.map((s) => (
                  <tr
                    key={s.id}
                    className={
                      s.state === "cancelled" ? "bg-[#fffafa] opacity-75" : ""
                    }
                  >
                    <td className="px-4 py-3 font-medium whitespace-nowrap text-[#20232c]">
                      {formatSessionDateLabel(s.sessionDate)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#20232c]">
                        {s.classGroupName}
                      </div>
                      <div className="text-[11px] text-[#727886]">
                        {s.programName}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[#304357]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[#727886]" />
                        {s.startTime} – {s.endTime}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#304357]">
                      {s.mentorName || (
                        <span className="text-[#9aa3b2]">Belum ditetapkan</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#304357]">
                      <span className="inline-flex items-center gap-1">
                        {s.mode === "online" ? (
                          <Video className="h-3.5 w-3.5 text-[#235F9C]" />
                        ) : (
                          <MapPin className="h-3.5 w-3.5 text-[#218461]" />
                        )}
                        {s.mode === "online" ? "Online" : "Offline"}
                        {s.room ? ` · ${s.room}` : ""}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <SessionStateBadge state={s.state} />
                    </td>
                    {workspace.canManage && (
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmCancel(false);
                            setModal({ type: "session", session: s });
                          }}
                          className="inline-flex items-center gap-1 font-medium text-[#235F9C] hover:underline"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Detail / ubah
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            {workspace.sessions.length === 0 && (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <CalendarDays className="h-8 w-8 text-[#9aa3b2]" />
                <h3 className="mt-3 text-sm font-semibold text-[#20232c]">
                  Belum ada jadwal pada filter ini
                </h3>
                <p className="mt-1 max-w-md text-xs text-[#727886]">
                  {workspace.canManage
                    ? "Buat jadwal berulang sebulan untuk kelompok kelas yang aktif, atau ubah filter bulan dan kelas."
                    : "Belum ada sesi mengajar Anda pada bulan ini."}
                </p>
                {workspace.canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      const defaultGroup = activeGroups[0];
                      setGenGroupId(defaultGroup?.id ?? "");
                      setGenMentorId(defaultGroup?.mentorId ?? "");
                      setModal({ type: "generate" });
                    }}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#235F9C] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Buat jadwal berulang
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Modal: Class Groups Management */}
      {modal?.type === "groups" && workspace.canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !groupPending && setModal(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Kelola kelompok kelas"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#eef1f6] pb-4">
              <div>
                <span className="text-[10px] font-semibold tracking-wider text-[#235F9C] uppercase">
                  Crygle Academy
                </span>
                <h2 className="mt-0.5 text-lg font-semibold text-[#20232c]">
                  {modal.creating
                    ? "Tambah kelompok kelas"
                    : modal.editing
                      ? `Edit kelompok · ${modal.editing.name}`
                      : "Kelompok kelas"}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setModal(null)}
                className="rounded-lg p-1 text-[#727886] hover:bg-[#f4f6fa]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {groupState.error && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2.5 text-xs text-[#b44954]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                {groupState.error}
              </div>
            )}

            {modal.creating || modal.editing ? (
              <form action={groupFormAction} className="mt-4 space-y-4">
                {modal.editing && (
                  <input type="hidden" name="id" value={modal.editing.id} />
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-[#304357]">
                      Nama kelompok kelas
                    </span>
                    <input
                      name="name"
                      required
                      maxLength={120}
                      defaultValue={modal.editing?.name ?? ""}
                      placeholder="Contoh: Illustration Sore A"
                      className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-[#304357]">
                      Program
                    </span>
                    <select
                      name="programId"
                      defaultValue={modal.editing?.programId ?? ""}
                      className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                    >
                      <option value="">Pilih program</option>
                      {workspace.programs.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-[#304357]">
                      Mentor pengampu
                    </span>
                    <select
                      name="mentorId"
                      defaultValue={modal.editing?.mentorId ?? ""}
                      className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                    >
                      <option value="">Belum ditetapkan</option>
                      {workspace.mentors.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-[#304357]">
                      Link grup WhatsApp (opsional)
                    </span>
                    <input
                      name="whatsappGroupUrl"
                      type="url"
                      defaultValue={modal.editing?.whatsappGroupUrl ?? ""}
                      placeholder="https://chat.whatsapp.com/..."
                      className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                    />
                  </label>
                </div>

                {modal.editing && (
                  <label className="flex items-center gap-2 text-xs text-[#304357]">
                    <input
                      type="checkbox"
                      name="isActive"
                      value="true"
                      defaultChecked={modal.editing.isActive}
                      className="h-4 w-4 rounded border-[#dce2ec]"
                    />
                    Kelompok kelas aktif
                  </label>
                )}

                <div className="flex items-center justify-end gap-2 border-t border-[#eef1f6] pt-4">
                  <button
                    type="button"
                    onClick={() =>
                      setModal({ type: "groups", editing: null, creating: false })
                    }
                    className="rounded-lg border border-[#dce2ec] px-4 py-2 text-xs font-medium text-[#304357] hover:bg-[#f7fafe]"
                  >
                    Kembali
                  </button>
                  <button
                    type="submit"
                    disabled={groupPending}
                    className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-50"
                  >
                    {groupPending ? "Menyimpan…" : "Simpan kelompok kelas"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-[#727886]">
                    Kelompok kelas menjadi acuan jadwal, siswa, dan mentor.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setModal({ type: "groups", editing: null, creating: true })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[#235F9C] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1B4B7C]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah kelompok
                  </button>
                </div>

                <div className="divide-y divide-[#eef1f6] rounded-xl border border-[#e9ebf0]">
                  {workspace.classGroups.map((g) => (
                    <div
                      key={g.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <b className="font-semibold text-[#20232c]">{g.name}</b>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              g.isActive
                                ? "bg-[#eaf8f1] text-[#218461]"
                                : "bg-[#f3f4f6] text-[#6b7280]"
                            }`}
                          >
                            {g.isActive ? "Aktif" : "Nonaktif"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#727886]">
                          {g.programName ?? "Tanpa program"} ·{" "}
                          {g.mentorName ?? "Mentor belum ditetapkan"}
                          {g.whatsappGroupUrl ? " · Grup WA terpasang" : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setModal({ type: "groups", editing: g, creating: false })
                        }
                        className="rounded-lg border border-[#d6e2ef] px-3 py-1 text-xs font-medium text-[#235F9C] hover:bg-[#f7fafe]"
                      >
                        Edit
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Modal: Recurring Generator */}
      {modal?.type === "generate" && workspace.canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !genPending && setModal(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Buat jadwal berulang"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#eef1f6] pb-4">
              <div>
                <span className="text-[10px] font-semibold tracking-wider text-[#235F9C] uppercase">
                  Crygle Academy
                </span>
                <h2 className="mt-0.5 text-lg font-semibold text-[#20232c]">
                  Buat jadwal berulang
                </h2>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setModal(null)}
                className="rounded-lg p-1 text-[#727886] hover:bg-[#f4f6fa]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {genState.error && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2.5 text-xs text-[#b44954]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                {genState.error}
              </div>
            )}

            <form action={genFormAction} className="mt-4 space-y-4">
              <p className="text-xs text-[#727886]">
                Pola mingguan dibuat menjadi sesi nyata untuk seluruh bulan. Menjalankan ulang pola yang sama tidak membuat duplikat.
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Kelompok kelas
                  </span>
                  <select
                    name="classGroupId"
                    required
                    value={genGroupId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setGenGroupId(nextId);
                      const grp = activeGroups.find((g) => g.id === nextId);
                      setGenMentorId(grp?.mentorId ?? "");
                    }}
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                  >
                    <option value="">Pilih kelompok kelas</option>
                    {activeGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                        {g.mentorName ? ` · ${g.mentorName}` : ""}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Bulan
                  </span>
                  <input
                    name="month"
                    type="month"
                    required
                    defaultValue={workspace.selectedMonth}
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Waktu mulai WIB
                  </span>
                  <input
                    name="startTime"
                    type="time"
                    required
                    defaultValue="15:40"
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Waktu selesai WIB
                  </span>
                  <input
                    name="endTime"
                    type="time"
                    required
                    defaultValue="17:10"
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Mentor
                  </span>
                  <select
                    name="mentorId"
                    value={genMentorId}
                    onChange={(e) => setGenMentorId(e.target.value)}
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                  >
                    <option value="">Ikuti mentor kelompok / kosong</option>
                    {workspace.mentors.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-[#304357]">
                    Mode
                  </span>
                  <select
                    name="mode"
                    defaultValue="offline"
                    className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                  >
                    <option value="offline">Offline</option>
                    <option value="online">Online</option>
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#304357]">
                  Ruang / link kelas (opsional)
                </span>
                <input
                  name="room"
                  placeholder="Contoh: Lab A atau https://meet.google.com/..."
                  className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                />
              </label>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-[#304357]">
                  Hari berulang
                </span>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAY_OPTIONS.map((d) => (
                    <label
                      key={d.value}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#dce2ec] px-2.5 py-1.5 text-xs text-[#304357] hover:bg-[#f7fafe]"
                    >
                      <input
                        type="checkbox"
                        name="weekdays"
                        value={d.value}
                        className="h-3.5 w-3.5 rounded border-[#dce2ec]"
                      />
                      <span>{d.shortLabel}</span>
                    </label>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#304357]">
                  Tanggal libur / pengecualian (opsional)
                </span>
                <input
                  name="exclusions"
                  placeholder="2026-12-25, 2026-12-31"
                  className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                />
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-[#eef1f6] pt-4">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="rounded-lg border border-[#dce2ec] px-4 py-2 text-xs font-medium text-[#304357] hover:bg-[#f7fafe]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={genPending}
                  className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-50"
                >
                  {genPending ? "Membuat sesi…" : "Buat sesi sebulan"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Modal: Session Detail, Reschedule & Cancel */}
      {modal?.type === "session" && workspace.canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !reschedulePending && !cancelPending && setModal(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Detail dan ubah sesi"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#eef1f6] pb-4">
              <div>
                <span className="text-[10px] font-semibold tracking-wider text-[#235F9C] uppercase">
                  Detail sesi
                </span>
                <h2 className="mt-0.5 text-lg font-semibold text-[#20232c]">
                  {modal.session.classGroupName}
                </h2>
                <div className="mt-1 flex items-center gap-2 text-xs text-[#727886]">
                  <span>{modal.session.programName}</span>
                  <SessionStateBadge state={modal.session.state} />
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setModal(null)}
                className="rounded-lg p-1 text-[#727886] hover:bg-[#f4f6fa]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {(rescheduleState.error || cancelState.error) && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2.5 text-xs text-[#b44954]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                {rescheduleState.error || cancelState.error}
              </div>
            )}

            {modal.session.state === "cancelled" ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-lg border border-[#edc8cc] bg-[#fff4f4] p-4 text-xs text-[#8a555d]">
                  <b className="block font-semibold">Sesi ini sudah dibatalkan</b>
                  <p className="mt-1">
                    Tanggal {formatSessionDateLabel(modal.session.sessionDate)} ·{" "}
                    {modal.session.startTime}–{modal.session.endTime} WIB. Baris sesi tetap disimpan sebagai riwayat.
                  </p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setModal(null)}
                    className="rounded-lg border border-[#dce2ec] px-4 py-2 text-xs font-medium text-[#304357]"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            ) : (
              <>
                <form action={rescheduleFormAction} className="mt-4 space-y-4">
                  <input type="hidden" name="sessionId" value={modal.session.id} />

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-[#304357]">
                        Tanggal
                      </span>
                      <input
                        name="sessionDate"
                        type="date"
                        required
                        defaultValue={modal.session.sessionDate}
                        className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-[#304357]">
                        Mentor
                      </span>
                      <select
                        name="mentorId"
                        defaultValue={modal.session.mentorId ?? ""}
                        className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                      >
                        <option value="">Belum ditetapkan</option>
                        {workspace.mentors.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.fullName}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-[#304357]">
                        Waktu mulai WIB
                      </span>
                      <input
                        name="startTime"
                        type="time"
                        required
                        defaultValue={modal.session.startTime}
                        className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-[#304357]">
                        Waktu selesai WIB
                      </span>
                      <input
                        name="endTime"
                        type="time"
                        required
                        defaultValue={modal.session.endTime}
                        className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-[#304357]">
                        Mode
                      </span>
                      <select
                        name="mode"
                        defaultValue={modal.session.mode}
                        className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                      >
                        <option value="offline">Offline</option>
                        <option value="online">Online</option>
                      </select>
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-[#304357]">
                        Ruang / link kelas
                      </span>
                      <input
                        name="room"
                        defaultValue={modal.session.room ?? ""}
                        placeholder="Lab A / link meeting"
                        className="w-full rounded-lg border border-[#dce2ec] px-3 py-2 text-xs focus:border-[#235F9C] focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#eef1f6] pt-4">
                    <button
                      type="button"
                      onClick={() => setConfirmCancel((v) => !v)}
                      className="rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3.5 py-2 text-xs font-medium text-[#b44954] hover:bg-[#ffe9ec]"
                    >
                      Batalkan sesi
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setModal(null)}
                        className="rounded-lg border border-[#dce2ec] px-4 py-2 text-xs font-medium text-[#304357]"
                      >
                        Tutup
                      </button>
                      <button
                        type="submit"
                        disabled={reschedulePending}
                        className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-50"
                      >
                        {reschedulePending ? "Menyimpan…" : "Simpan jadwal ulang"}
                      </button>
                    </div>
                  </div>
                </form>

                {confirmCancel && (
                  <form
                    action={cancelFormAction}
                    className="mt-4 space-y-3 rounded-xl border border-[#edc8cc] bg-[#fff4f4] p-4"
                  >
                    <input type="hidden" name="sessionId" value={modal.session.id} />
                    <p className="text-xs font-medium text-[#8a323c]">
                      Tandai sesi ini sebagai Dibatalkan? Baris sesi tetap tersimpan sebagai riwayat.
                    </p>
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-medium text-[#8a323c]">
                        Alasan pembatalan (opsional)
                      </span>
                      <input
                        name="reason"
                        placeholder="Contoh: Mentor sakit / tanggal merah"
                        className="w-full rounded-lg border border-[#e3b8bd] bg-white px-3 py-1.5 text-xs focus:border-[#b44954] focus:outline-none"
                      />
                    </label>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmCancel(false)}
                        className="rounded-lg border border-[#dce2ec] bg-white px-3 py-1.5 text-xs font-medium text-[#304357]"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={cancelPending}
                        className="rounded-lg bg-[#b44954] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#993a44] disabled:opacity-50"
                      >
                        {cancelPending ? "Membatalkan…" : "Ya, batalkan sesi"}
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
