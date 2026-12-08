import type { SessionMode } from "@/features/admissions/constants";
import type { SessionState } from "./constants";

export {
  SESSION_STATE_LABELS,
  WEEKDAY_OPTIONS,
  type SessionMode,
  type SessionState,
} from "./constants";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MONTH_INPUT_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const WHATSAPP_GROUP_URL_REGEX =
  /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]+$/;

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const dt = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) {
    return false;
  }
  return dt.toISOString().slice(0, 10) === value;
}

export function normalizeScheduleName(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function normalizeTimeHm(value: string): string {
  const trimmed = String(value ?? "").trim();
  if (/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(trimmed)) {
    return trimmed.slice(0, 5);
  }
  return trimmed;
}

export interface ScheduleConflictCandidate {
  id?: string;
  classGroupId?: string | null;
  className: string;
  sessionDate: string; // YYYY-MM-DD
  startTime: string; // HH:MM or HH:MM:SS
  endTime: string; // HH:MM or HH:MM:SS
  state?: SessionState;
}

/**
 * SCH-4 / T6-2:
 * Two scheduled sessions conflict iff:
 * - both have state !== 'cancelled'
 * - same sessionDate
 * - overlapping time interval: a.start < b.end && a.end > b.start (touching endpoints allowed)
 * - same normalized class name (NFKC, trimmed, single-spaced, lower-cased), even across different classGroupIds.
 * Different normalized class names may run concurrently even with the same mentor or room.
 */
export function sessionsOverlap(
  a: ScheduleConflictCandidate,
  b: ScheduleConflictCandidate
): boolean {
  if (a.state === "cancelled" || b.state === "cancelled") {
    return false;
  }
  if (a.id && b.id && a.id === b.id) {
    return false;
  }
  if (a.sessionDate !== b.sessionDate) {
    return false;
  }
  const aStart = normalizeTimeHm(a.startTime);
  const aEnd = normalizeTimeHm(a.endTime);
  const bStart = normalizeTimeHm(b.startTime);
  const bEnd = normalizeTimeHm(b.endTime);

  if (!(aStart < bEnd && aEnd > bStart)) {
    return false;
  }

  return (
    normalizeScheduleName(a.className) === normalizeScheduleName(b.className)
  );
}

export function isIdenticalScheduledSession(
  a: ScheduleConflictCandidate,
  b: ScheduleConflictCandidate
): boolean {
  if (a.state === "cancelled" || b.state === "cancelled") {
    return false;
  }
  return (
    Boolean(a.classGroupId && b.classGroupId && a.classGroupId === b.classGroupId) &&
    a.sessionDate === b.sessionDate &&
    normalizeTimeHm(a.startTime) === normalizeTimeHm(b.startTime) &&
    normalizeTimeHm(a.endTime) === normalizeTimeHm(b.endTime)
  );
}

export function parseHolidayExclusions(raw: string): {
  ok: true;
  dates: Set<string>;
} | {
  ok: false;
  error: string;
} {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) {
    return { ok: true, dates: new Set() };
  }

  const dates = new Set<string>();
  const parts = trimmed
    .split(/[\s,;]+/)
    .map((x) => x.trim())
    .filter(Boolean);

  for (const part of parts) {
    if (!isValidIsoDate(part)) {
      return {
        ok: false,
        error: `Tanggal libur "${part}" tidak valid. Gunakan format YYYY-MM-DD (contoh: 2026-12-25).`,
      };
    }
    dates.add(part);
  }

  return { ok: true, dates };
}

/**
 * Generates sorted YYYY-MM-DD dates in `month` matching `weekdays` (0=Sun..6=Sat),
 * excluding `exclusions` holiday dates. Calendar weekdays are deterministic in UTC/WIB.
 */
