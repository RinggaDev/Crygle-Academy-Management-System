export type UserRole = "founder" | "admin" | "mentor";

export type PermissionAction =
  | "admissions:approve"
  | "students:write"
  | "students:import"
  | "payments:record"
  | "payments:void"
  | "bills:edit_amount"
  | "schedule:manage"
  | "finance:manage"
  | "exports:run"
  | "users:manage"
  | "months:reopen"
  | "sensitive_data:read"
  | "teaching:write_own"
  | "teaching:monitor"
  | "audit:read";

const PERMISSION_MATRIX: Record<PermissionAction, readonly UserRole[]> = {
  "admissions:approve": ["founder", "admin"],
  "students:write": ["founder", "admin"],
  "students:import": ["founder", "admin"],
  "payments:record": ["founder", "admin"],
  "payments:void": ["founder"],
  "bills:edit_amount": ["founder", "admin"],
  "schedule:manage": ["founder", "admin"],
  "finance:manage": ["founder"],
  "exports:run": ["founder"],
  "users:manage": ["founder"],
  "months:reopen": ["founder"],
  "sensitive_data:read": ["founder", "admin"],
  "teaching:write_own": ["mentor"],
  "teaching:monitor": ["founder", "admin"],
  "audit:read": ["founder", "admin"],
};

export const ALL_ROLES: readonly UserRole[] = ["founder", "admin", "mentor"];

export const ALL_ACTIONS: readonly PermissionAction[] = Object.keys(
  PERMISSION_MATRIX
) as PermissionAction[];

export function can(role: UserRole | null | undefined, action: PermissionAction): boolean {
  if (!role) return false;
  return PERMISSION_MATRIX[action].includes(role);
}

export function isUserRole(value: unknown): value is UserRole {
  return value === "founder" || value === "admin" || value === "mentor";
}

export const ROLE_LABELS: Record<UserRole, string> = {
  founder: "Founder",
  admin: "Admin",
  mentor: "Mentor",
};
