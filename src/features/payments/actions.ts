"use server";

import { revalidatePath } from "next/cache";
import { AuthorizationError, requireActionPermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  monthInputToDate,
  validateChangeBillAmountInput,
  validateOpeningBalanceInput,
  validateOpeningBillInput,
  validatePaymentWindowInput,
  validateRecordPaymentInput,
  validateVoidPaymentInput,
} from "./rules";

export interface PaymentsActionResult {
  ok: boolean;
  error: string | null;
  message?: string;
  noop?: boolean;
}

function toActionError(err: unknown): PaymentsActionResult {
  if (err instanceof AuthorizationError) {
    return { ok: false, error: err.message };
  }
  if (err instanceof Error) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: "Terjadi kesalahan pada server." };
}

function revalidatePaymentPaths() {
  revalidatePath("/dashboard/payments");
  revalidatePath("/dashboard/students");
  revalidatePath("/dashboard");
}

export async function generateMonthlyBillsAction(
  _prevState: PaymentsActionResult,
  formData: FormData
): Promise<PaymentsActionResult> {
  try {
    await requireActionPermission("payments:record");

    const monthDate = monthInputToDate(String(formData.get("month") ?? ""));
    if (!monthDate) {
      return {
        ok: false,
        error: "Periode tagihan wajib berformat YYYY-MM.",
      };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc(
      "generate_monthly_bills_with_audit",
      {
        p_month: monthDate,
        p_enrollment_id: null,
      }
    );

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal membuat tagihan bulanan.",
      };
    }

    const result = (data ?? {}) as { created_count?: number };
    const created = Number(result.created_count ?? 0);
    revalidatePaymentPaths();

    return {
      ok: true,
      error: null,
      message:
        created > 0
          ? `${created} tagihan baru berhasil dibuat untuk ${monthDate.slice(0, 7)}.`
          : `Seluruh siswa aktif yang memenuhi syarat sudah memiliki tagihan pada ${monthDate.slice(0, 7)}.`,
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function recordPaymentAction(
  _prevState: PaymentsActionResult,
  formData: FormData
): Promise<PaymentsActionResult> {
  try {
    await requireActionPermission("payments:record");

    const parsed = validateRecordPaymentInput({
      billId: formData.get("billId"),
      amount: formData.get("amount"),
      paidOn: formData.get("paidOn"),
      method: formData.get("method"),
      note: formData.get("note"),
      requestId: formData.get("requestId"),
    });

    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("record_payment", {
      p_bill_id: parsed.data.billId,
      p_amount: parsed.data.amount,
      p_paid_on: parsed.data.paidOn,
      p_method: parsed.data.method,
      p_note: parsed.data.note,
      p_request_id: parsed.data.requestId,
    });

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal mencatat pembayaran.",
      };
    }

    const result = (data ?? {}) as { noop?: boolean };
    revalidatePaymentPaths();

    return {
      ok: true,
      error: null,
      noop: Boolean(result.noop),
      message: result.noop
        ? "Pembayaran dengan permintaan yang sama sudah tercatat sebelumnya."
        : "Pembayaran berhasil dicatat.",
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function voidPaymentAction(
  _prevState: PaymentsActionResult,
  formData: FormData
): Promise<PaymentsActionResult> {
  try {
    await requireActionPermission("payments:void");

    const parsed = validateVoidPaymentInput({
      paymentId: formData.get("paymentId"),
      reason: formData.get("reason"),
    });

    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("void_payment", {
      p_payment_id: parsed.data.paymentId,
      p_reason: parsed.data.reason,
    });

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal membatalkan pencatatan pembayaran.",
      };
    }

    revalidatePaymentPaths();
    return {
      ok: true,
      error: null,
      message:
        "Pembayaran ditandai dibatalkan (void) dan sisa tagihan dihitung ulang.",
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function changeBillAmountAction(
  _prevState: PaymentsActionResult,
  formData: FormData
): Promise<PaymentsActionResult> {
  try {
    await requireActionPermission("bills:edit_amount");

    const parsed = validateChangeBillAmountInput({
      billId: formData.get("billId"),
      newAmount: formData.get("newAmount"),
      reason: formData.get("reason"),
      updateMonthlyFee: formData.get("updateMonthlyFee"),
    });

    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("change_bill_amount", {
      p_bill_id: parsed.data.billId,
      p_new_amount: parsed.data.newAmount,
      p_reason: parsed.data.reason,
      p_update_monthly_fee: parsed.data.updateMonthlyFee,
    });

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal mengubah nominal tagihan.",
      };
    }

    revalidatePaymentPaths();
    return {
      ok: true,
      error: null,
      message: parsed.data.updateMonthlyFee
        ? "Nominal tagihan dan tarif bulanan siswa berhasil diperbarui."
        : "Nominal tagihan berhasil diperbarui.",
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function upsertPaymentWindowAction(
  _prevState: PaymentsActionResult,
  formData: FormData
): Promise<PaymentsActionResult> {
  try {
    await requireActionPermission("payments:record");

    const parsed = validatePaymentWindowInput({
      classGroupId: formData.get("classGroupId"),
      month: formData.get("month"),
      windowStart: formData.get("windowStart"),
      windowEnd: formData.get("windowEnd"),
    });

    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("upsert_payment_window_with_audit", {
      p_class_group_id: parsed.data.classGroupId,
      p_month: parsed.data.monthDate,
      p_window_start: parsed.data.windowStart,
      p_window_end: parsed.data.windowEnd,
    });

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal menyimpan jadwal pembayaran kelompok.",
      };
    }

    revalidatePaymentPaths();
    return {
      ok: true,
      error: null,
      message: "Jadwal pembayaran kelompok berhasil disimpan.",
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function upsertOpeningBalanceAction(
  _prevState: PaymentsActionResult,
  formData: FormData
): Promise<PaymentsActionResult> {
  try {
    await requireActionPermission("finance:manage");

    const parsed = validateOpeningBalanceInput({
      effectiveMonth: formData.get("effectiveMonth"),
      openingCash: formData.get("openingCash"),
    });

    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("upsert_opening_balance_with_audit", {
      p_effective_month: parsed.data.effectiveMonthDate,
      p_opening_cash: parsed.data.openingCash,
    });

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal menyimpan saldo kas awal cutover.",
      };
    }

    revalidatePaymentPaths();
    return {
      ok: true,
      error: null,
      message: "Saldo kas awal cutover berhasil disimpan.",
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function upsertOpeningBillAction(
  _prevState: PaymentsActionResult,
  formData: FormData
): Promise<PaymentsActionResult> {
  try {
    await requireActionPermission("payments:record");

    const parsed = validateOpeningBillInput({
      enrollmentId: formData.get("enrollmentId"),
      cutoverMonth: formData.get("cutoverMonth"),
      amount: formData.get("amount"),
      dueDate: formData.get("dueDate"),
      reason: formData.get("reason"),
    });

    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("upsert_opening_bill_with_audit", {
      p_enrollment_id: parsed.data.enrollmentId,
      p_cutover_month: parsed.data.cutoverMonthDate,
      p_amount: parsed.data.amount,
      p_due_date: parsed.data.dueDate,
      p_reason: parsed.data.reason,
    });

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal menyimpan tagihan saldo awal.",
      };
    }

    revalidatePaymentPaths();
    return {
      ok: true,
      error: null,
      message: "Tagihan saldo awal cutover berhasil disimpan.",
    };
  } catch (err) {
    return toActionError(err);
  }
}