export function generateRecurringDates(input: {
  month: string; // YYYY-MM
  weekdays: readonly number[];
  exclusions?: ReadonlySet<string>;
}): string[] {
  const ym = String(input.month ?? "").trim();
  if (!MONTH_INPUT_REGEX.test(ym)) {
    return [];
  }

  const weekdaySet = new Set(
    input.weekdays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  );
  if (weekdaySet.size === 0) {
    return [];
  }

  const year = Number(ym.slice(0, 4));
  const monthIndex = Number(ym.slice(5, 7)) - 1;
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const exclusions = input.exclusions ?? new Set<string>();

  const out: string[] = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateStr = `${ym}-${String(day).padStart(2, "0")}`;
    const dt = new Date(Date.UTC(year, monthIndex, day, 12));
    if (!weekdaySet.has(dt.getUTCDay())) {
      continue;
    }
    if (exclusions.has(dateStr)) {
      continue;
    }
    out.push(dateStr);
  }

  return out;
}

export function jakartaMonthFromTimestamp(isoTimestamp: string): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) {
    throw new Error("Waktu tidak valid.");
  }
  return dt
    .toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" })
    .slice(0, 7);
}

export function jakartaTodayFromTimestamp(isoTimestamp: string): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) {
    throw new Error("Waktu tidak valid.");
  }
  return dt.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

export function validateClassGroupFormInput(raw: {
  id?: unknown;
  name: unknown;
  programId: unknown;
  mentorId: unknown;
  whatsappGroupUrl?: unknown;
  isActive?: unknown;
}):
  | {
      ok: true;
      data: {
        id: string | null;
        name: string;
        programId: string;
        mentorId: string;
        whatsappGroupUrl: string | null;
        isActive: boolean;
      };
    }
  | { ok: false; error: string } {
  const rawId = String(raw.id ?? "").trim();
  if (rawId && !UUID_REGEX.test(rawId)) {
    return { ok: false, error: "ID kelompok kelas tidak valid." };
  }

  const name = String(raw.name ?? "").trim();
  if (!name) {
    return { ok: false, error: "Nama kelompok kelas wajib diisi." };
  }
  if (name.length > 150) {
    return {
      ok: false,
      error: "Nama kelompok kelas maksimal 150 karakter.",
    };
  }

  const programId = String(raw.programId ?? "").trim();
  if (!UUID_REGEX.test(programId)) {
    return { ok: false, error: "Pilih program untuk kelompok kelas." };
  }

  const mentorId = String(raw.mentorId ?? "").trim();
  if (!UUID_REGEX.test(mentorId)) {
    return { ok: false, error: "Pilih mentor pengajar untuk kelompok kelas." };
  }

  const rawUrl = String(raw.whatsappGroupUrl ?? "").trim();
  if (rawUrl && !WHATSAPP_GROUP_URL_REGEX.test(rawUrl)) {
    return {
      ok: false,
      error:
        "Tautan grup WhatsApp harus diawali https://chat.whatsapp.com/ diikuti kode undangan.",
    };
  }

  const isActive =
    raw.isActive === undefined
      ? true
      : raw.isActive === true ||
        raw.isActive === "true" ||
        raw.isActive === "on";

  return {
    ok: true,
    data: {
      id: rawId || null,
      name,
      programId,
      mentorId,
      whatsappGroupUrl: rawUrl || null,
      isActive,
    },
  };
}

