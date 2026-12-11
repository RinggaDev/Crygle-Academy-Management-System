"use server";

import { revalidatePath } from "next/cache";
import { AuthorizationError, requireActionPermission } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  createProgramSchema,
  isValidUuid,
  normalizeProgramKey,
  updateAppSettingsSchema,
} from "./rules";

export interface SettingsActionResult {
  ok: boolean;
  error: string | null;
  message?: string;
}

function toActionError(err: unknown): SettingsActionResult {
  if (err instanceof AuthorizationError) {
    return { ok: false, error: err.message };
  }
  if (err instanceof Error) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: "Terjadi kesalahan pada server." };
}

export async function createProgramAction(
  _prevState: SettingsActionResult,
  formData: FormData
): Promise<SettingsActionResult> {
  try {
    const actor = await requireActionPermission("users:manage");

    const parsed = createProgramSchema.safeParse({
      name: formData.get("name"),
    });
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Nama program tidak valid.",
      };
    }

    const supabase = await createSupabaseServerClient();
    const { data: existingRows, error: listError } = await supabase
      .from("programs")
      .select("id, name");

    if (listError) {
      return { ok: false, error: listError.message };
    }

    const targetKey = normalizeProgramKey(parsed.data.name);
    const duplicate = (existingRows ?? []).some(
      (row) => normalizeProgramKey(String(row.name ?? "")) === targetKey
    );
    if (duplicate) {
      return { ok: false, error: "Program dengan nama tersebut sudah ada." };
    }

    const { data: created, error: insertError } = await supabase
      .from("programs")
      .insert({ name: parsed.data.name, is_active: true })
      .select("id, name, is_active")
      .single();

    if (insertError || !created) {
      return {
        ok: false,
        error: insertError?.message ?? "Gagal menambahkan program.",
      };
    }

    const admin = createSupabaseAdminClient();
    const { error: auditError } = await admin.rpc("write_audit", {
      p_action: "program.create",
      p_entity_type: "program",
      p_entity_id: created.id,
      p_reason: null,
      p_details: { name: created.name, is_active: created.is_active },
      p_actor_id: actor.id,
    });
    if (auditError) {
      return {
        ok: false,
        error: `Program tersimpan, tetapi gagal mencatat audit: ${auditError.message}`,
      };
    }

    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/admissions");
    revalidatePath("/dashboard/students");
    revalidatePath("/dashboard/schedule");

    return {
      ok: true,
      error: null,
      message: `Program "${created.name}" berhasil ditambahkan.`,
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function toggleProgramActiveAction(
  programId: string,
  nextActive: boolean
): Promise<SettingsActionResult> {
  try {
    const actor = await requireActionPermission("users:manage");

    if (!isValidUuid(programId)) {
      return { ok: false, error: "ID program tidak valid." };
    }

    const supabase = await createSupabaseServerClient();
    const { data: updated, error: updateError } = await supabase
      .from("programs")
      .update({ is_active: Boolean(nextActive) })
      .eq("id", programId)
      .select("id, name, is_active")
      .single();

    if (updateError || !updated) {
      return {
        ok: false,
        error: updateError?.message ?? "Gagal mengubah status program.",
      };
    }

    const admin = createSupabaseAdminClient();
    const { error: auditError } = await admin.rpc("write_audit", {
      p_action: "program.toggle_active",
      p_entity_type: "program",
      p_entity_id: updated.id,
      p_reason: null,
      p_details: { name: updated.name, is_active: updated.is_active },
      p_actor_id: actor.id,
    });
    if (auditError) {
      return {
        ok: false,
        error: `Status program diubah, tetapi gagal mencatat audit: ${auditError.message}`,
      };
    }

    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/admissions");
    revalidatePath("/dashboard/students");
    revalidatePath("/dashboard/schedule");

    return {
      ok: true,
      error: null,
      message: `Program "${updated.name}" sekarang ${updated.is_active ? "Aktif" : "Nonaktif"}.`,
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateAppSettingsAction(
  _prevState: SettingsActionResult,
  formData: FormData
): Promise<SettingsActionResult> {
  try {
    const actor = await requireActionPermission("users:manage");

    const parsed = updateAppSettingsSchema.safeParse({
      courseName: formData.get("courseName"),
      address: formData.get("address") ?? "",
      bank: formData.get("bank") ?? "",
      phone: formData.get("phone") ?? "",
      email: formData.get("email") ?? "",
      founderName: formData.get("founderName") ?? "",
      founderRole: formData.get("founderRole") ?? "",
    });

    if (!parsed.success) {
      return {
        ok: false,
        error:
          parsed.error.issues[0]?.message ?? "Data pengaturan tidak valid.",
      };
    }

    const supabase = await createSupabaseServerClient();
    const payload = {
      course_name: parsed.data.courseName,
      address: parsed.data.address,
      bank: parsed.data.bank,
      phone: parsed.data.phone,
      email: parsed.data.email,
      founder_name: parsed.data.founderName,
      founder_role: parsed.data.founderRole,
    };

    const { error: updateError } = await supabase
      .from("app_settings")
      .update(payload)
      .eq("id", 1);

    if (updateError) {
      return { ok: false, error: updateError.message };
    }

    const admin = createSupabaseAdminClient();
    const { error: auditError } = await admin.rpc("write_audit", {
      p_action: "settings.update",
      p_entity_type: "app_settings",
      p_entity_id: null,
      p_reason: null,
      p_details: payload,
      p_actor_id: actor.id,
    });
    if (auditError) {
      return {
        ok: false,
        error: `Pengaturan tersimpan, tetapi gagal mencatat audit: ${auditError.message}`,
      };
    }

    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/payments");
    revalidatePath("/dashboard/exports");

    return {
      ok: true,
      error: null,
      message: "Identitas kursus berhasil diperbarui.",
    };
  } catch (err) {
    return toActionError(err);
  }
}
