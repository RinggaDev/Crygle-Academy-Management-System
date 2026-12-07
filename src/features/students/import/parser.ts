import ExcelJS from "exceljs";
import {
  buildDedupeKey,
  cleanPhone,
  isValidPhone,
  monthInputToFirstOfMonthDate,
  normalizeText,
  type ProgramName,
} from "@/features/admissions/rules";
import { isValidIsoDate, type EnrollmentStatus } from "../rules";

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export type ImportedEnrollmentStatus = Extract<
  EnrollmentStatus,
  "active" | "graduated" | "stopped"
>;

export interface RawSpreadsheetRow {
  rowNumber: number;
  studentName: string;
  guardianName: string;
  phone: string;
  program: string;
  status: string;
  grade: string;
  startMonth: string;
  finishedOn: string;
}

export interface MappedImportRow {
  rowNumber: number;
  fullName: string;
  guardianName: string;
  phone: string;
  grade: string | null;
  programName: ProgramName;
  mappedFromProgram: string | null;
  status: ImportedEnrollmentStatus;
  rawStatus: string;
  sourceKey: string;
  startMonth: string; // YYYY-MM-01
  finishedOn: string | null;
  needsReview: boolean;
}

export type ImportSkipSeverity = "skip" | "warning" | "error";

export interface SkippedImportRow {
  rowNumber: number;
  studentName: string;
  phone: string;
  program: string;
  status: string;
  severity: ImportSkipSeverity;
  reason: string;
}

export interface ImportPreviewResult {
  totalRowsScanned: number;
  rowsToImport: MappedImportRow[];
  skippedRows: SkippedImportRow[];
  counts: {
    toImport: number;
    activeNeedsReview: number;
    graduated: number;
    stopped: number;
    skippedEmpty: number;
    warnings: number;
    errors: number;
    alreadyExisting: number;
  };
}

const PROGRAM_ALIASES: Record<string, ProgramName> = {
  illustration: "Illustration",
  ilustrasi: "Illustration",
  "ui/ux design": "UI/UX Design",
  "ui/ux design advance": "UI/UX Design",
  "ui/ux design advanced": "UI/UX Design",
  "ui ux design": "UI/UX Design",
  "ui ux design advance": "UI/UX Design",
  "web programming": "Web Programming",
  "3d design": "3D Design",
};

const STATUS_ALIASES: Record<string, ImportedEnrollmentStatus> = {
  active: "active",
  aktif: "active",
  graduated: "graduated",
  lulus: "graduated",
  terminated: "stopped",
  stopped: "stopped",
  nonaktif: "stopped",
};

type ColumnRole =
  | "studentName"
  | "guardianName"
  | "phone"
  | "program"
  | "status"
  | "grade"
  | "startMonth"
  | "finishedOn";

const HEADER_PATTERNS: Record<ColumnRole, readonly string[]> = {
  studentName: [
    "student name",
    "nama siswa",
    "nama lengkap siswa",
    "nama lengkap",
    "nama peserta",
    "student",
    "siswa",
    "name",
    "nama",
  ],
  guardianName: [
    "guardian name",
    "nama wali",
    "nama orang tua",
    "orang tua",
    "wali",
    "guardian",
    "parent",
  ],
  phone: [
    "whatsapp",
    "no whatsapp",
    "nomor whatsapp",
    "wa",
    "no wa",
    "phone",
    "phone number",
    "no hp",
    "nomor hp",
    "hp",
    "telepon",
    "no telp",
    "kontak",
  ],
  program: [
    "program",
    "program pilihan",
    "course",
    "bidang",
    "jurusan",
  ],
  status: ["status", "status siswa", "student status", "keikutsertaan"],
  grade: ["grade", "kelas sekolah", "sekolah", "tingkat"],
  startMonth: ["start month", "bulan mulai", "periode mulai"],
  finishedOn: [
    "finish date",
    "finished on",
    "tanggal selesai",
    "tanggal lulus",
  ],
};

function normalizeHeaderLabel(raw: string): string {
  return normalizeText(raw).replace(/[._\-()/]+/g, " ").replace(/\s+/g, " ").trim();
}

