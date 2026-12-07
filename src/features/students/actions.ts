"use server";

import { revalidatePath } from "next/cache";
import { AuthorizationError, requireActionPermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  buildDedupeKey,
  cleanPhone,
  isValidPhone,
  jakartaDateFromTimestamp,
} from "@/features/admissions/rules";
import {
  mapImportRows,
  mapProgramFromExcel,
  parseExcelWorkbookBuffer,
  validateImportFileMetadata,
  type ImportPreviewResult,
  type MappedImportRow,
} from "./import/parser";
import {
  isValidIsoDate,
  monthInputToFirstOfMonthDate,
  validateNeedsReviewFixInput,
  validateStudentEnrollmentInput,
  type EnrollmentSource,
  type EnrollmentStatus,
} from "./rules";

export interface StudentsActionResult {
  ok: boolean;
  error: string | null;
  message?: string;
}

export interface ImportPreviewActionResult {
  ok: boolean;
  error: string | null;
  fileName?: string;
  preview?: ImportPreviewResult;
}

export interface ImportConfirmActionResult {
  ok: boolean;
  error: string | null;
  message?: string;
  counts?: {
    importedCount: number;
    alreadyImportedCount: number;
    createdStudentsCount: number;
    reusedStudentsCount: number;
  };
}

function toActionError(err: unknown): { ok: false; error: string } {
  if (err instanceof AuthorizationError) {
    return { ok: false, error: err.message };
  }
  if (err instanceof Error) {
    return { ok: false, error: err.message };
  }
  return { ok: false, error: "Terjadi kesalahan pada server." };
}

interface ExistingEnrollmentRow {
  id: string;
  source: EnrollmentSource;
  status: EnrollmentStatus;
  monthly_fee: number | string;
  class_group_id: string | null;
  finished_on: string | null;
}

