"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronRight,
  ClipboardList,
  Download,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { logoutAction } from "@/app/login/actions";
import { getNavItemsForRole, type NavItem } from "@/lib/navigation";
import { ROLE_LABELS, type UserRole } from "@/lib/permissions";

interface DashboardShellProps {
  user: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
  };
  children: React.ReactNode;
}

function renderIcon(icon: NavItem["icon"]) {
  const cls = "h-[18px] w-[18px] shrink-0";
  switch (icon) {
    case "dashboard":
      return <LayoutDashboard className={cls} />;
    case "admissions":
      return <Mail className={cls} />;
    case "students":
      return <Users className={cls} />;
    case "payments":
      return <Wallet className={cls} />;
    case "schedule":
      return <CalendarDays className={cls} />;
    case "finance":
      return <ChartNoAxesCombined className={cls} />;
    case "teaching":
      return <ClipboardList className={cls} />;
    case "exports":
      return <Download className={cls} />;
    case "audit":
      return <ShieldCheck className={cls} />;
    case "users":
      return <UserCog className={cls} />;
    case "settings":
      return <Settings className={cls} />;
  }
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function DashboardShell({ user, children }: DashboardShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const forbiddenError = searchParams.get("error") === "forbidden";

  const navItems = getNavItemsForRole(user.role);
  const activeItem =
    navItems.find((item) =>
      item.href === "/dashboard"
        ? pathname === "/dashboard"
        : pathname.startsWith(item.href)
    ) ?? navItems[0];

  const workspaceSubtitle =
    user.role === "mentor" ? "Ruang mentor" : "Admin workspace";

  return (
    <div className="min-h-screen bg-[#f7f8fa] text-[#20232c]">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-[244px] flex-col border-r border-[#e9ebf0] bg-white px-[18px] pt-[26px] pb-4 transition-transform duration-200 md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-2">
          <Link href="/dashboard" onClick={() => setMobileOpen(false)}>
            <Image
              src="/crygle-academy.svg"
              alt="Crygle Academy"
              width={175}
              height={52}
              priority
            />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup navigasi"
            className="rounded-md p-1 text-[#727886] md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="my-6 flex items-center gap-2.5 rounded-[10px] border border-[#e9ebf0] px-3 py-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#f0f4f9] text-[11px] font-bold text-[#235F9C]">
            CA
          </span>
          <div className="min-w-0 flex-1">
            <b className="block truncate text-xs font-semibold">Workspace kursus</b>
            <small className="block text-[11px] text-[#727886]">
              {workspaceSubtitle}
            </small>
          </div>
        </div>

        <div className="px-3 pb-2.5 text-[10px] font-semibold tracking-[1.5px] text-[#9195a1]">
          {user.role === "mentor" ? "MENU MENTOR" : "WORKSPACE"}
        </div>

        <nav className="grid gap-1 overflow-y-auto" aria-label="Navigasi utama">
          {navItems.map((item) => {
            const isActive =
              item.href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname.startsWith(item.href);

            if (item.comingSoon) {
              return (
                <div
                  key={item.id}
                  aria-disabled="true"
                  className="flex cursor-not-allowed items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-[13px] text-[#9195a1]"
                >
                  {renderIcon(item.icon)}
                  <span className="flex-1 truncate">{item.label}</span>
                  <span className="rounded bg-[#f4f6f9] px-1.5 py-0.5 text-[10px] font-medium text-[#727886]">
                    Segera hadir
                  </span>
                </div>
              );
            }

            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-[13px] transition ${
                  isActive
                    ? "bg-[#f0f5fa] font-semibold text-[#235F9C]"
                    : "text-[#707482] hover:bg-[#f3f6fa]"
                }`}
              >
                {renderIcon(item.icon)}
                <span className="flex-1 truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto pt-5">
          <div className="rounded-xl border border-[#ecf1f6] bg-[#f9fbfd] p-3.5">
            <BookOpen className="mb-1.5 h-4 w-4 text-[#235F9C]" />
            <b className="block text-xs font-semibold">
              {user.role === "mentor" ? "Fokus mengajar." : "Lebih rapi, lebih fokus."}
            </b>
            <p className="mt-1 text-[11px] leading-relaxed text-[#727886]">
              {user.role === "mentor"
                ? "Kelola jurnal kelas dan kehadiran siswa Anda."
                : "Semua administrasi kursus dalam satu ruang kerja."}
            </p>
          </div>

          <div className="mt-4 flex items-center gap-2.5 border-t border-[#e9ebf0] pt-4">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eaf1f8] text-xs font-semibold text-[#235F9C]">
              {initials(user.fullName)}
            </span>
            <div className="min-w-0 flex-1">
              <b className="block truncate text-xs font-semibold">{user.fullName}</b>
              <small className="block text-[11px] text-[#727886]">
                {ROLE_LABELS[user.role]}
              </small>
            </div>
            <form action={logoutAction}>
              <button
                type="submit"
                title="Keluar"
                aria-label="Keluar"
                className="rounded-lg border border-[#e9ebf0] p-2 text-[#727886] transition hover:bg-[#fff1f1] hover:text-[#b73943]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Mobile scrim */}
      {mobileOpen && (
        <button
          type="button"
          aria-label="Tutup navigasi"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-20 bg-black/30 md:hidden"
        />
      )}

      {/* Main shell */}
      <div className="md:ml-[244px]">
        <header className="flex h-[68px] items-center justify-between border-b border-[#e9ebf0] bg-white px-5 md:h-[76px] md:px-9">
          <div className="flex items-center gap-2.5 text-xs text-[#727886]">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka navigasi"
              className="rounded-md p-1.5 text-[#20232c] md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span>Workspace</span>
            <ChevronRight className="h-3.5 w-3.5" />
            <b className="font-medium text-[#4c515e]">
              {activeItem?.label ?? "Ringkasan"}
            </b>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#727886]">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#f0f5fa] px-2.5 py-1 font-medium text-[#235F9C]">
              {ROLE_LABELS[user.role]}
            </span>
            <span className="hidden sm:inline">{user.email}</span>
          </div>
        </header>

        <main className="mx-auto max-w-[1400px] px-5 py-7 md:px-9">
          {forbiddenError && (
            <div
              role="alert"
              className="mb-6 flex items-center gap-2.5 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-4 py-3 text-xs text-[#b44954]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Anda tidak memiliki izin untuk membuka halaman tersebut.</span>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
