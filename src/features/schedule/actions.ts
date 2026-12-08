"use server";

import { revalidatePath } from "next/cache";
import { AuthorizationError, requireActionPermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  validateClassGroupFormInput,
  validateGenerateSessionsInput,
  validateRescheduleSessionInput,
} from "./rules";

export interface ScheduleActionResult {
  ok: boolean;
  error: string | null;
  message?: string;
}

function toActionError(err: unknown): ScheduleActionResult {
  if (err instanceof AuthorizationError) {
    return { ok: false, error: err.message };
  }
  if (err instanceof Error) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: "Terjadi kesalahan pada server." };
}

function revalidateSchedulePaths() {
  revalidatePath("/dashboard/schedule");
  revalidatePath("/dashboard/admissions");
  revalidatePath("/dashboard/students");
  revalidatePath("/dashboard/payments");
  revalidatePath("/dashboard");
}

export async function saveClassGroupAction(
  _prevState: ScheduleActionResult,
  formData: FormData
): Promise<ScheduleActionResult> {
  try {
    await requireActionPermission("schedule:manage");

    const parsed = validateClassGroupFormInput({
      id: formData.get("id"),
      name: formData.get("name"),
      programId: formData.get("programId"),
      mentorId: formData.get("mentorId"),
      whatsappGroupUrl: formData.get("whatsappGroupUrl"),
      isActive: formData.get("isActive"),
    });

    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const d = parsed.data;
    const supabase = await createSupabaseServerClient();

    if (d.id) {
      const { error } = await supabase.rpc("update_class_group_with_audit", {
        p_id: d.id,
        p_name: d.name,
        p_program_id: d.programId,
        p_mentor_id: d.mentorId,
        p_whatsapp_group_url: d.whatsappGroupUrl,
        p_is_active: d.isActive,
      });

      if (error) {
        return {
          ok: false,
          error: error.message || "Gagal memperbarui kelompok kelas.",
        };
      }

      revalidateSchedulePaths();
      return {
        ok: true,
        error: null,
        message: `Kelompok kelas "${d.name}" berhasil diperbarui.`,
      };
    }

    const { error } = await supabase.rpc("create_class_group_with_audit", {
      p_name: d.name,
      p_program_id: d.programId,
      p_mentor_id: d.mentorId,
      p_whatsapp_group_url: d.whatsappGroupUrl,
    });

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal menambahkan kelompok kelas.",
      };
    }

    revalidateSchedulePaths();
    return {
      ok: true,
      error: null,
      message: `Kelompok kelas "${d.name}" berhasil ditambahkan.`,
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function generateClassSessionsAction(
  _prevState: ScheduleActionResult,
  formData: FormData
): Promise<ScheduleActionResult> {
  try {
    await requireActionPermission("schedule:manage");

    const parsed = validateGenerateSessionsInput({
      classGroupId: formData.get("classGroupId"),
      month: formData.get("month"),
      weekdays: formData.getAll("weekdays"),
      startTime: formData.get("startTime"),
      endTime: formData.get("endTime"),
      mentorId: formData.get("mentorId"),
      mode: formData.get("mode"),
      room: formData.get("room"),
      exclusions: formData.get("exclusions"),
    });

    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const d = parsed.data;
    const supabase = await createSupabaseServerClient();

    const { data, error } = await supabase.rpc(
      "generate_class_sessions_with_audit",
      {
        p_class_group_id: d.classGroupId,
        p_dates: d.dates,
        p_start_time: d.startTime,
        p_end_time: d.endTime,
        p_mentor_id: d.mentorId,
        p_room: d.room,
        p_mode: d.mode,
      }
    );

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal membuat jadwal berulang.",
      };
    }

    const res = (data ?? {}) as {
      created_count?: number;
      skipped_identical?: number;
    };
    const created = Number(res.created_count ?? 0);
    const skipped = Number(res.skipped_identical ?? 0);

    revalidateSchedulePaths();

    return {
      ok: true,
      error: null,
      message:
        created > 0
          ? `${created} sesi jadwal berhasil dibuat${
              skipped > 0 ? ` (${skipped} sesi identik dilewati).` : "."
            }`
          : "Seluruh sesi pada pola tersebut sudah ada (tidak ada duplikat dibuat).",
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function rescheduleClassSessionAction(
  _prevState: ScheduleActionResult,
  formData: FormData
): Promise<ScheduleActionResult> {
  try {
    await requireActionPermission("schedule:manage");

    const parsed = validateRescheduleSessionInput({
      sessionId: formData.get("sessionId"),
      sessionDate: formData.get("sessionDate"),
      startTime: formData.get("startTime"),
      endTime: formData.get("endTime"),
      mentorId: formData.get("mentorId"),
      mode: formData.get("mode"),
      room: formData.get("room"),
    });

    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const d = parsed.data;
    const supabase = await createSupabaseServerClient();

    const { error } = await supabase.rpc("reschedule_class_session_with_audit", {
      p_session_id: d.sessionId,
      p_session_date: d.sessionDate,
      p_start_time: d.startTime,
      p_end_time: d.endTime,
      p_mentor_id: d.mentorId,
      p_room: d.room,
      p_mode: d.mode,
    });

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal menjadwalkan ulang sesi.",
      };
    }

    revalidateSchedulePaths();
    return {
      ok: true,
      error: null,
      message: "Perubahan sesi jadwal berhasil disimpan.",
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function cancelClassSessionAction(
  _prevState: ScheduleActionResult,
  formData: FormData
): Promise<ScheduleActionResult> {
  try {
    await requireActionPermission("schedule:manage");

    const sessionId = String(formData.get("sessionId") ?? "").trim();
    const reason = String(formData.get("reason") ?? "").trim() || null;

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        sessionId
      )
    ) {
      return { ok: false, error: "ID sesi jadwal tidak valid." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("cancel_class_session_with_audit", {
      p_session_id: sessionId,
      p_reason: reason,
    });

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal membatalkan sesi jadwal.",
      };
    }

    revalidateSchedulePaths();
    return {
      ok: true,
      error: null,
      message: "Sesi jadwal ditandai Dibatalkan.",
    };
  } catch (err) {
    return toActionError(err);
  }
}