export async function saveStudentEnrollmentAction(
  _prevState: StudentsActionResult,
  formData: FormData
): Promise<StudentsActionResult> {
  try {
    await requireActionPermission("students:write");

    const supabase = await createSupabaseServerClient();
    const today = jakartaDateFromTimestamp(new Date().toISOString());

    const rawEnrollmentId = String(formData.get("enrollmentId") ?? "").trim();
    let existingContext: {
      enrollmentId: string;
      source: EnrollmentSource;
      status: EnrollmentStatus;
      monthlyFee: number;
      classGroupId: string | null;
      finishedOn: string | null;
    } | null = null;

    if (rawEnrollmentId) {
      const { data: existingRow, error: fetchError } = await supabase
        .from("enrollments")
        .select("id, source, status, monthly_fee, class_group_id, finished_on")
        .eq("id", rawEnrollmentId)
        .maybeSingle<ExistingEnrollmentRow>();

      if (fetchError) {
        return {
          ok: false,
          error: fetchError.message || "Gagal memeriksa data keikutsertaan.",
        };
      }

      if (!existingRow) {
        return {
          ok: false,
          error: "Data keikutsertaan siswa tidak ditemukan.",
        };
      }

      existingContext = {
        enrollmentId: existingRow.id,
        source: existingRow.source,
        status: existingRow.status,
        monthlyFee: Number(existingRow.monthly_fee ?? 0),
        classGroupId: existingRow.class_group_id,
        finishedOn: existingRow.finished_on,
      };
    }

    const parsed = validateStudentEnrollmentInput(
      {
        enrollmentId: rawEnrollmentId || undefined,
        fullName: formData.get("fullName"),
        guardianName: formData.get("guardianName"),
        phone: formData.get("phone"),
        grade: formData.get("grade"),
        programId: formData.get("programId"),
        classGroupId: formData.get("classGroupId"),
        monthlyFee: formData.get("monthlyFee"),
        startMonth: formData.get("startMonth"),
        status: formData.get("status"),
        registeredOn: formData.get("registeredOn"),
        courseStartedOn: formData.get("courseStartedOn"),
        finishedOn: formData.get("finishedOn"),
      },
      {
        today,
        existing: existingContext,
      }
    );

    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const d = parsed.data;

    if (d.enrollmentId) {
      const { error } = await supabase.rpc(
        "update_student_enrollment_with_audit",
        {
          p_enrollment_id: d.enrollmentId,
          p_full_name: d.fullName,
          p_guardian_name: d.guardianName,
          p_phone: d.phone,
          p_grade: d.grade,
          p_program_id: d.programId,
          p_class_group_id: d.classGroupId,
          p_monthly_fee: d.monthlyFee,
          p_start_month: d.startMonthDate,
          p_status: d.status,
          p_registered_on: d.registeredOn,
          p_course_started_on: d.courseStartedOn,
          p_finished_on: d.finishedOn,
        }
      );

      if (error) {
        return {
          ok: false,
          error: error.message || "Gagal menyimpan perubahan data siswa.",
        };
      }

      revalidatePath("/dashboard/students");
      revalidatePath("/dashboard/admissions");
      revalidatePath("/dashboard");

      return {
        ok: true,
        error: null,
        message: "Perubahan data siswa berhasil disimpan.",
      };
    }

    const { error } = await supabase.rpc(
      "create_student_enrollment_with_audit",
      {
        p_full_name: d.fullName,
        p_guardian_name: d.guardianName,
        p_phone: d.phone,
        p_grade: d.grade,
        p_program_id: d.programId,
        p_class_group_id: d.classGroupId,
        p_monthly_fee: d.monthlyFee,
        p_start_month: d.startMonthDate,
        p_status: d.status,
        p_registered_on: d.registeredOn,
        p_course_started_on: d.courseStartedOn,
        p_finished_on: d.finishedOn,
      }
    );

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal menambahkan siswa baru.",
      };
    }

    revalidatePath("/dashboard/students");
    revalidatePath("/dashboard");

    return {
      ok: true,
      error: null,
      message: "Siswa baru berhasil ditambahkan.",
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function resolveNeedsReviewAction(
  _prevState: StudentsActionResult,
  formData: FormData
): Promise<StudentsActionResult> {
  try {
    await requireActionPermission("students:write");

    const parsed = validateNeedsReviewFixInput({
      enrollmentId: formData.get("enrollmentId"),
      classGroupId: formData.get("classGroupId"),
      monthlyFee: formData.get("monthlyFee"),
    });

    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const supabase = await createSupabaseServerClient();

    const { data: current, error: fetchError } = await supabase
      .from("student_enrollment_list")
      .select(
        "enrollment_id, full_name, guardian_name, phone, grade, program_id, status, start_month, registered_on, course_started_on, finished_on"
      )
      .eq("enrollment_id", parsed.data.enrollmentId)
      .maybeSingle<{
        enrollment_id: string;
        full_name: string;
        guardian_name: string;
        phone: string;
        grade: string | null;
        program_id: string;
        status: EnrollmentStatus;
        start_month: string;
        registered_on: string | null;
        course_started_on: string | null;
        finished_on: string | null;
      }>();

    if (fetchError || !current) {
      return {
        ok: false,
        error: fetchError?.message || "Data siswa tidak ditemukan.",
      };
    }

    const { error } = await supabase.rpc(
      "update_student_enrollment_with_audit",
      {
        p_enrollment_id: current.enrollment_id,
        p_full_name: current.full_name,
        p_guardian_name: current.guardian_name,
        p_phone: current.phone,
        p_grade: current.grade,
        p_program_id: current.program_id,
        p_class_group_id: parsed.data.classGroupId,
        p_monthly_fee: parsed.data.monthlyFee,
        p_start_month: current.start_month,
        p_status: current.status,
        p_registered_on: current.registered_on,
        p_course_started_on: current.course_started_on,
        p_finished_on: current.finished_on,
      }
    );

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal melengkapi kelompok kelas dan tarif.",
      };
    }

    revalidatePath("/dashboard/students");
    revalidatePath("/dashboard");

    return {
      ok: true,
      error: null,
      message:
        "Kelompok kelas dan biaya bulanan berhasil dilengkapi. Siswa keluar dari daftar perlu ditinjau.",
    };
  } catch (err) {
    return toActionError(err);
  }
}

/**
 * Dry-run preview of an uploaded .xlsx file (ADM-9).
 * Saves NOTHING to the database before confirm. Never logs names or phone numbers.
 */
export async function previewStudentImportAction(
  _prevState: ImportPreviewActionResult,
  formData: FormData
): Promise<ImportPreviewActionResult> {
  try {
    await requireActionPermission("students:import");

    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      return {
        ok: false,
        error: "Pilih file Excel (.xlsx) terlebih dahulu.",
      };
    }

    const metaCheck = validateImportFileMetadata({
      name: fileEntry.name,
      size: fileEntry.size,
    });
    if (!metaCheck.ok) {
      return { ok: false, error: metaCheck.error };
    }

    const buffer = await fileEntry.arrayBuffer();
    const parsed = await parseExcelWorkbookBuffer(buffer);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    const supabase = await createSupabaseServerClient();
    const { data: existingRows, error: keysError } = await supabase
      .from("enrollments")
      .select("source_key")
      .not("source_key", "is", null);

    if (keysError) {
      return {
        ok: false,
        error: "Gagal memeriksa data yang sudah terdaftar.",
      };
    }

    const existingSourceKeys = new Set<string>();
    for (const r of (existingRows ?? []) as { source_key: string | null }[]) {
      if (r.source_key) {
        existingSourceKeys.add(r.source_key);
      }
    }

    const defaultStartMonth = jakartaDateFromTimestamp(
      new Date().toISOString()
    ).slice(0, 7);

    const preview = mapImportRows(parsed.rows, {
      defaultStartMonth,
      existingSourceKeys,
    });

    return {
      ok: true,
      error: null,
      fileName: fileEntry.name,
      preview,
    };
  } catch (err) {
    return toActionError(err);
  }
}

