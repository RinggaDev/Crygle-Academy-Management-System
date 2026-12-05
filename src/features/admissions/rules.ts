import { createHash, createHmac } from "node:crypto";
import { z } from "zod";
import {
  PROGRAMS,
  type ProgramName,
  type SessionMode,
} from "./constants";

export { PROGRAMS, type ProgramName, type SessionMode };

export const MAX_FEE_RUPIAH = 1_000_000_000;
export const RATE_LIMIT_MAX_PER_HOUR = 10;

const PHONE_DIGITS_REGEX = /^[0-9]{9,15}$/;
const MONTH_INPUT_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const WHATSAPP_GROUP_URL_REGEX = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]+$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizeText(value: string): string {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function cleanPhone(raw: string): string {
  return String(raw ?? "").replace(/\D/g, "");
}

export function isValidPhone(digits: string): boolean {
  return PHONE_DIGITS_REGEX.test(digits);
}

export function buildDedupeKey(input: {
  studentName: string;
  phone: string;
  program: string;
}): string {
  const payload = [
    normalizeText(input.studentName),
    cleanPhone(input.phone),
    normalizeText(input.program),
  ].join("|");

  return createHash("sha256").update(payload, "utf8").digest("hex");
}

export function isSameStudent(
  a: { fullName: string; phone: string },
  b: { fullName: string; phone: string }
): boolean {
  const nameA = normalizeText(a.fullName);
  const nameB = normalizeText(b.fullName);
  const phoneA = cleanPhone(a.phone);
  const phoneB = cleanPhone(b.phone);

  if (!nameA || !nameB || !isValidPhone(phoneA) || !isValidPhone(phoneB)) {
    return false;
  }

  return nameA === nameB && phoneA === phoneB;
}

export function hashIpAddress(rawIp: string, salt: string): string {
  const trimmedSalt = String(salt ?? "").trim();
  if (!trimmedSalt) {
    throw new Error("REGISTRATION_IP_SALT wajib diisi pada server.");
  }

  const normalizedIp = String(rawIp ?? "").trim().toLowerCase() || "unknown";
  return createHmac("sha256", trimmedSalt)
    .update(normalizedIp, "utf8")
    .digest("hex");
}

export function extractClientIp(headers: Pick<Headers, "get">): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "127.0.0.1";
}

export function decideRateLimit(
  attemptsInLastHour: number,
  maxPerHour = RATE_LIMIT_MAX_PER_HOUR
): { allowed: boolean; remaining: number } {
  const safeCount = Math.max(0, Math.trunc(attemptsInLastHour));
  if (safeCount >= maxPerHour) {
    return { allowed: false, remaining: 0 };
  }
  return {
    allowed: true,
    remaining: Math.max(0, maxPerHour - safeCount - 1),
  };
}

export function jakartaDateFromTimestamp(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Waktu pendaftaran tidak valid.");
  }
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

export function defaultStartMonthFromTimestamp(isoTimestamp: string): string {
  return jakartaDateFromTimestamp(isoTimestamp).slice(0, 7);
}

export function monthInputToFirstOfMonthDate(monthInput: string): string | null {
  const trimmed = String(monthInput ?? "").trim();
  if (!MONTH_INPUT_REGEX.test(trimmed)) {
    return null;
  }
  return `${trimmed}-01`;
}

export function isValidApprovalFee(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 1 &&
    value <= MAX_FEE_RUPIAH
  );
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export interface ValidatedPublicRegistration {
  studentName: string;
  guardianName: string;
  phone: string;
  program: ProgramName;
  grade: string | null;
  mode: SessionMode | null;
  email: string | null;
  reason: string | null;
  consentGiven: true;
  dedupeKey: string;
}

const publicRegistrationSchema = z.object({
  studentName: z
    .string({ error: "Nama lengkap siswa wajib diisi." })
    .trim()
    .min(1, "Nama lengkap siswa wajib diisi.")
    .max(200, "Nama lengkap siswa maksimal 200 karakter."),
  guardianName: z
    .string({ error: "Nama wali wajib diisi." })
    .trim()
    .min(1, "Nama wali wajib diisi.")
    .max(200, "Nama wali maksimal 200 karakter."),
  phone: z
    .string({ error: "Nomor WhatsApp wajib diisi." })
    .transform((val) => cleanPhone(val))
    .refine(
      (digits) => isValidPhone(digits),
      "Nomor WhatsApp harus berisi 9 sampai 15 angka."
    ),
  program: z.enum(PROGRAMS, {
    error: "Pilih salah satu program yang tersedia.",
  }),
  grade: z
    .string()
    .trim()
    .max(100, "Kelas / sekolah maksimal 100 karakter.")
    .optional()
    .or(z.literal("")),
  mode: z
    .enum(["online", "offline"], {
      error: "Preferensi belajar harus Online atau Offline.",
    })
    .optional()
    .or(z.literal("")),
  email: z
    .string()
    .trim()
    .max(200, "Email maksimal 200 karakter.")
    .refine(
      (val) => val === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
      "Format email tidak valid."
    )
    .optional()
    .or(z.literal("")),
  reason: z
    .string()
    .trim()
    .max(1000, "Alasan bergabung maksimal 1.000 karakter.")
    .optional()
    .or(z.literal("")),
  consentGiven: z
    .boolean({ error: "Persetujuan wajib dicentang sebelum mengirim formulir." })
    .refine(
      (val) => val === true,
      "Persetujuan wajib dicentang sebelum mengirim formulir."
    ),
});