function matchHeaderRole(headerText: string): ColumnRole | null {
  const normalized = normalizeHeaderLabel(headerText);
  if (!normalized) return null;

  for (const [role, aliases] of Object.entries(HEADER_PATTERNS) as [
    ColumnRole,
    readonly string[],
  ][]) {
    if (aliases.includes(normalized)) {
      return role;
    }
  }

  // Fallback substring matching in safe order
  if (normalized.includes("wali") || normalized.includes("guardian")) {
    return "guardianName";
  }
  if (
    normalized.includes("whatsapp") ||
    normalized.includes("phone") ||
    normalized.includes("telepon") ||
    normalized === "wa" ||
    normalized.includes("no wa") ||
    normalized.includes("no hp")
  ) {
    return "phone";
  }
  if (normalized.includes("program") || normalized.includes("course")) {
    return "program";
  }
  if (normalized.includes("status")) {
    return "status";
  }
  if (normalized.includes("bulan mulai") || normalized.includes("start month")) {
    return "startMonth";
  }
  if (
    normalized.includes("tanggal selesai") ||
    normalized.includes("finish date")
  ) {
    return "finishedOn";
  }
  if (normalized.includes("sekolah") || normalized === "grade") {
    return "grade";
  }
  if (
    normalized.includes("nama") ||
    normalized.includes("student") ||
    normalized === "name"
  ) {
    return "studentName";
  }

  return null;
}

function cellToString(cell: ExcelJS.Cell | undefined): string {
  if (!cell || cell.value === null || cell.value === undefined) {
    return "";
  }

  const val = cell.value;

  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return "";
    return val.toISOString().slice(0, 10);
  }

  if (typeof val === "number") {
    if (!Number.isFinite(val)) return "";
    // Preserve leading zeros if Excel cell text was formatted as digits
    const text = String(cell.text ?? "").trim();
    if (text && /^\+?[\d\s()-]+$/.test(text) && !/[eE]/.test(text)) {
      return text;
    }
    return Math.trunc(val).toString();
  }

  if (typeof val === "boolean") {
    return val ? "true" : "false";
  }

  if (typeof val === "string") {
    return val.trim();
  }

  if (typeof val === "object") {
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText
        .map((part) => String(part?.text ?? ""))
        .join("")
        .trim();
    }
    if ("text" in val && typeof val.text === "string") {
      return val.text.trim();
    }
    if ("result" in val && val.result !== undefined && val.result !== null) {
      if (val.result instanceof Date) {
        return val.result.toISOString().slice(0, 10);
      }
      if (typeof val.result === "number" && Number.isFinite(val.result)) {
        return Math.trunc(val.result).toString();
      }
      return String(val.result).trim();
    }
  }

  return String(cell.text ?? "").trim();
}

export function mapProgramFromExcel(rawProgram: string): {
  programName: ProgramName | null;
  mappedFromProgram: string | null;
} {
  const trimmed = String(rawProgram ?? "").trim();
  if (!trimmed) {
    return { programName: null, mappedFromProgram: null };
  }

  const normalized = normalizeText(trimmed);
  const mapped = PROGRAM_ALIASES[normalized] ?? null;
  if (!mapped) {
    return { programName: null, mappedFromProgram: null };
  }

  const mappedFromProgram =
    normalizeText(mapped) !== normalized ? trimmed : null;

  return {
    programName: mapped,
    mappedFromProgram,
  };
}

export function mapStatusFromExcel(
  rawStatus: string
): ImportedEnrollmentStatus | null {
  const normalized = normalizeText(rawStatus);
  if (!normalized) return null;
  return STATUS_ALIASES[normalized] ?? null;
}

export function validateImportFileMetadata(file: {
  name: string;
  size: number;
}): { ok: true } | { ok: false; error: string } {
  const name = String(file.name ?? "").trim().toLowerCase();
  if (!name.endsWith(".xlsx")) {
    return {
      ok: false,
      error: "Format file tidak didukung. Unggah file Excel berformat .xlsx.",
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      error: "File Excel kosong atau belum dipilih.",
    };
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return {
      ok: false,
      error: "Ukuran file Excel maksimal 5 MB.",
    };
  }
  return { ok: true };
}

/**
 * Parses an .xlsx file buffer using ExcelJS into raw row records.
 * Pure over the input bytes (no filesystem, database, or console logging).
 */
export async function parseExcelWorkbookBuffer(
  inputBuffer: ArrayBuffer | Uint8Array
): Promise<
  | { ok: true; rows: RawSpreadsheetRow[] }
  | { ok: false; error: string }
