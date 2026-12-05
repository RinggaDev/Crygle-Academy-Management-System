import { can, type PermissionAction, type UserRole } from "./permissions";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon:
    | "dashboard"
    | "admissions"
    | "students"
    | "payments"
    | "schedule"
    | "finance"
    | "teaching"
    | "exports"
    | "users"
    | "audit";
  requiredAction?: PermissionAction;
  comingSoon?: boolean;
}

const ALL_NAV_ITEMS: readonly NavItem[] = [
  {
    id: "dashboard",
    label: "Ringkasan",
    href: "/dashboard",
    icon: "dashboard",
  },
  // Staff (Founder & Admin)
  {
    id: "admissions",
    label: "Pendaftaran",
    href: "/dashboard/admissions",
    icon: "admissions",
    requiredAction: "admissions:approve",
    comingSoon: true,
  },
  {
    id: "students",
    label: "Data siswa",
    href: "/dashboard/students",
    icon: "students",
    requiredAction: "students:write",
    comingSoon: true,
  },
  {
    id: "payments",
    label: "Pembayaran",
    href: "/dashboard/payments",
    icon: "payments",
    requiredAction: "payments:record",
    comingSoon: true,
  },
  {
    id: "schedule",
    label: "Jadwal kelas",
    href: "/dashboard/schedule",
    icon: "schedule",
    requiredAction: "schedule:manage",
    comingSoon: true,
  },
  {
    id: "finance",
    label: "Keuangan",
    href: "/dashboard/finance",
    icon: "finance",
    requiredAction: "finance:manage",
    comingSoon: true,
  },
  {
    id: "teaching-monitor",
    label: "Mentor & kehadiran",
    href: "/dashboard/teaching",
    icon: "teaching",
    requiredAction: "teaching:monitor",
    comingSoon: true,
  },
  {
    id: "exports",
    label: "Ekspor laporan",
    href: "/dashboard/exports",
    icon: "exports",
    requiredAction: "exports:run",
    comingSoon: true,
  },
  {
    id: "audit",
    label: "Audit log",
    href: "/dashboard/audit",
    icon: "audit",
    requiredAction: "audit:read",
    comingSoon: true,
  },
  {
    id: "users",
    label: "Pengguna & peran",
    href: "/dashboard/users",
    icon: "users",
    requiredAction: "users:manage",
  },
  // Mentor-only menu items
  {
    id: "mentor-classes",
    label: "Kelas saya",
    href: "/dashboard/my-classes",
    icon: "teaching",
    requiredAction: "teaching:write_own",
    comingSoon: true,
  },
  {
    id: "mentor-journals",
    label: "Jurnal & absensi",
    href: "/dashboard/journals",
    icon: "schedule",
    requiredAction: "teaching:write_own",
    comingSoon: true,
  },
];

export function getNavItemsForRole(role: UserRole): NavItem[] {
  return ALL_NAV_ITEMS.filter(
    (item) => !item.requiredAction || can(role, item.requiredAction)
  );
}