export function validatePublicRegistration(raw: unknown):
  | {
      ok: true;
      data: ValidatedPublicRegistration;
    }
  | {
      ok: false;
      error: string;
      fieldErrors: Partial<Record<string, string>>;
    } {
  const obj =
    typeof raw === "object" && raw !== null
      ? (raw as Record<string, unknown>)
      : {};

  const parsed = publicRegistrationSchema.safeParse({
    studentName: typeof obj.studentName === "string" ? obj.studentName : "",
    guardianName: typeof obj.guardianName === "string" ? obj.guardianName : "",
    phone: typeof obj.phone === "string" ? obj.phone : "",
    program: typeof obj.program === "string" ? obj.program : "",
    grade: typeof obj.grade === "string" ? obj.grade : "",
    mode:
      typeof obj.mode === "string" ? obj.mode.trim().toLowerCase() : "",
    email: typeof obj.email === "string" ? obj.email : "",
    reason: typeof obj.reason === "string" ? obj.reason : "",
    consentGiven:
      obj.consentGiven === true ||
      obj.consentGiven === "true" ||
      obj.consentGiven === "on",
  });

  if (!parsed.success) {
    const fieldErrors: Partial<Record<string, string>> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Mohon periksa kembali isian formulir pendaftaran.",
      fieldErrors,
    };
  }

  const data = parsed.data;
  const dedupeKey = buildDedupeKey({
    studentName: data.studentName,
    phone: data.phone,
    program: data.program,
  });

  return {
    ok: true,
    data: {
      studentName: data.studentName,
      guardianName: data.guardianName,
      phone: data.phone,
      program: data.program,
      grade: data.grade ? data.grade : null,
      mode: data.mode === "online" || data.mode === "offline" ? data.mode : null,
      email: data.email ? data.email.toLowerCase() : null,
      reason: data.reason ? data.reason : null,
      consentGiven: true,
      dedupeKey,
    },
  };
}

export interface ValidatedApprovalInput {
  registrationId: string;
  classGroupId: string;
  monthlyFee: number;
  startMonth: string;
  startMonthDate: string;
}

export function validateApprovalInput(raw: {
  registrationId: unknown;
  classGroupId: unknown;
  monthlyFee: unknown;
  startMonth: unknown;
}):
  | { ok: true; data: ValidatedApprovalInput }
  | { ok: false; error: string } {
  const registrationId = String(raw.registrationId ?? "").trim();
  if (!UUID_REGEX.test(registrationId)) {
    return { ok: false, error: "ID pendaftaran tidak valid." };
  }

  const classGroupId = String(raw.classGroupId ?? "").trim();
  if (!classGroupId || !UUID_REGEX.test(classGroupId)) {
    return { ok: false, error: "Pilih kelompok kelas terlebih dahulu." };
  }

  const feeRaw =
    typeof raw.monthlyFee === "string"
      ? raw.monthlyFee.trim()
      : raw.monthlyFee;

  if (feeRaw === "" || feeRaw === null || feeRaw === undefined) {
    return {
      ok: false,
      error: "Biaya bulanan wajib diisi berupa rupiah bulat lebih dari 0.",
    };
  }

  const parsedFee =
    typeof feeRaw === "number"
      ? feeRaw
      : /^-?\d+$/.test(String(feeRaw))
        ? Number(feeRaw)
        : Number.NaN;

  if (!isValidApprovalFee(parsedFee)) {
    return {
      ok: false,
      error:
        "Biaya bulanan harus berupa rupiah bulat lebih dari 0 (maksimal Rp 1.000.000.000).",
    };
  }

  const startMonth = String(raw.startMonth ?? "").trim();
  const startMonthDate = monthInputToFirstOfMonthDate(startMonth);
  if (!startMonthDate) {
    return {
      ok: false,
      error: "Bulan mulai wajib diisi dengan format YYYY-MM.",
    };
  }

  return {
    ok: true,
    data: {
      registrationId,
      classGroupId,
      monthlyFee: parsedFee,
      startMonth,
      startMonthDate,
    },
  };
}

export interface ValidatedClassGroupInput {
  name: string;
  programId: string;
  mentorId: string;
  whatsappGroupUrl: string | null;
}

export function validateClassGroupInput(raw: {
  name: unknown;
  programId: unknown;
  mentorId: unknown;
  whatsappGroupUrl?: unknown;
}):
  | { ok: true; data: ValidatedClassGroupInput }
  | { ok: false; error: string } {
  const name = String(raw.name ?? "").trim();
  if (!name) {
    return { ok: false, error: "Nama kelompok kelas wajib diisi." };
  }
  if (name.length > 150) {
    return {
      ok: false,
      error: "Nama kelompok kelas maksimal 150 karakter.",
    };
  }

  const programId = String(raw.programId ?? "").trim();
  if (!UUID_REGEX.test(programId)) {
    return { ok: false, error: "Pilih program untuk kelompok kelas." };
  }

  const mentorId = String(raw.mentorId ?? "").trim();
  if (!UUID_REGEX.test(mentorId)) {
    return { ok: false, error: "Pilih mentor pengajar untuk kelompok kelas." };
  }

  const rawUrl = String(raw.whatsappGroupUrl ?? "").trim();
  if (rawUrl && !WHATSAPP_GROUP_URL_REGEX.test(rawUrl)) {
    return {
      ok: false,
      error:
        "Tautan grup WhatsApp harus diawali https://chat.whatsapp.com/ diikuti kode undangan.",
    };
  }

  return {
    ok: true,
    data: {
      name,
      programId,
      mentorId,
      whatsappGroupUrl: rawUrl || null,
    },
  };
}
