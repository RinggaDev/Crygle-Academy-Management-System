"use server";

import { revalidatePath } from "next/cache";
import { AuthorizationError, requireActionPermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isValidAttendanceStatus, type AttendanceStatus } from "./rules";

export interface TeachingActionResult {
  ok: boolean;
  error: string | null;
  message?: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveSessionJournalAction(
  _prevState: TeachingActionResult,
  formData: FormData
): Promise<TeachingActionResult> {
  try {
    await requireActionPermission("teaching:write_own");

    const sessionId = String(formData.get("sessionId") ?? "").trim();
    if (!UUID_REGEX.test(sessionId)) {
      return { ok: false, error: "ID sesi jadwal tidak valid." };
    }

    const submit = String(formData.get("submit") ?? "") === "true";
    const material = String(formData.get("material") ?? "");
    const submaterial = String(formData.get("submaterial") ?? "");
    const indicator = String(formData.get("indicator") ?? "");
    const obstacle = String(formData.get("obstacle") ?? "");
    const solution = String(formData.get("solution") ?? "");
    const note = String(formData.get("note") ?? "");
    const teachingHours = String(formData.get("teachingHours") ?? "");
    const reason = String(formData.get("reason") ?? "");
    const expectedUpdatedAt =
      String(formData.get("expectedUpdatedAt") ?? "").trim() || null;

    let attendance: Record<string, AttendanceStatus | null> = {};
    const rawAttendance = String(formData.get("attendanceJson") ?? "").trim();
    if (rawAttendance) {
      let parsedObj: unknown;
      try {
        parsedObj = JSON.parse(rawAttendance);
      } catch {
        return { ok: false, error: "Format data kehadiran tidak valid." };
      }
      if (!parsedObj || typeof parsedObj !== "object") {
        return { ok: false, error: "Format data kehadiran tidak valid." };
      }
      const cleanMap: Record<string, AttendanceStatus | null> = {};
      for (const [k, v] of Object.entries(
        parsedObj as Record<string, unknown>
      )) {
        if (!UUID_REGEX.test(k)) continue;
        if (v === null || v === "" || v === undefined) {
          cleanMap[k] = null;
        } else if (isValidAttendanceStatus(v)) {
          cleanMap[k] = v;
        } else {
          return { ok: false, error: "Status kehadiran tidak valid." };
        }
      }
      attendance = cleanMap;
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("save_session_journal_with_audit", {
      p_session_id: sessionId,
      p_material: material,
      p_submaterial: submaterial,
      p_indicator: indicator,
      p_obstacle: obstacle,
      p_solution: solution,
      p_note: note,
      p_teaching_hours: teachingHours,
      p_attendance: attendance,
      p_submit: submit,
      p_reason: reason || null,
      p_expected_updated_at: expectedUpdatedAt,
    });

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal menyimpan jurnal mengajar.",
      };
    }

    revalidatePath("/dashboard/my-classes");
    revalidatePath("/dashboard/journals");
    revalidatePath("/dashboard/teaching");
    revalidatePath("/dashboard");

    return {
      ok: true,
      error: null,
      message: submit
        ? "Jurnal & absensi berhasil dikirim."
        : "Draf jurnal berhasil disimpan.",
    };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { ok: false, error: err.message };
    }
    if (err instanceof Error) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: "Terjadi kesalahan pada server." };
  }
}
