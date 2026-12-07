import {
  ENROLLMENT_STATUS_LABELS,
  INBOX_STATUS_FILTERS,
  PROGRAMS,
  type EnrollmentStatus,
  type ProgramName,
} from "@/features/admissions/constants";

export {
  ENROLLMENT_STATUS_LABELS,
  INBOX_STATUS_FILTERS,
  PROGRAMS,
  type EnrollmentStatus,
  type ProgramName,
};

export type EnrollmentSource = "registration" | "manual" | "import";

export const ALL_ENROLLMENT_STATUSES: readonly EnrollmentStatus[] = [
  "pending",
  "active",
  "rejected",
  "graduated",
  "stopped",
];

export const ALLOWED_STATUS_TRANSITIONS: Record<
  EnrollmentStatus,
  readonly EnrollmentStatus[]
> = {
  pending: ["active", "rejected"],
  active: ["graduated", "stopped"],
  rejected: [],
  graduated: [],
  stopped: [],
};

export function isEnrollmentStatus(value: unknown): value is EnrollmentStatus {
  return (
    value === "pending" ||
    value === "active" ||
    value === "rejected" ||
    value === "graduated" ||
    value === "stopped"
  );
}

export function canTransitionEnrollmentStatus(
  fromStatus: EnrollmentStatus | null,
  toStatus: EnrollmentStatus
): boolean {
  if (!fromStatus || fromStatus === toStatus) {
    return true;
  }
  return ALLOWED_STATUS_TRANSITIONS[fromStatus].includes(toStatus);
}

export function getAllowedNextStatuses(
  currentStatus: EnrollmentStatus | null
): EnrollmentStatus[] {
  if (!currentStatus) {
    return [...ALL_ENROLLMENT_STATUSES];
  }
  return [currentStatus, ...ALLOWED_STATUS_TRANSITIONS[currentStatus]];
}

export function isTerminalEnrollmentStatus(status: EnrollmentStatus): boolean {
  return status === "rejected" || status === "graduated" || status === "stopped";
}