export function validateGenerateSessionsInput(raw: {
  classGroupId: unknown;
  month: unknown;
  weekdays: readonly unknown[];
  startTime: unknown;
  endTime: unknown;
  mentorId?: unknown;
  mode: unknown;
  room?: unknown;
  exclusions?: unknown;
}):
  | {
      ok: true;
      data: {
        classGroupId: string;
        month: string;
        dates: string[];
        startTime: string;
        endTime: string;
        mentorId: string | null;
        mode: SessionMode;
        room: string | null;
      };
    }
  | { ok: false; error: string } {
  const classGroupId = String(raw.classGroupId ?? "").trim();
  if (!UUID_REGEX.test(classGroupId)) {
    return { ok: false, error: "Pilih kelompok kelas terlebih dahulu." };
  }

  const month = String(raw.month ?? "").trim();
  if (!MONTH_INPUT_REGEX.test(month)) {
    return { ok: false, error: "Bulan jadwal wajib berformat YYYY-MM." };
  }

  const weekdays = Array.from(
    new Set(
      raw.weekdays
        .map((w) => Number(w))
        .filter((w) => Number.isInteger(w) && w >= 0 && w <= 6)
    )
  );
  if (weekdays.length === 0) {
    return { ok: false, error: "Pilih minimal satu hari berulang." };
  }

  const startTime = normalizeTimeHm(String(raw.startTime ?? ""));
  const endTime = normalizeTimeHm(String(raw.endTime ?? ""));
  if (!TIME_HHMM_REGEX.test(startTime) || !TIME_HHMM_REGEX.test(endTime)) {
    return { ok: false, error: "Format jam mulai dan selesai harus HH:MM." };
  }
  if (startTime >= endTime) {
    return { ok: false, error: "Jam selesai harus setelah jam mulai." };
  }

  const rawMentorId = String(raw.mentorId ?? "").trim();
  if (rawMentorId && !UUID_REGEX.test(rawMentorId)) {
    return { ok: false, error: "Mentor sesi tidak valid." };
  }

  const modeRaw = String(raw.mode ?? "").trim().toLowerCase();
  if (modeRaw !== "online" && modeRaw !== "offline") {
    return { ok: false, error: "Mode belajar harus Online atau Offline." };
  }

  const exclusionsRes = parseHolidayExclusions(String(raw.exclusions ?? ""));
  if (!exclusionsRes.ok) {
    return exclusionsRes;
  }

  const dates = generateRecurringDates({
    month,
    weekdays,
    exclusions: exclusionsRes.dates,
  });

  if (dates.length === 0) {
    return {
      ok: false,
      error:
        "Tidak ada sesi yang dihasilkan setelah melewati tanggal libur pada bulan tersebut.",
    };
  }

  const room = String(raw.room ?? "").trim() || null;

  return {
    ok: true,
    data: {
      classGroupId,
      month,
      dates,
      startTime,
      endTime,
      mentorId: rawMentorId || null,
      mode: modeRaw,
      room,
    },
  };
}

export function validateRescheduleSessionInput(raw: {
  sessionId: unknown;
  sessionDate: unknown;
  startTime: unknown;
  endTime: unknown;
  mentorId?: unknown;
  mode: unknown;
  room?: unknown;
}):
  | {
      ok: true;
      data: {
        sessionId: string;
        sessionDate: string;
        startTime: string;
        endTime: string;
        mentorId: string | null;
        mode: SessionMode;
        room: string | null;
      };
    }
  | { ok: false; error: string } {
  const sessionId = String(raw.sessionId ?? "").trim();
  if (!UUID_REGEX.test(sessionId)) {
    return { ok: false, error: "ID sesi jadwal tidak valid." };
  }

  const sessionDate = String(raw.sessionDate ?? "").trim();
  if (!isValidIsoDate(sessionDate)) {
    return { ok: false, error: "Tanggal sesi tidak valid." };
  }

  const startTime = normalizeTimeHm(String(raw.startTime ?? ""));
  const endTime = normalizeTimeHm(String(raw.endTime ?? ""));
  if (!TIME_HHMM_REGEX.test(startTime) || !TIME_HHMM_REGEX.test(endTime)) {
    return { ok: false, error: "Format jam mulai dan selesai harus HH:MM." };
  }
  if (startTime >= endTime) {
    return { ok: false, error: "Jam selesai harus setelah jam mulai." };
  }

  const rawMentorId = String(raw.mentorId ?? "").trim();
  if (rawMentorId && !UUID_REGEX.test(rawMentorId)) {
    return { ok: false, error: "Mentor sesi tidak valid." };
  }

  const modeRaw = String(raw.mode ?? "").trim().toLowerCase();
  if (modeRaw !== "online" && modeRaw !== "offline") {
    return { ok: false, error: "Mode belajar harus Online atau Offline." };
  }

  const room = String(raw.room ?? "").trim() || null;

  return {
    ok: true,
    data: {
      sessionId,
      sessionDate,
      startTime,
      endTime,
      mentorId: rawMentorId || null,
      mode: modeRaw,
      room,
    },
  };
}
