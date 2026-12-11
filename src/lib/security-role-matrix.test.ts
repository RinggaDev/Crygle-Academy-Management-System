import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/lib/auth";
import { can, type PermissionAction, type UserRole } from "@/lib/permissions";

const mockRequireAuth = vi.fn();

vi.mock("@/lib/auth", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    requireAuth: () => mockRequireAuth(),
    requirePagePermission: async (action: PermissionAction) => {
      const user = await mockRequireAuth();
      if (!can(user.role, action)) {
        throw new AuthorizationError("Akses ditolak.", "FORBIDDEN");
      }
      return user;
    },
    requireActionPermission: async (action: PermissionAction) => {
      const user = await mockRequireAuth();
      if (!can(user.role, action)) {
        throw new AuthorizationError("Akses ditolak.", "FORBIDDEN");
      }
      return user;
    },
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    rpc: vi.fn(async () => ({ data: null, error: null })),
    from: vi.fn(() => ({
      select: () => ({
        order: () => ({
          order: () => ({
            range: async () => ({ data: [], count: 0, error: null }),
          }),
        }),
        limit: async () => ({ data: [], error: null }),
      }),
    })),
  })),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { approveRegistrationAction } from "@/features/admissions/actions";
import { saveStudentEnrollmentAction } from "@/features/students/actions";
import {
  recordPaymentAction,
  voidPaymentAction,
} from "@/features/payments/actions";
import { generateClassSessionsAction } from "@/features/schedule/actions";
import { saveSessionJournalAction } from "@/features/teaching/actions";
import {
  createExpenseCategoryAction,
  freezeMonthSummaryAction,
  reopenMonthAction,
} from "@/features/finance/actions";
import { listAuditLogsWorkspace } from "@/features/audit/queries";
import {
  createProgramAction,
  toggleProgramActiveAction,
  updateAppSettingsAction,
} from "@/features/settings/actions";
import { getSettingsWorkspace } from "@/features/settings/queries";
import { GET as getInvoicePdf } from "@/app/api/invoices/[billId]/pdf/route";
import { GET as getSchedulePdf } from "@/app/api/schedule/pdf/route";
import { GET as getExportPdf } from "@/app/api/exports/[month]/pdf/route";
import { GET as getExportXlsx } from "@/app/api/exports/[month]/xlsx/route";
import { GET as getExportAttendance } from "@/app/api/exports/[month]/attendance/route";

function setCaller(role: UserRole | null) {
  if (!role) {
    mockRequireAuth.mockRejectedValue(
      new AuthorizationError("Silakan masuk terlebih dahulu.", "UNAUTHENTICATED")
    );
    return;
  }
  mockRequireAuth.mockResolvedValue({
    id: "00000000-0000-4000-8000-000000000001",
    email: `${role}@example.invalid`,
    fullName: role,
    role,
  });
}

