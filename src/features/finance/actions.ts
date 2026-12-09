"use server";

import { revalidatePath } from "next/cache";
import { AuthorizationError, requireActionPermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { validateExpenseInput } from "./rules";

export interface FinanceActionResult {
  ok: boolean;
  error: string | null;
  message?: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MONTH_INPUT_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

function toActionError(err: unknown): FinanceActionResult {
  if (err instanceof AuthorizationError) {
    return { ok: false, error: err.message };
  }
  if (err instanceof Error) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: "Terjadi kesalahan pada server." };
}

function revalidateFinancePaths() {
  revalidatePath("/dashboard/finance");
  revalidatePath("/dashboard/exports");
  revalidatePath("/dashboard/payments");
  revalidatePath("/dashboard");
}

export async function createExpenseCategoryAction(
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  try {
    await requireActionPermission("finance:manage");
    const name = String(formData.get("name") ?? "").trim();
    if (!name || name.length > 80) {
      return {
        ok: false,
        error: "Nama kategori wajib diisi (maksimal 80 karakter).",
      };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("create_expense_category_with_audit", {
      p_name: name,
    });
    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal menambahkan kategori.",
      };
    }

    revalidateFinancePaths();
    return {
      ok: true,
      error: null,
      message: `Kategori "${name}" berhasil ditambahkan.`,
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function saveExpenseAction(
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  try {
    await requireActionPermission("finance:manage");
    const id = String(formData.get("id") ?? "").trim();
    const isEdit = Boolean(id);
    if (isEdit && !UUID_REGEX.test(id)) {
      return { ok: false, error: "ID pengeluaran tidak valid." };
    }

    const parsed = validateExpenseInput({
      name: formData.get("name"),
      categoryId: formData.get("categoryId"),
      amount: formData.get("amount"),
      spentOn: formData.get("spentOn"),
      reason: formData.get("reason"),
      requireReason: isEdit,
    });
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const d = parsed.data;
    if (!UUID_REGEX.test(d.categoryId)) {
      return { ok: false, error: "Kategori pengeluaran tidak valid." };
    }

    const supabase = await createSupabaseServerClient();
    if (isEdit) {
      const { error } = await supabase.rpc("update_expense_with_audit", {
        p_id: id,
        p_name: d.name,
        p_category_id: d.categoryId,
        p_amount: d.amount,
        p_spent_on: d.spentOn,
        p_reason: d.reason,
      });
      if (error) {
        return {
          ok: false,
          error: error.message || "Gagal memperbarui pengeluaran.",
        };
      }
      revalidateFinancePaths();
      return {
        ok: true,
        error: null,
        message: `Pengeluaran "${d.name}" berhasil diperbarui.`,
      };
    }

    const { error } = await supabase.rpc("create_expense_with_audit", {
      p_name: d.name,
      p_category_id: d.categoryId,
      p_amount: d.amount,
      p_spent_on: d.spentOn,
    });
    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal mencatat pengeluaran.",
      };
    }

    revalidateFinancePaths();
    return {
      ok: true,
      error: null,
      message: `Pengeluaran "${d.name}" berhasil dicatat.`,
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function cancelExpenseAction(
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  try {
    await requireActionPermission("finance:manage");
    const id = String(formData.get("id") ?? "").trim();
    const reason = String(formData.get("reason") ?? "").trim();
    if (!UUID_REGEX.test(id)) {
      return { ok: false, error: "ID pengeluaran tidak valid." };
    }
    if (!reason || reason.length > 500) {
      return {
        ok: false,
        error: "Alasan pembatalan wajib diisi (maksimal 500 karakter).",
      };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("cancel_expense_with_audit", {
      p_id: id,
      p_reason: reason,
    });
    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal membatalkan pengeluaran.",
      };
    }

    revalidateFinancePaths();
    return {
      ok: true,
      error: null,
      message: "Catatan pengeluaran dibatalkan.",
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function restoreExpenseAction(
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  try {
    await requireActionPermission("finance:manage");
    const id = String(formData.get("id") ?? "").trim();
    const reason = String(formData.get("reason") ?? "").trim();
    if (!UUID_REGEX.test(id)) {
      return { ok: false, error: "ID pengeluaran tidak valid." };
    }
    if (!reason || reason.length > 500) {
      return {
        ok: false,
        error: "Alasan pemulihan wajib diisi (maksimal 500 karakter).",
      };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("restore_expense_with_audit", {
      p_id: id,
      p_reason: reason,
    });
    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal memulihkan pengeluaran.",
      };
    }

    revalidateFinancePaths();
    return {
      ok: true,
      error: null,
      message: "Catatan pengeluaran berhasil dipulihkan.",
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function reopenMonthAction(
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  try {
    await requireActionPermission("months:reopen");
    const month = String(formData.get("month") ?? "").trim();
    const reason = String(formData.get("reason") ?? "").trim();
    if (!MONTH_INPUT_REGEX.test(month)) {
      return { ok: false, error: "Format bulan tidak valid." };
    }
    if (!reason || reason.length > 500) {
      return {
        ok: false,
        error: "Alasan pembukaan kembali bulan wajib diisi.",
      };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("reopen_month_with_audit", {
      p_month: `${month}-01`,
      p_reason: reason,
    });
    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal membuka kembali bulan.",
      };
    }

    revalidateFinancePaths();
    return {
      ok: true,
      error: null,
      message: `Bulan ${month} dibuka kembali untuk koreksi.`,
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function closeReopenedMonthAction(
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  try {
    await requireActionPermission("months:reopen");
    const month = String(formData.get("month") ?? "").trim();
    if (!MONTH_INPUT_REGEX.test(month)) {
      return { ok: false, error: "Format bulan tidak valid." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("close_reopened_month_with_audit", {
      p_month: `${month}-01`,
    });
    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal menutup kembali bulan.",
      };
    }

    revalidateFinancePaths();
    return {
      ok: true,
      error: null,
      message: `Bulan ${month} dikunci kembali.`,
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function freezeMonthSummaryAction(
  _prevState: FinanceActionResult,
  formData: FormData
): Promise<FinanceActionResult> {
  try {
    await requireActionPermission("exports:run");
    const month = String(formData.get("month") ?? "").trim();
    if (!MONTH_INPUT_REGEX.test(month)) {
      return { ok: false, error: "Format bulan tidak valid." };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("freeze_month_summary_with_audit", {
      p_month: `${month}-01`,
    });
    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal membekukan ringkasan bulan.",
      };
    }

    revalidateFinancePaths();
    return {
      ok: true,
      error: null,
      message: `Ringkasan bulan ${month} berhasil dibekukan.`,
    };
  } catch (err) {
    return toActionError(err);
  }
}