> {
  try {
    const workbook = new ExcelJS.Workbook();
    const nodeBuffer = Buffer.isBuffer(inputBuffer)
      ? inputBuffer
      : inputBuffer instanceof Uint8Array
        ? Buffer.from(
            inputBuffer.buffer,
            inputBuffer.byteOffset,
            inputBuffer.byteLength
          )
        : Buffer.from(inputBuffer);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await workbook.xlsx.load(nodeBuffer as any);

    const worksheet = workbook.worksheets.find((ws) => ws.rowCount > 0);
    if (!worksheet) {
      return {
        ok: false,
        error: "File Excel tidak memiliki lembar kerja (worksheet) berisi data.",
      };
    }

    let headerRowNumber = -1;
    const columnMap = new Map<ColumnRole, number>();

    const maxScanRow = Math.min(10, worksheet.rowCount);
    for (let r = 1; r <= maxScanRow; r += 1) {
      const candidateMap = new Map<ColumnRole, number>();
      const row = worksheet.getRow(r);
      const maxCol = Math.min(30, Math.max(row.cellCount, worksheet.columnCount));

      for (let c = 1; c <= maxCol; c += 1) {
        const text = cellToString(row.getCell(c));
        const role = matchHeaderRole(text);
        if (role && !candidateMap.has(role)) {
          candidateMap.set(role, c);
        }
      }

      if (
        candidateMap.has("studentName") &&
        (candidateMap.has("program") ||
          candidateMap.has("status") ||
          candidateMap.has("phone"))
      ) {
        headerRowNumber = r;
        for (const [role, colIdx] of candidateMap.entries()) {
          columnMap.set(role, colIdx);
        }
        break;
      }
    }

    if (
      headerRowNumber < 1 ||
      !columnMap.has("studentName") ||
      !columnMap.has("phone") ||
      !columnMap.has("program") ||
      !columnMap.has("status")
    ) {
      return {
        ok: false,
        error:
          "Header kolom tidak lengkap. Pastikan file memiliki kolom Nama Siswa, WhatsApp, Program, dan Status.",
      };
    }

    const getCol = (row: ExcelJS.Row, role: ColumnRole): string => {
      const idx = columnMap.get(role);
      if (!idx) return "";
      return cellToString(row.getCell(idx));
    };

    const rows: RawSpreadsheetRow[] = [];
    for (let r = headerRowNumber + 1; r <= worksheet.rowCount; r += 1) {
      const row = worksheet.getRow(r);
      const record: RawSpreadsheetRow = {
        rowNumber: r,
        studentName: getCol(row, "studentName"),
        guardianName: getCol(row, "guardianName"),
        phone: getCol(row, "phone"),
        program: getCol(row, "program"),
        status: getCol(row, "status"),
        grade: getCol(row, "grade"),
        startMonth: getCol(row, "startMonth"),
        finishedOn: getCol(row, "finishedOn"),
      };

      // Skip trailing physical Excel rows only if every single mapped column is blank
      const hasAnyCellContent =
        record.studentName !== "" ||
        record.guardianName !== "" ||
        record.phone !== "" ||
        record.program !== "" ||
        record.status !== "" ||
        record.grade !== "" ||
        record.startMonth !== "" ||
        record.finishedOn !== "";

      if (!hasAnyCellContent) {
        continue;
      }

      rows.push(record);
    }

    return { ok: true, rows };
  } catch {
    return {
      ok: false,
      error:
        "File Excel tidak dapat dibaca. Pastikan file berformat .xlsx yang valid.",
    };
  }
}

/**
 * Pure business rule mapper for student Excel import preview & confirmation.
 * Never logs names or phone numbers.
 */