describe("Server role-by-action & secrets matrix (T10-3, T10-4)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("T10-3 refuses forbidden roles on every server action and audit viewer", async () => {
    const fd = new FormData();

    // Mentor refused on admissions, students, payments, schedule, finance, exports, audit
    setCaller("mentor");
    expect((await approveRegistrationAction({ ok: false, error: null }, fd)).ok).toBe(false);
    expect((await saveStudentEnrollmentAction({ ok: false, error: null }, fd)).ok).toBe(false);
    expect((await recordPaymentAction({ ok: false, error: null }, fd)).ok).toBe(false);
    expect((await voidPaymentAction({ ok: false, error: null }, fd)).ok).toBe(false);
    expect((await generateClassSessionsAction({ ok: false, error: null }, fd)).ok).toBe(false);
    expect((await createExpenseCategoryAction({ ok: false, error: null }, fd)).ok).toBe(false);
    expect((await reopenMonthAction({ ok: false, error: null }, fd)).ok).toBe(false);
    expect((await freezeMonthSummaryAction({ ok: false, error: null }, fd)).ok).toBe(false);
    expect((await createProgramAction({ ok: false, error: null }, fd)).ok).toBe(false);
    expect((await toggleProgramActiveAction("00000000-0000-4000-8000-000000000001", false)).ok).toBe(false);
    expect((await updateAppSettingsAction({ ok: false, error: null }, fd)).ok).toBe(false);
    await expect(getSettingsWorkspace()).rejects.toBeInstanceOf(AuthorizationError);
    await expect(listAuditLogsWorkspace({})).rejects.toBeInstanceOf(AuthorizationError);

    // Admin refused on voidPayment, finance, month reopen, exports, and mentor journal write
    setCaller("admin");
    expect((await voidPaymentAction({ ok: false, error: null }, fd)).ok).toBe(false);
    expect((await createExpenseCategoryAction({ ok: false, error: null }, fd)).ok).toBe(false);
    expect((await reopenMonthAction({ ok: false, error: null }, fd)).ok).toBe(false);
    expect((await freezeMonthSummaryAction({ ok: false, error: null }, fd)).ok).toBe(false);
    expect((await saveSessionJournalAction({ ok: false, error: null }, fd)).ok).toBe(false);
    expect((await createProgramAction({ ok: false, error: null }, fd)).ok).toBe(false);
    expect((await toggleProgramActiveAction("00000000-0000-4000-8000-000000000001", false)).ok).toBe(false);
    expect((await updateAppSettingsAction({ ok: false, error: null }, fd)).ok).toBe(false);
    await expect(getSettingsWorkspace()).rejects.toBeInstanceOf(AuthorizationError);
    // Admin CAN read audit logs
    await expect(listAuditLogsWorkspace({})).resolves.toMatchObject({ page: 1 });

    // Founder refused on mentor journal write
    setCaller("founder");
    expect((await saveSessionJournalAction({ ok: false, error: null }, fd)).ok).toBe(false);
  });

  it("T10-3 refuses forbidden roles on all protected API routes (401/403)", async () => {
    const req = new Request("http://localhost:3000/api/test");

    setCaller(null);
    expect((await getInvoicePdf(req, { params: Promise.resolve({ billId: "b1" }) })).status).toBe(401);
    expect((await getSchedulePdf(req)).status).toBe(401);
    expect((await getExportPdf(req, { params: Promise.resolve({ month: "2026-11" }) })).status).toBe(401);

    setCaller("mentor");
    expect((await getInvoicePdf(req, { params: Promise.resolve({ billId: "b1" }) })).status).toBe(403);
    expect((await getExportPdf(req, { params: Promise.resolve({ month: "2026-11" }) })).status).toBe(403);
    expect((await getExportXlsx(req, { params: Promise.resolve({ month: "2026-11" }) })).status).toBe(403);
    expect((await getExportAttendance(req, { params: Promise.resolve({ month: "2026-11" }) })).status).toBe(403);

    setCaller("admin");
    expect((await getExportPdf(req, { params: Promise.resolve({ month: "2026-11" }) })).status).toBe(403);
    expect((await getExportXlsx(req, { params: Promise.resolve({ month: "2026-11" }) })).status).toBe(403);
    expect((await getExportAttendance(req, { params: Promise.resolve({ month: "2026-11" }) })).status).toBe(403);
  });

  it("T10-4 confirms server secrets never appear in client components", () => {
    const walk = (dir: string): string[] => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      return entries.flatMap((e) => {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) return walk(full);
        return e.name.endsWith(".ts") || e.name.endsWith(".tsx") ? [full] : [];
      });
    };

    const srcFiles = walk(path.join(process.cwd(), "src"));
    for (const file of srcFiles) {
      if (file.endsWith(".test.ts") || file.endsWith(".test.tsx")) continue;
      const content = fs.readFileSync(file, "utf8");
      const isClient =
        content.startsWith('"use client"') || content.startsWith("'use client'");
      if (isClient) {
        expect(content).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
        expect(content).not.toContain("REGISTRATION_IP_SALT");
      }
    }
  });
});
