import { z } from "zod";

export const createUserSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter.")
    .max(120, "Nama lengkap maksimal 120 karakter."),
  email: z
    .string()
    .trim()
    .email("Format email tidak valid.")
    .transform((v) => v.toLowerCase()),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter.")
    .max(72, "Kata sandi maksimal 72 karakter."),
  role: z.enum(["founder", "admin", "mentor"], {
    error: "Peran harus dipilih (founder, admin, atau mentor).",
  }),
});

export const updateUserSchema = z.object({
  targetId: z.string().uuid("ID pengguna tidak valid."),
  fullName: z
    .string()
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter.")
    .max(120, "Nama lengkap maksimal 120 karakter."),
  email: z
    .string()
    .trim()
    .email("Format email tidak valid.")
    .transform((v) => v.toLowerCase()),
  role: z.enum(["founder", "admin", "mentor"], {
    error: "Peran tidak valid.",
  }),
});

export function canToggleUserEnabled(
  actorId: string,
  targetId: string,
  nextEnabled: boolean
): { allowed: true } | { allowed: false; reason: string } {
  if (actorId === targetId && !nextEnabled) {
    return {
      allowed: false,
      reason: "Anda tidak dapat menonaktifkan akun Anda sendiri.",
    };
  }
  return { allowed: true };
}
