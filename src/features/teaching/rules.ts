import {
  ATTENDANCE_LABELS,
  ATTENDANCE_STATUSES,
  JOURNAL_REASON_MAX_LENGTH,
  JOURNAL_TEXT_MAX_LENGTH,
  TEACHING_HOURS_MAX_LENGTH,
  type AttendanceStatus,
  type JournalState,
} from "./constants";

export type { AttendanceStatus, JournalState };

export interface MentorStudentRosterCandidate {
  enrollmentId: string;
  studentName: string;
  grade: string | null;
  classGroupId: string;
  status: "pending" | "active" | "rejected" | "graduated" | "stopped";
  courseStartedOn: string | null;
  startMonth: string | null; // YYYY-MM or YYYY-MM-DD
  finishedOn: string | null;
}

export interface RosterStudent {
  enrollmentId: string;
  studentName: string;
  grade: string | null;
}

export interface JournalValidationInput {
  sessionDate: string; // YYYY-MM-DD
  sessionState: "scheduled" | "cancelled";
  currentState: JournalState | null;
  submit: boolean;
  material: string | null | undefined;
  submaterial: string | null | undefined;
  indicator: string | null | undefined;
  obstacle: string | null | undefined;
  solution: string | null | undefined;
  note: string | null | undefined;
  teachingHours: string | null | undefined;
  reason: string | null | undefined;
  roster: readonly RosterStudent[];
  attendance: Record<string, AttendanceStatus | null | undefined>;
}

export interface ValidatedJournalPayload {
  targetState: JournalState;
  material: string | null;
  submaterial: string | null;
  indicator: string | null;
  obstacle: string | null;
  solution: string | null;
  note: string | null;
  teachingHours: string | null;
  reason: string | null;
  attendance: Record<string, AttendanceStatus | null>;
}

export interface RecapJournalRecord {
  journalId: string;
  classGroupId: string;
  classGroupName: string;
  sessionDate: string; // YYYY-MM-DD
  state: JournalState;
  roster: readonly RosterStudent[];
  attendance: Record<string, AttendanceStatus | null | undefined>;
}

export interface AttendanceRecapRow {
  enrollmentId: string;
  studentName: string;
  classGroupId: string;
  classGroupName: string;
  present: number;
  excused: number;
  sick: number;
  absent: number;
  total: number;
  percentage: number;
  concern: boolean;
}

export interface BroadcastJournalInput {
  classGroupName: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  mentorName: string;
  material: string;
  submaterial: string;
  indicator: string;
  obstacle: string | null;
  solution: string | null;
  note: string | null;
  roster: readonly RosterStudent[];
  attendance: Record<string, AttendanceStatus | null | undefined>;
}

