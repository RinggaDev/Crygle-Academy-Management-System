"use server";

import { revalidatePath } from "next/cache";
import { AuthorizationError, requireActionPermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  validateApprovalInput,
  validateClassGroupInput,
} from "./rules";

export interface AdmissionsActionResult {
  ok: boolean;
  error: string | null;
  message?: string;
  noop?: boolean;
  classGroupId?: string;
}

function toActionError(err: unknown): AdmissionsActionResult {
  if (err instanceof AuthorizationError) {
    return { ok: false, error: err.message };
  }
  if (err instanceof Error) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: "Terjadi kesalahan pada server." };
}

export async function approveRegistrationAction(
  _prevState: AdmissionsActionResult,
  formData: FormData
): Promise<AdmissionsActionResult> {
  try {
    await requireActionPermission("admissions:approve");

    const parsed = validateApprovalInput({
      registrationId: formData.get("registrationId"),
      classGroupId: formData.get("classGroupId"),
      monthlyFee: formData.get("monthlyFee"),
      startMonth: formData.get("startMonth"),
    });

    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc(
      "approve_registration_with_audit",
      {
        p_registration_id: parsed.data.registrationId,
        p_class_group_id: parsed.data.classGroupId,
        p_monthly_fee: parsed.data.monthlyFee,
        p_start_month: parsed.data.startMonthDate,
      }
    );

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal menyetujui pendaftaran.",
      };
    }

    const result = (data ?? {}) as { noop?: boolean };
    revalidatePath("/dashboard/admissions");
    revalidatePath("/dashboard");

    return {
      ok: true,
      error: null,
      noop: Boolean(result.noop),
      message: result.noop
        ? "Pendaftaran ini sudah berstatus Aktif. Tidak ada perubahan baru."
        : "Pendaftaran disetujui dan keikutsertaan siswa telah diaktifkan.",
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function rejectRegistrationAction(
  registrationId: string
): Promise<AdmissionsActionResult> {
  try {
    await requireActionPermission("admissions:approve");

    const trimmedId = String(registrationId ?? "").trim();
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        trimmedId
      )
    ) {
      return { ok: false, error: "ID pendaftaran tidak valid." };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc(
      "reject_registration_with_audit",
      {
        p_registration_id: trimmedId,
      }
    );

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal menolak pendaftaran.",
      };
    }

    const result = (data ?? {}) as { noop?: boolean };
    revalidatePath("/dashboard/admissions");
    revalidatePath("/dashboard");

    return {
      ok: true,
      error: null,
      noop: Boolean(result.noop),
      message: result.noop
        ? "Pendaftaran ini sudah berstatus Reject."
        : "Pendaftaran ditandai sebagai Reject dan tetap tersimpan di kotak masuk.",
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function createClassGroupAction(
  _prevState: AdmissionsActionResult,
  formData: FormData
): Promise<AdmissionsActionResult> {
  try {
    await requireActionPermission("schedule:manage");

    const parsed = validateClassGroupInput({
      name: formData.get("name"),
      programId: formData.get("programId"),
      mentorId: formData.get("mentorId"),
      whatsappGroupUrl: formData.get("whatsappGroupUrl"),
    });

    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc(
      "create_class_group_with_audit",
      {
        p_name: parsed.data.name,
        p_program_id: parsed.data.programId,
        p_mentor_id: parsed.data.mentorId,
        p_whatsapp_group_url: parsed.data.whatsappGroupUrl,
      }
    );

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal menambahkan kelompok kelas.",
      };
    }

    revalidatePath("/dashboard/admissions");

    return {
      ok: true,
      error: null,
      classGroupId: typeof data === "string" ? data : undefined,
      message: `Kelompok kelas "${parsed.data.name}" berhasil ditambahkan.`,
    };
  } catch (err) {
    return toActionError(err);
  }
}
