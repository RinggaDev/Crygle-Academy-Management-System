import ExcelJS from "exceljs";
import { describe, expect, it, vi } from "vitest";
import {
  MAX_IMPORT_FILE_BYTES,
  mapImportRows,
  parseExcelWorkbookBuffer,
  validateImportFileMetadata,
} from "./parser";

/**
 * Builds an in-memory FAKE .xlsx file matching the exact quirks of the client's spreadsheet:
 * - Empty rows marked "Active" (like the 94 empty Active rows in 00-project-brief.md)
 * - Messy/formatted valid phone numbers (+62, dashes, spaces) and invalid/missing phones
 * - Siblings sharing the same WhatsApp number
 * - Repeated student enrolled in two different programs
 * - Every status: Active, Graduated, Terminated
 * - "UI/UX Design Advance" mapped to "UI/UX Design"
 * - Unknown program error and intra-file duplicate row
 */
async function buildFakeStudentExcelBuffer(): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Data Siswa");

  ws.addRow(["Student Name", "WhatsApp", "Program", "Status"]);

  // 1. Sibling 1 (Active, messy phone with spaces & dashes)
  ws.addRow(["Alya Pratama", "+62 812-1111-2222", "Illustration", "Active"]);
  // 2. Sibling 2 sharing the exact same phone (Graduated)
  ws.addRow(["Bima Pratama", "6281211112222", "3D Design", "Graduated"]);
  // 3. Repeated student (Alya Pratama) in a second program: "UI/UX Design Advance" -> "UI/UX Design"
  ws.addRow([
    "  alya   pratama ",
    "62-812-1111-2222",
    "UI/UX Design Advance",
    "Active",
  ]);
  // 4. Terminated student -> mapped to stopped
  ws.addRow([
    "Cahya Nugraha",
    "0813-5555-6666",
    "Web Programming",
    "Terminated",
  ]);
  // 5. Empty student name rows marked "Active" (mimicking the 94 empty Active rows)
  ws.addRow(["", "", "", "Active"]);
  ws.addRow(["   ", "", "Illustration", "Active"]);
  // 6. Completely blank row in the middle
  ws.addRow(["", "", "", ""]);
  // 7. Bad phones (too short & empty) -> preview warnings, not silent skips
  ws.addRow(["Dito Kurnia", "08123", "Illustration", "Active"]);
  ws.addRow(["Eka Sari", "", "3D Design", "Graduated"]);
  // 8. Unknown program -> preview error
  ws.addRow(["Fajar Ramadhan", "081399998888", "Data Science", "Active"]);
  // 9. Exact intra-file duplicate of row 1
  ws.addRow(["Alya Pratama", "6281211112222", "Illustration", "Active"]);

  const buf = await wb.xlsx.writeBuffer();
  return buf as ArrayBuffer;
}

