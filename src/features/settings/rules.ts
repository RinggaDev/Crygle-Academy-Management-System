import { z } from "zod";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): boolean {
  return UUID_REGEX.test(String(value ?? "").trim());
}

export const createProgramSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama program minimal 2 karakter.")
    .max(100, "Nama program maksimal 100 karakter."),
});

export function normalizeProgramKey(name: string): string {
  return String(name ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export const updateAppSettingsSchema = z.object({
  courseName: z
    .string()
    .trim()
    .min(2, "Nama kursus minimal 2 karakter.")
    .max(150, "Nama kursus maksimal 150 karakter."),
  address: z
    .string()
    .trim()
    .max(500, "Alamat maksimal 500 karakter.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  bank: z
    .string()
    .trim()
    .max(500, "Informasi rekening maksimal 500 karakter.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  phone: z
    .string()
    .trim()
    .max(50, "Nomor kontak maksimal 50 karakter.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  email: z
    .string()
    .trim()
    .max(150, "Email maksimal 150 karakter.")
    .refine((v) => v === "" || z.string().email().safeParse(v).success, {
      message: "Format email tidak valid.",
    })
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  founderName: z
    .string()
    .trim()
    .max(150, "Nama penanggung jawab maksimal 150 karakter.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  founderRole: z
    .string()
    .trim()
    .max(150, "Jabatan penanggung jawab maksimal 150 karakter.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});
