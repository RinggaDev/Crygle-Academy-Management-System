export const PROGRAMS = [
  "Illustration",
  "UI/UX Design",
  "Web Programming",
  "3D Design",
] as const;

export type ProgramName = (typeof PROGRAMS)[number];

export const SESSION_MODES = [
  { value: "online", label: "Online" },
  { value: "offline", label: "Offline" },
] as const;

export type SessionMode = (typeof SESSION_MODES)[number]["value"];

export type EnrollmentStatus =
  | "pending"
  | "active"
  | "rejected"
  | "graduated"
  | "stopped";

export const ENROLLMENT_STATUS_LABELS: Record<EnrollmentStatus, string> = {
  pending: "Menunggu",
  active: "Aktif",
  rejected: "Reject",
  graduated: "Lulus",
  stopped: "Nonaktif",
};

export const INBOX_STATUS_FILTERS: readonly {
  value: "all" | EnrollmentStatus;
  label: string;
}[] = [
  { value: "all", label: "Semua status" },
  { value: "pending", label: "Menunggu" },
  { value: "active", label: "Aktif" },
  { value: "rejected", label: "Reject" },
  { value: "graduated", label: "Lulus" },
  { value: "stopped", label: "Nonaktif" },
];
