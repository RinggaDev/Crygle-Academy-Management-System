export type AttendanceStatus = "present" | "excused" | "sick" | "absent";

export type JournalState = "draft" | "submitted";

export const ATTENDANCE_STATUSES: readonly AttendanceStatus[] = [
  "present",
  "excused",
  "sick",
  "absent",
];

export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  present: "Hadir",
  excused: "Izin",
  sick: "Sakit",
  absent: "Alfa",
};

export const ATTENDANCE_SHORT_LABELS: Record<AttendanceStatus, string> = {
  present: "H",
  excused: "I",
  sick: "S",
  absent: "A",
};

export const JOURNAL_STATE_LABELS: Record<JournalState, string> = {
  draft: "Draf",
  submitted: "Terkirim",
};

export const TEACHING_HOURS_MAX_LENGTH = 20;
export const JOURNAL_TEXT_MAX_LENGTH = 3000;
export const JOURNAL_REASON_MAX_LENGTH = 500;