describe("student Excel import parser and mapper (ADM-9, ADM-10, T4-2)", () => {
  it("T4-2 & ADM-9 parses fake .xlsx file covering empty Active rows, bad phones, shared sibling phone, multi-program student, every status, and UI/UX Design Advance", async () => {
    const logSpy = vi.spyOn(console, "log");
    const warnSpy = vi.spyOn(console, "warn");
    const errorSpy = vi.spyOn(console, "error");

    const buffer = await buildFakeStudentExcelBuffer();
    const parsed = await parseExcelWorkbookBuffer(buffer);

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    // Completely blank row is ignored; 10 non-blank rows are evaluated
    expect(parsed.rows).toHaveLength(10);

    const preview = mapImportRows(parsed.rows, {
      defaultStartMonth: "2026-12",
    });

    // 4 valid enrollments to import:
    // 1) Alya Pratama - Illustration (active, needsReview)
    // 2) Bima Pratama - 3D Design (graduated, shares phone with Alya!)
    // 3) Alya Pratama - UI/UX Design (mapped from "UI/UX Design Advance", active, needsReview)
    // 4) Cahya Nugraha - Web Programming (Terminated -> stopped)
    expect(preview.rowsToImport).toHaveLength(4);
    expect(preview.counts).toEqual({
      toImport: 4,
      activeNeedsReview: 2,
      graduated: 1,
      stopped: 1,
      skippedEmpty: 2,
      warnings: 3, // 2 bad phones + 1 intra-file duplicate
      errors: 1, // 1 unknown program
      alreadyExisting: 0,
    });

    const [alyaIll, bima3d, alyaUiux, cahyaWeb] = preview.rowsToImport;

    // Siblings with same phone remain separate entries with distinct sourceKeys (phone is NOT used as ID)
    expect(alyaIll.phone).toBe("6281211112222");
    expect(bima3d.phone).toBe("6281211112222");
    expect(alyaIll.sourceKey).not.toBe(bima3d.sourceKey);

    // Repeated student in two programs has two distinct sourceKeys, and "UI/UX Design Advance" becomes "UI/UX Design"
    expect(alyaUiux.programName).toBe("UI/UX Design");
    expect(alyaUiux.mappedFromProgram).toBe("UI/UX Design Advance");
    expect(alyaUiux.sourceKey).not.toBe(alyaIll.sourceKey);

    // Every status mapped properly + active rows marked needsReview
    expect(alyaIll.status).toBe("active");
    expect(alyaIll.needsReview).toBe(true);
    expect(bima3d.status).toBe("graduated");
    expect(bima3d.needsReview).toBe(false);
    expect(cahyaWeb.status).toBe("stopped");
    expect(cahyaWeb.needsReview).toBe(false);

    // Default guardian_name = "-" and startMonth = "2026-12-01"
    expect(alyaIll.guardianName).toBe("-");
    expect(alyaIll.startMonth).toBe("2026-12-01");

    // Skipped rows carry clear Indonesian reasons for empty Active rows, bad phones, unknown program, and duplicate
    expect(preview.skippedRows).toHaveLength(6);
    expect(
      preview.skippedRows.some(
        (r) =>
          r.severity === "skip" &&
          r.reason.includes("Nama siswa kosong") &&
          r.reason.includes("Active")
      )
    ).toBe(true);
    expect(
      preview.skippedRows.filter(
        (r) => r.severity === "warning" && r.reason.includes("Nomor WhatsApp")
      )
    ).toHaveLength(2);
    expect(
      preview.skippedRows.some(
        (r) =>
          r.severity === "error" &&
          r.reason.includes('Program tidak dikenali: "Data Science"')
      )
    ).toBe(true);
    expect(
      preview.skippedRows.some(
        (r) =>
          r.severity === "warning" &&
          r.reason.includes("Baris duplikat di dalam file")
      )
    ).toBe(true);

    // Never log names or phone numbers
    expect(logSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();

    logSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it("ADM-10 running preview/mapping a second time against already-imported sourceKeys produces 0 rowsToImport", async () => {
    const buffer = await buildFakeStudentExcelBuffer();
    const parsed = await parseExcelWorkbookBuffer(buffer);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const firstRun = mapImportRows(parsed.rows, {
      defaultStartMonth: "2026-12",
    });
    expect(firstRun.rowsToImport).toHaveLength(4);

    const existingSourceKeys = new Set(
      firstRun.rowsToImport.map((r) => r.sourceKey)
    );

    const secondRun = mapImportRows(parsed.rows, {
      defaultStartMonth: "2026-12",
      existingSourceKeys,
    });

    expect(secondRun.rowsToImport).toHaveLength(0);
    expect(secondRun.counts.alreadyExisting).toBe(4);
  });

  it("validates upload file extension, non-empty size, and 5 MB limit", () => {
    expect(
      validateImportFileMetadata({ name: "siswa.csv", size: 1024 }).ok
    ).toBe(false);
    expect(
      validateImportFileMetadata({ name: "siswa.xlsx", size: 0 }).ok
    ).toBe(false);
    expect(
      validateImportFileMetadata({
        name: "siswa.xlsx",
        size: MAX_IMPORT_FILE_BYTES + 1,
      }).ok
    ).toBe(false);
    expect(
      validateImportFileMetadata({ name: "Data Siswa.XLSX", size: 24_000 }).ok
    ).toBe(true);
  });
});