function cleanOptionalText(
  value: string | null | undefined,
  maxLen: number
): string | null {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

export function isValidAttendanceStatus(
  value: unknown
): value is AttendanceStatus {
  return (
    typeof value === "string" &&
    (ATTENDANCE_STATUSES as readonly string[]).includes(value)
  );
}

/**
 * Computes eligible roster for a session date before a journal is submitted.
 * After submit, the stored attendance_records roster stays frozen.
 */
export function filterEligibleRoster(
  candidates: readonly MentorStudentRosterCandidate[],
  classGroupId: string,
  sessionDate: string
): RosterStudent[] {
  const sessionMonth = sessionDate.slice(0, 7);

  return candidates
    .filter((c) => {
      if (c.classGroupId !== classGroupId) return false;
      const activeOrParticipating =
        c.status === "active" ||
        ((c.status === "graduated" || c.status === "stopped") &&
          c.finishedOn !== null &&
          c.finishedOn >= sessionDate);
      if (!activeOrParticipating) return false;
      if (c.courseStartedOn && c.courseStartedOn > sessionDate) return false;
      if (c.startMonth && c.startMonth.slice(0, 7) > sessionMonth) return false;
      return true;
    })
    .map((c) => ({
      enrollmentId: c.enrollmentId,
      studentName: c.studentName,
      grade: c.grade,
    }))
    .sort((a, b) => a.studentName.localeCompare(b.studentName, "id"));
}

export function validateJournalInput(
  input: JournalValidationInput,
  todayJakarta: string
):
  | { ok: true; data: ValidatedJournalPayload }
  | { ok: false; error: string } {
  if (input.sessionState === "cancelled") {
    return {
      ok: false,
      error: "Sesi yang sudah dibatalkan bersifat hanya-baca dan tidak dapat dikirim.",
    };
  }

  const rawHours = String(input.teachingHours ?? "").trim();
  if (rawHours.length > TEACHING_HOURS_MAX_LENGTH) {
    return {
      ok: false,
      error: `Jumlah JP maksimal ${TEACHING_HOURS_MAX_LENGTH} karakter.`,
    };
  }

  const material = cleanOptionalText(input.material, JOURNAL_TEXT_MAX_LENGTH);
  const submaterial = cleanOptionalText(input.submaterial, JOURNAL_TEXT_MAX_LENGTH);
  const indicator = cleanOptionalText(input.indicator, JOURNAL_TEXT_MAX_LENGTH);
  const obstacle = cleanOptionalText(input.obstacle, JOURNAL_TEXT_MAX_LENGTH);
  const solution = cleanOptionalText(input.solution, JOURNAL_TEXT_MAX_LENGTH);
  const note = cleanOptionalText(input.note, JOURNAL_TEXT_MAX_LENGTH);
  const teachingHours = rawHours || null;
  const reason = cleanOptionalText(input.reason, JOURNAL_REASON_MAX_LENGTH);

  const isAlreadySubmitted = input.currentState === "submitted";
  const targetState: JournalState =
    isAlreadySubmitted || input.submit ? "submitted" : "draft";

  const normalizedAttendance: Record<string, AttendanceStatus | null> = {};
  for (const student of input.roster) {
    const val = input.attendance[student.enrollmentId];
    if (val === undefined || val === null || (val as string) === "") {
      normalizedAttendance[student.enrollmentId] = null;
    } else if (isValidAttendanceStatus(val)) {
      normalizedAttendance[student.enrollmentId] = val;
    } else {
      return { ok: false, error: "Status kehadiran tidak valid." };
    }
  }

  if (targetState === "submitted") {
    if (input.sessionDate > todayJakarta) {
      return { ok: false, error: "Pertemuan mendatang belum dapat dikirim." };
    }
    if (input.roster.length === 0) {
      return { ok: false, error: "Belum ada siswa aktif pada jadwal ini." };
    }
    if (!material || !submaterial || !indicator) {
      return {
        ok: false,
        error: "Lengkapi materi, sub materi, dan indikator sukses.",
      };
    }
    const hasMissing = input.roster.some(
      (s) => normalizedAttendance[s.enrollmentId] === null
    );
    if (hasMissing) {
      return {
        ok: false,
        error: "Isi kehadiran seluruh siswa. Data kosong bukan Alfa.",
      };
    }
  }

  if (isAlreadySubmitted && !reason) {
    return {
      ok: false,
      error: "Isi alasan koreksi jurnal yang sudah dikirim.",
    };
  }

  return {
    ok: true,
    data: {
      targetState,
      material,
      submaterial,
      indicator,
      obstacle,
      solution,
      note,
      teachingHours,
      reason: isAlreadySubmitted ? reason : null,
      attendance: normalizedAttendance,
    },
  };
}

/**
 * Calculates monthly attendance recap from submitted journals only.
 * Unchecked (null) cells are excluded.
 * Flag rule (T7-2): absent >= 2 OR (total >= 3 AND present / total < 0.75).
 */
export function computeAttendanceRecap(
  journals: readonly RecapJournalRecord[],
  month: string,
  classGroupId = ""
): AttendanceRecapRow[] {
  const rows = new Map<
    string,
    Omit<AttendanceRecapRow, "percentage" | "concern">
  >();

  for (const j of journals) {
    if (j.state !== "submitted") continue;
    if (!j.sessionDate.startsWith(month)) continue;
    if (classGroupId && j.classGroupId !== classGroupId) continue;

    for (const student of j.roster) {
      const status = j.attendance[student.enrollmentId];
      if (!isValidAttendanceStatus(status)) continue;

      const key = `${j.classGroupId}:${student.enrollmentId}`;
      const row = rows.get(key) ?? {
        enrollmentId: student.enrollmentId,
        studentName: student.studentName,
        classGroupId: j.classGroupId,
        classGroupName: j.classGroupName,
        present: 0,
        excused: 0,
        sick: 0,
        absent: 0,
        total: 0,
      };
      row[status] += 1;
      row.total += 1;
      rows.set(key, row);
    }
  }

  return Array.from(rows.values())
    .map((r) => {
      const percentage = r.total > 0 ? Math.round((r.present / r.total) * 100) : 0;
      const concern =
        r.absent >= 2 || (r.total >= 3 && r.present / r.total < 0.75);
      return { ...r, percentage, concern };
    })
    .sort(
      (a, b) =>
        Number(b.concern) - Number(a.concern) ||
        a.studentName.localeCompare(b.studentName, "id")
    );
}

export function buildJournalBroadcastMessage(j: BroadcastJournalInput): string {
  const lines = [
    "Assalamu’alaikum warahmatullahi wabarakatuh.",
    "Laporan pembelajaran Crygle Academy",
    `Kelas: ${j.classGroupName}`,
    `Tanggal: ${j.sessionDate} | ${j.startTime}–${j.endTime} WIB`,
    `Mentor: ${j.mentorName}`,
    `Materi: ${j.material}`,
    `Sub materi: ${j.submaterial}`,
    `Indikator sukses: ${j.indicator}`,
    j.obstacle ? `Kendala: ${j.obstacle}` : "",
    j.solution ? `Penanganan: ${j.solution}` : "",
    j.note ? `Catatan: ${j.note}` : "",
    "Daftar hadir:",
    ...j.roster.map((s) => {
      const st = j.attendance[s.enrollmentId];
      const label = isValidAttendanceStatus(st)
        ? ATTENDANCE_LABELS[st]
        : "Belum diisi";
      return `${s.studentName}: ${label}`;
    }),
    "Terima kasih atas dukungan Abu dan Ummu.",
    "Wassalamu’alaikum warahmatullahi wabarakatuh.",
  ];

  return lines.filter(Boolean).join("\n");
}
