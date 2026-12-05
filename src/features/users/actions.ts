"use server";

import { revalidatePath } from "next/cache";
import { AuthorizationError, requireActionPermission } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  canToggleUserEnabled,
  createUserSchema,
  updateUserSchema,
} from "./rules";

export interface ActionResult {
  ok: boolean;
  error: string | null;
  message?: string;
}

function toActionError(err: unknown): ActionResult {
  if (err instanceof AuthorizationError) {
    return { ok: false, error: err.message };
  }
  if (err instanceof Error) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: "Terjadi kesalahan pada server." };
}

export async function createUserAction(
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    const actor = await requireActionPermission("users:manage");

    const parsed = createUserSchema.safeParse({
      fullName: formData.get("fullName"),
      email: formData.get("email"),
      password: formData.get("password"),
      role: formData.get("role"),
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data pengguna tidak valid.",
      };
    }

    const admin = createSupabaseAdminClient();
    const { data: created, error: authError } = await admin.auth.admin.createUser({
      email: parsed.data.email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: { full_name: parsed.data.fullName },
    });

    if (authError || !created.user) {
      const msg = authError?.message?.toLowerCase().includes("already")
        ? "Email sudah terdaftar."
        : authError?.message ?? "Gagal membuat akun pengguna.";
      return { ok: false, error: msg };
    }

    const { error: rpcError } = await admin.rpc("create_profile_with_audit", {
      p_user_id: created.user.id,
      p_full_name: parsed.data.fullName,
      p_email: parsed.data.email,
      p_role: parsed.data.role,
      p_actor_id: actor.id,
    });

    if (rpcError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return {
        ok: false,
        error: `Gagal menyimpan profil pengguna: ${rpcError.message}`,
      };
    }

    revalidatePath("/dashboard/users");
    return {
      ok: true,
      error: null,
      message: `Pengguna ${parsed.data.fullName} berhasil dibuat.`,
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateUserProfileAction(
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    const actor = await requireActionPermission("users:manage");

    const parsed = updateUserSchema.safeParse({
      targetId: formData.get("targetId"),
      fullName: formData.get("fullName"),
      email: formData.get("email"),
      role: formData.get("role"),
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Data pengguna tidak valid.",
      };
    }

    const admin = createSupabaseAdminClient();
    const { data: existing, error: fetchError } = await admin
      .from("profiles")
      .select("id, email, is_enabled")
      .eq("id", parsed.data.targetId)
      .maybeSingle();

    if (fetchError || !existing) {
      return { ok: false, error: "Pengguna tidak ditemukan." };
    }

    if (existing.email !== parsed.data.email) {
      const { error: authUpdateError } = await admin.auth.admin.updateUserById(
        parsed.data.targetId,
        {
          email: parsed.data.email,
          email_confirm: true,
          user_metadata: { full_name: parsed.data.fullName },
        }
      );

      if (authUpdateError) {
        return {
          ok: false,
          error: `Gagal memperbarui email login: ${authUpdateError.message}`,
        };
      }
    }

    const { error: rpcError } = await admin.rpc("update_profile_with_audit", {
      p_target_id: parsed.data.targetId,
      p_full_name: parsed.data.fullName,
      p_email: parsed.data.email,
      p_role: parsed.data.role,
      p_is_enabled: existing.is_enabled,
      p_actor_id: actor.id,
    });

    if (rpcError) {
      return {
        ok: false,
        error: `Gagal menyimpan perubahan: ${rpcError.message}`,
      };
    }

    revalidatePath("/dashboard/users");
    return {
      ok: true,
      error: null,
      message: `Profil ${parsed.data.fullName} berhasil diperbarui.`,
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function toggleUserEnabledAction(
  targetId: string,
  nextEnabled: boolean
): Promise<ActionResult> {
  try {
    const actor = await requireActionPermission("users:manage");

    const check = canToggleUserEnabled(actor.id, targetId, nextEnabled);
    if (!check.allowed) {
      return { ok: false, error: check.reason };
    }

    const admin = createSupabaseAdminClient();
    const { data: existing, error: fetchError } = await admin
      .from("profiles")
      .select("id, full_name, email, role")
      .eq("id", targetId)
      .maybeSingle();

    if (fetchError || !existing) {
      return { ok: false, error: "Pengguna tidak ditemukan." };
    }

    const { error: rpcError } = await admin.rpc("update_profile_with_audit", {
      p_target_id: existing.id,
      p_full_name: existing.full_name,
      p_email: existing.email,
      p_role: existing.role,
      p_is_enabled: nextEnabled,
      p_actor_id: actor.id,
    });

    if (rpcError) {
      return {
        ok: false,
        error: `Gagal mengubah status pengguna: ${rpcError.message}`,
      };
    }

    revalidatePath("/dashboard/users");
    return {
      ok: true,
      error: null,
      message: nextEnabled
        ? `Akun ${existing.full_name} diaktifkan.`
        : `Akun ${existing.full_name} dinonaktifkan.`,
    };
  } catch (err) {
    return toActionError(err);
  }
}