export function mapImportRows(
  rawRows: readonly RawSpreadsheetRow[],
  options: {
    defaultStartMonth: string; // YYYY-MM
    existingSourceKeys?: ReadonlySet<string>;
  }
): ImportPreviewResult {
  const fallbackStartMonth =
    monthInputToFirstOfMonthDate(options.defaultStartMonth) ?? "2026-12-01";
  const existingKeys = options.existingSourceKeys ?? new Set<string>();
  const seenInFile = new Set<string>();

  const rowsToImport: MappedImportRow[] = [];
  const skippedRows: SkippedImportRow[] = [];

  let activeNeedsReview = 0;
  let graduated = 0;
  let stopped = 0;
  let skippedEmpty = 0;
  let warnings = 0;
  let errors = 0;
  let alreadyExisting = 0;

  for (const raw of rawRows) {
    const fullName = String(raw.studentName ?? "").trim();
    const rawPhone = String(raw.phone ?? "").trim();
    const cleanedDigits = cleanPhone(rawPhone);
    const rawProgram = String(raw.program ?? "").trim();
    const rawStatus = String(raw.status ?? "").trim();

    // 1. Skip empty rows (including the 94 empty rows marked Active in the client file)
    if (!fullName) {
      skippedEmpty += 1;
      skippedRows.push({
        rowNumber: raw.rowNumber,
        studentName: "(Kosong)",
        phone: rawPhone,
        program: rawProgram,
        status: rawStatus,
        severity: "skip",
        reason: rawStatus
          ? `Nama siswa kosong (baris kosong meskipun status tertulis "${rawStatus}")`
          : "Nama siswa kosong",
      });
      continue;
    }

    // 2. Phone cleaning & validation (9 to 15 digits). Invalid phone becomes a visible preview warning, not a silent skip.
    if (!isValidPhone(cleanedDigits)) {
      warnings += 1;
      skippedRows.push({
        rowNumber: raw.rowNumber,
        studentName: fullName,
        phone: rawPhone || "(Kosong)",
        program: rawProgram,
        status: rawStatus,
        severity: "warning",
        reason:
          cleanedDigits.length === 0
            ? "Peringatan: Nomor WhatsApp kosong (wajib 9–15 angka)"
            : `Peringatan: Nomor WhatsApp tidak valid (${cleanedDigits.length} angka; wajib 9–15 angka)`,
      });
      continue;
    }

    // 3. Program mapping ("UI/UX Design Advance" -> "UI/UX Design"; unknown program -> preview error)
    const { programName, mappedFromProgram } = mapProgramFromExcel(rawProgram);
    if (!programName) {
      errors += 1;
      skippedRows.push({
        rowNumber: raw.rowNumber,
        studentName: fullName,
        phone: cleanedDigits,
        program: rawProgram || "(Kosong)",
        status: rawStatus,
        severity: "error",
        reason: rawProgram
          ? `Program tidak dikenali: "${rawProgram}"`
          : "Program belum diisi",
      });
      continue;
    }

    // 4. Status mapping (Active -> active, Graduated -> graduated, Terminated -> stopped)
    const mappedStatus = mapStatusFromExcel(rawStatus);
    if (!mappedStatus) {
      errors += 1;
      skippedRows.push({
        rowNumber: raw.rowNumber,
        studentName: fullName,
        phone: cleanedDigits,
        program: programName,
        status: rawStatus || "(Kosong)",
        severity: "error",
        reason: rawStatus
          ? `Status tidak dikenali: "${rawStatus}"`
          : "Status belum diisi",
      });
      continue;
    }

    // 5. Optional start month & finish date normalization
    const rawStartMonth = String(raw.startMonth ?? "").trim();
    const normalizedStartMonth = rawStartMonth
      ? (monthInputToFirstOfMonthDate(rawStartMonth.slice(0, 7)) ??
        fallbackStartMonth)
      : fallbackStartMonth;

    const rawFinished = String(raw.finishedOn ?? "").trim();
    const finishedOn =
      rawFinished && isValidIsoDate(rawFinished) ? rawFinished : null;

    // 6. Dedupe / source_key check (repeat-safe across runs and inside the same file)
    const sourceKey = buildDedupeKey({
      studentName: fullName,
      phone: cleanedDigits,
      program: programName,
    });

    if (seenInFile.has(sourceKey)) {
      warnings += 1;
      skippedRows.push({
        rowNumber: raw.rowNumber,
        studentName: fullName,
        phone: cleanedDigits,
        program: programName,
        status: rawStatus,
        severity: "warning",
        reason:
          "Peringatan: Baris duplikat di dalam file (nama, WhatsApp, dan program sama)",
      });
      continue;
    }

    seenInFile.add(sourceKey);

    if (existingKeys.has(sourceKey)) {
      alreadyExisting += 1;
      skippedRows.push({
        rowNumber: raw.rowNumber,
        studentName: fullName,
        phone: cleanedDigits,
        program: programName,
        status: rawStatus,
        severity: "skip",
        reason:
          "Sudah pernah terdaftar / diimpor sebelumnya (tidak akan digandakan)",
      });
      continue;
    }

    const guardianName = String(raw.guardianName ?? "").trim() || "-";
    const grade = String(raw.grade ?? "").trim() || null;
    const needsReview = mappedStatus === "active";

    if (mappedStatus === "active") activeNeedsReview += 1;
    else if (mappedStatus === "graduated") graduated += 1;
    else stopped += 1;

    rowsToImport.push({
      rowNumber: raw.rowNumber,
      fullName,
      guardianName,
      phone: cleanedDigits,
      grade,
      programName,
      mappedFromProgram,
      status: mappedStatus,
      rawStatus,
      sourceKey,
      startMonth: normalizedStartMonth,
      finishedOn,
      needsReview,
    });
  }

  return {
    totalRowsScanned: rawRows.length,
    rowsToImport,
    skippedRows,
    counts: {
      toImport: rowsToImport.length,
      activeNeedsReview,
      graduated,
      stopped,
      skippedEmpty,
      warnings,
      errors,
      alreadyExisting,
    },
  };
}
