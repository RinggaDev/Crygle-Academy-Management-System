import { beforeEach, describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
import { PDFDocument } from "pdf-lib";
import { AuthorizationError } from "@/lib/auth";

const mockRequireActionPermission = vi.fn();
const mockRpc = vi.fn();

vi.mock("@/lib/auth", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    requireActionPermission: (...args: unknown[]) =>
      mockRequireActionPermission(...args),
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    rpc: (...args: unknown[]) => mockRpc(...args),
  })),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import {
  createExpenseCategoryAction,
  freezeMonthSummaryAction,
  saveExpenseAction,
} from "./actions";
import {
  buildAttendanceRecapCsv,
  buildMonthlyReportPdfBytes,
  buildMonthlyReportXlsxBuffer,
} from "./exports";

describe("Finance & exports actions, PDF, Excel, and role checks (T8-4, T8-5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("T8-4 generates valid PDF and 4-sheet Excel matching screen summary numbers", async () => {
    const payload = {
      month: "2026-11",
      periodLabel: "November 2026",
      companyName: "Crygle Academy",
      companyAddress: "Jl. Contoh No. 1, Jakarta",
      founderName: "Dimas",
      isFrozen: true,
      registrationsCount: 4,
      summary: {
        month: "2026-11",
        billed: 1_500_000,
        unpaid: 300_000,
        received: 1_200_000,
        expensesTotal: 450_000,
        mentorHonor: 350_000,
        netCash: 750_000,
        openingCash: 3_400_000,
        closingCash: 4_150_000,
      },
      payments: [
        {
          invoiceNumber: "INV-202611-AAAAAAAA",
          studentName: "Alya Putri",
          classGroupName: "Illustration A",
          paidOn: "2026-11-10",
          amount: 1_200_000,
          method: "Transfer bank",
        },
      ],
      expenses: [
        {
          spentOn: "2026-11-12",
          name: "Honor Mentor Nov",
          categoryName: "Honor mentor",
          amount: 350_000,
        },
        {
          spentOn: "2026-11-14",
          name: "Internet",
          categoryName: "Operasional",
          amount: 100_000,
        },
      ],
      bills: [
        {
          invoiceNumber: "INV-202611-AAAAAAAA",
          studentName: "Alya Putri",
          classGroupName: "Illustration A",
          billType: "Reguler",
          amount: 1_500_000,
          paidAmount: 1_200_000,
          balance: 300_000,
          status: "Sebagian",
        },
      ],
    };

    const pdfBytes = await buildMonthlyReportPdfBytes(payload);
    expect(Buffer.from(pdfBytes).subarray(0, 5).toString("ascii")).toBe(
      "%PDF-"
    );
    const loadedPdf = await PDFDocument.load(pdfBytes);
    expect(loadedPdf.getPageCount()).toBe(1);

    const xlsxBytes = await buildMonthlyReportXlsxBuffer(payload);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsxBytes.buffer as ArrayBuffer);

    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Ringkasan",
      "Pembayaran",
      "Pengeluaran",
      "Tagihan",
    ]);

    const summarySheet = wb.getWorksheet("Ringkasan")!;
    const summaryMap = new Map<string, unknown>();
    summarySheet.eachRow((row, rowNumber) => {
      if (rowNumber > 1) {
        summaryMap.set(String(row.getCell(1).value), row.getCell(2).value);
      }
    });
    expect(summaryMap.get("Pendapatan diterima (Received)")).toBe(1_200_000);
    expect(summaryMap.get("Total pengeluaran")).toBe(450_000);
    expect(summaryMap.get("Hasil bersih kas (Net cash)")).toBe(750_000);
    expect(summaryMap.get("Saldo akhir")).toBe(4_150_000);

    const csv = buildAttendanceRecapCsv([
      {
        enrollmentId: "e1",
        studentName: "Alya",
        classGroupId: "cg1",
        classGroupName: "Illustration A",
        present: 3,
        excused: 0,
        sick: 0,
        absent: 0,
        total: 3,
        percentage: 100,
        concern: false,
      },
    ]);
    expect(csv).toContain('"Alya","Illustration A","3","0","0","0","3","100%","Terpantau"');
  });

  it("T8-5 refuses Admin and Mentor on finance and export server actions", async () => {
    mockRequireActionPermission.mockRejectedValue(
      new AuthorizationError("Hanya Founder yang dapat mengakses.", "FORBIDDEN")
    );

    const fdCat = new FormData();
    fdCat.set("name", "Internet");
    expect((await createExpenseCategoryAction({ ok: false, error: null }, fdCat)).ok).toBe(false);

    const fdExp = new FormData();
    fdExp.set("name", "Sewa");
    fdExp.set("categoryId", "00000000-0000-4000-8000-000000000001");
    fdExp.set("amount", "100000");
    fdExp.set("spentOn", "2026-11-10");
    expect((await saveExpenseAction({ ok: false, error: null }, fdExp)).ok).toBe(false);

    const fdFreeze = new FormData();
    fdFreeze.set("month", "2026-10");
    expect((await freezeMonthSummaryAction({ ok: false, error: null }, fdFreeze)).ok).toBe(false);

    expect(mockRpc).not.toHaveBeenCalled();
  });
});
