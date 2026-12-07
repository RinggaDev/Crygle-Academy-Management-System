import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/lib/auth-guards";

const requireActionPermissionMock = vi.fn();
const requirePagePermissionMock = vi.fn();
const rpcMock = vi.fn();
const fromMock = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  AuthorizationError,
  requireActionPermission: (...args: unknown[]) =>
    requireActionPermissionMock(...args),
  requirePagePermission: (...args: unknown[]) =>
    requirePagePermissionMock(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    rpc: rpcMock,
    from: fromMock,
  }),
}));

import {
  confirmStudentImportAction,
  previewStudentImportAction,
  resolveNeedsReviewAction,
  saveStudentEnrollmentAction,
} from "./actions";
import { getStudentImportWorkspace, listStudentsWorkspace } from "./queries";

describe("Students & Excel import server actions and Mentor refusal (STU-10, ADM-9, ADM-10, ADM-11, T4-1, T4-3)", () => {
  beforeEach(() => {
    requireActionPermissionMock.mockReset();
    requirePagePermissionMock.mockReset();
    rpcMock.mockReset();
    fromMock.mockReset();
  });

  it("STU-10 / ADM-11 / T4-1 Mentor is refused on the server for student list, import page, and every write/import action", async () => {
    const forbidden = new AuthorizationError(
      "Anda tidak memiliki izin untuk mengakses fitur ini.",
      "FORBIDDEN"
    );

    requirePagePermissionMock.mockRejectedValue(forbidden);
    await expect(listStudentsWorkspace({})).rejects.toThrowError(
      AuthorizationError
    );
    await expect(getStudentImportWorkspace()).rejects.toThrowError(
      AuthorizationError
    );

    requireActionPermissionMock.mockRejectedValue(forbidden);

    const saveFd = new FormData();
    saveFd.set("fullName", "Siswa Baru");
    saveFd.set("guardianName", "Wali");
    saveFd.set("phone", "08123456789");
    saveFd.set("programId", "20000000-0000-4000-8000-000000000001");
    saveFd.set("status", "pending");

    const saveRes = await saveStudentEnrollmentAction(
      { ok: false, error: null },
      saveFd
    );
    expect(saveRes.ok).toBe(false);
    expect(saveRes.error).toContain("tidak memiliki izin");

    const fixFd = new FormData();
    fixFd.set("enrollmentId", "60000000-0000-4000-8000-000000000008");
    fixFd.set("classGroupId", "30000000-0000-4000-8000-000000000001");
    fixFd.set("monthlyFee", "400000");

    const fixRes = await resolveNeedsReviewAction(
      { ok: false, error: null },
      fixFd
    );
    expect(fixRes.ok).toBe(false);
    expect(fixRes.error).toContain("tidak memiliki izin");

    const previewRes = await previewStudentImportAction(
      { ok: false, error: null },
      new FormData()
    );
    expect(previewRes.ok).toBe(false);
    expect(previewRes.error).toContain("tidak memiliki izin");

    const confirmRes = await confirmStudentImportAction([]);
    expect(confirmRes.ok).toBe(false);
    expect(confirmRes.error).toContain("tidak memiliki izin");

    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("ADM-9 previewStudentImportAction runs dry-run preview without calling any write RPC (cancelling saves nothing)", async () => {
    requireActionPermissionMock.mockResolvedValue({
      id: "u-admin",
      role: "admin",
    });

    fromMock.mockReturnValue({
      select: () => ({
        not: async () => ({
          data: [],
          error: null,
        }),
      }),
    });

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Sheet1");
    ws.addRow(["Student Name", "WhatsApp", "Program", "Status"]);
    ws.addRow(["Alya Pratama", "081234567890", "UI/UX Design Advance", "Active"]);
    ws.addRow(["", "", "", "Active"]);
    const buf = await wb.xlsx.writeBuffer();

    const file = new File([buf], "fake-students.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const fd = new FormData();
    fd.set("file", file);

    const previewRes = await previewStudentImportAction(
      { ok: false, error: null },
      fd
    );

    expect(previewRes.ok).toBe(true);
    expect(previewRes.preview?.rowsToImport).toHaveLength(1);
    expect(previewRes.preview?.skippedRows).toHaveLength(1);
    // Dry run: zero RPC calls and zero database mutations
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("ADM-10 & T4-3 confirmStudentImportAction and saveStudentEnrollmentAction invoke atomic audit RPCs for Admin and Founder", async () => {
    requireActionPermissionMock.mockResolvedValue({
      id: "u-founder",
      role: "founder",
    });

    rpcMock.mockResolvedValueOnce({
      data: {
        student_id: "s-1",
        enrollment_id: "e-1",
      },
      error: null,
    });

    const createFd = new FormData();
    createFd.set("fullName", "Raka Pratama");
    createFd.set("guardianName", "Ibu Rina");
    createFd.set("phone", "0812-3456-7890");
    createFd.set("programId", "20000000-0000-4000-8000-000000000001");
    createFd.set("classGroupId", "30000000-0000-4000-8000-000000000001");
    createFd.set("monthlyFee", "400000");
    createFd.set("startMonth", "2026-12");
    createFd.set("status", "active");

    const createRes = await saveStudentEnrollmentAction(
      { ok: false, error: null },
      createFd
    );
    expect(createRes.ok).toBe(true);
    expect(rpcMock).toHaveBeenCalledWith(
      "create_student_enrollment_with_audit",
      expect.objectContaining({
        p_full_name: "Raka Pratama",
        p_phone: "081234567890",
        p_status: "active",
        p_monthly_fee: 400000,
      })
    );

    rpcMock.mockResolvedValueOnce({
      data: {
        imported_count: 1,
        already_imported_count: 0,
        created_students_count: 1,
        reused_students_count: 0,
      },
      error: null,
    });

    const importRes = await confirmStudentImportAction([
      {
        rowNumber: 2,
        fullName: "Alya Pratama",
        guardianName: "-",
        phone: "081234567890",
        grade: null,
        programName: "UI/UX Design",
        mappedFromProgram: "UI/UX Design Advance",
        status: "active",
        rawStatus: "Active",
        sourceKey: "ignored-and-recomputed-server-side",
        startMonth: "2026-12-01",
        finishedOn: null,
        needsReview: true,
      },
    ]);

    expect(importRes.ok).toBe(true);
    expect(importRes.counts?.importedCount).toBe(1);
    expect(rpcMock).toHaveBeenCalledWith(
      "import_students_batch_with_audit",
      expect.objectContaining({
        p_rows: [
          expect.objectContaining({
            full_name: "Alya Pratama",
            program_name: "UI/UX Design",
            status: "active",
          }),
        ],
      })
    );
  });
});