/**
 * Confirms and commits the previewed Excel import rows in one transaction (ADM-10, T4-3).
 * Never logs names or phone numbers.
 */
export async function confirmStudentImportAction(
  rows: MappedImportRow[]
): Promise<ImportConfirmActionResult> {
  try {
    await requireActionPermission("students:import");

    if (!Array.isArray(rows) || rows.length === 0) {
      return {
        ok: false,
        error: "Tidak ada baris valid untuk diimpor.",
      };
    }

    const defaultMonthDate =
      monthInputToFirstOfMonthDate(
        jakartaDateFromTimestamp(new Date().toISOString()).slice(0, 7)
      ) ?? "2026-12-01";

    // Re-validate and rebuild source_key server-side before sending to Postgres RPC
    const sanitizedPayload: Array<{
      full_name: string;
      guardian_name: string;
      phone: string;
      grade: string | null;
      program_name: string;
      status: "active" | "graduated" | "stopped";
      source_key: string;
      start_month: string;
      finished_on: string | null;
    }> = [];

    for (const item of rows) {
      const fullName = String(item?.fullName ?? "").trim();
      const guardianName = String(item?.guardianName ?? "").trim() || "-";
      const phone = cleanPhone(String(item?.phone ?? ""));
      const { programName } = mapProgramFromExcel(
        String(item?.programName ?? "")
      );
      const status = item?.status;

      if (
        !fullName ||
        !isValidPhone(phone) ||
        !programName ||
        (status !== "active" && status !== "graduated" && status !== "stopped")
      ) {
        return {
          ok: false,
          error: "Data pratinjau impor tidak valid. Silakan unggah ulang file.",
        };
      }

      const startMonth =
        monthInputToFirstOfMonthDate(
          String(item.startMonth ?? "").slice(0, 7)
        ) ?? defaultMonthDate;

      const rawFinish = String(item.finishedOn ?? "").trim();
      const finishedOn =
        rawFinish && isValidIsoDate(rawFinish) ? rawFinish : null;

      const sourceKey = buildDedupeKey({
        studentName: fullName,
        phone,
        program: programName,
      });

      sanitizedPayload.push({
        full_name: fullName,
        guardian_name: guardianName,
        phone,
        grade: String(item.grade ?? "").trim() || null,
        program_name: programName,
        status,
        source_key: sourceKey,
        start_month: startMonth,
        finished_on: finishedOn,
      });
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc(
      "import_students_batch_with_audit",
      {
        p_rows: sanitizedPayload,
        p_default_start_month: defaultMonthDate,
      }
    );

    if (error) {
      return {
        ok: false,
        error: error.message || "Gagal menyimpan hasil impor siswa.",
      };
    }

    const rawCounts = (data ?? {}) as {
      imported_count?: number;
      already_imported_count?: number;
      created_students_count?: number;
      reused_students_count?: number;
    };

    const importedCount = Number(rawCounts.imported_count ?? 0);
    const alreadyImportedCount = Number(rawCounts.already_imported_count ?? 0);
    const createdStudentsCount = Number(rawCounts.created_students_count ?? 0);
    const reusedStudentsCount = Number(rawCounts.reused_students_count ?? 0);

    revalidatePath("/dashboard/students");
    revalidatePath("/dashboard/students/import");
    revalidatePath("/dashboard");

    return {
      ok: true,
      error: null,
      counts: {
        importedCount,
        alreadyImportedCount,
        createdStudentsCount,
        reusedStudentsCount,
      },
      message:
        importedCount > 0
          ? `Berhasil mengimpor ${importedCount} keikutsertaan siswa.${
              alreadyImportedCount > 0
                ? ` (${alreadyImportedCount} baris yang sudah ada dilewati.)`
                : ""
            }`
          : "Seluruh baris pada file ini sudah pernah diimpor sebelumnya. Tidak ada data ganda yang dibuat.",
    };
  } catch (err) {
    return toActionError(err);
  }
}
