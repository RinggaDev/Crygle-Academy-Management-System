import { requirePagePermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { jakartaDateFromTimestamp } from "@/features/admissions/rules";
import type {
  ClassGroupOption,
  MentorOption,
  ProgramOption,
} from "@/features/admissions/queries";
import {
  cleanPhone,
  formatEnrollmentDuration,
  isEnrollmentStatus,
  type EnrollmentSource,
  type EnrollmentStatus,
} from "./rules";

export type { ClassGroupOption, MentorOption, ProgramOption };

export interface StatusHistoryEntry {
  id: string;
  fromStatus: EnrollmentStatus | null;
  toStatus: EnrollmentStatus;
  finishedOn: string | null;
  changedAt: string;
}

export interface StudentEnrollmentRow {
  enrollmentId: string;
  studentId: string;
  fullName: string;
  guardianName: string;
  phone: string;
  email: string | null;
  grade: string | null;
  programId: string;
  programName: string;
  classGroupId: string | null;
  classGroupName: string | null;
  mentorId: string | null;
  mentorName: string | null;
  registrationId: string | null;
  registrationReferenceCode: string | null;
  registrationSubmittedAt: string | null;
  registrationReason: string | null;
  source: EnrollmentSource;
  status: EnrollmentStatus;
  monthlyFee: number;
  startMonth: string; // YYYY-MM
  registeredOn: string | null;
  courseStartedOn: string | null;
  finishedOn: string | null;
  needsReview: boolean;
  hasParticipated: boolean;
  durationText: string;
  statusHistory: StatusHistoryEntry[];
}

export interface StudentsWorkspaceData {
  today: string;
  rows: StudentEnrollmentRow[];
  needsReviewRows: StudentEnrollmentRow[];
  stats: {
    totalEnrollments: number;
    activeCount: number;
    pendingCount: number;
    needsReviewCount: number;
  };
  programs: ProgramOption[];
  classGroups: ClassGroupOption[];
  mentors: MentorOption[];
  pagination: {
    page: number;
    pageSize: number;
    totalFiltered: number;
    totalPages: number;
  };
}

interface RawDirectoryViewRow {
  enrollment_id: string;
  student_id: string;
  full_name: string;
  guardian_name: string;
  phone: string;
  email: string | null;
  grade: string | null;
  program_id: string;
  program_name: string;
  class_group_id: string | null;
  class_group_name: string | null;
  mentor_id: string | null;
  mentor_name: string | null;
  registration_id: string | null;
  registration_submitted_at: string | null;
  registration_reason: string | null;
  source: EnrollmentSource;
  status: EnrollmentStatus;
  monthly_fee: number | string;
  start_month: string;
  registered_on: string | null;
  course_started_on: string | null;
  finished_on: string | null;
  needs_review: boolean;
  has_participated: boolean;
}

interface RawHistoryRow {
  id: string;
  enrollment_id: string;
  from_status: EnrollmentStatus | null;
  to_status: EnrollmentStatus;
  finished_on: string | null;
  changed_at: string;
}

interface RawProgramRow {
  id: string;
  name: string;
  is_active: boolean;
}

interface RawClassGroupRow {
  id: string;
  name: string;
  program_id: string | null;
  mentor_id: string | null;
  whatsapp_group_url: string | null;
  is_active: boolean;
}

interface RawMentorProfileRow {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_enabled: boolean;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DIRECTORY_COLUMNS =
  "enrollment_id, student_id, full_name, guardian_name, phone, email, grade, program_id, program_name, class_group_id, class_group_name, mentor_id, mentor_name, registration_id, registration_submitted_at, registration_reason, source, status, monthly_fee, start_month, registered_on, course_started_on, finished_on, needs_review, has_participated";

function mapViewRowToStudentEnrollment(
  row: RawDirectoryViewRow,
  today: string,
  historyMap: ReadonlyMap<string, StatusHistoryEntry[]>
): StudentEnrollmentRow {
  const startMonth = row.start_month.slice(0, 7);
  const effectiveRegisteredOn =
    row.registered_on ??
    (row.registration_submitted_at
      ? jakartaDateFromTimestamp(row.registration_submitted_at)
      : null);

  return {
    enrollmentId: row.enrollment_id,
    studentId: row.student_id,
    fullName: row.full_name,
    guardianName: row.guardian_name,
    phone: row.phone,
    email: row.email,
    grade: row.grade,
    programId: row.program_id,
    programName: row.program_name,
    classGroupId: row.class_group_id,
    classGroupName: row.class_group_name,
    mentorId: row.mentor_id,
    mentorName: row.mentor_name,
    registrationId: row.registration_id,
    registrationReferenceCode: row.registration_id
      ? `KF-${row.registration_id.slice(0, 8).toUpperCase()}`
      : null,
    registrationSubmittedAt: row.registration_submitted_at,
    registrationReason: row.registration_reason,
    source: row.source,
    status: row.status,
    monthlyFee: Number(row.monthly_fee ?? 0),
    startMonth,
    registeredOn: effectiveRegisteredOn,
    courseStartedOn: row.course_started_on,
    finishedOn: row.finished_on,
    needsReview: Boolean(row.needs_review),
    hasParticipated: Boolean(row.has_participated),
    durationText: formatEnrollmentDuration(
      {
        status: row.status,
        startMonth,
        courseStartedOn: row.course_started_on,
        finishedOn: row.finished_on,
        hasParticipated: Boolean(row.has_participated),
      },
      today
    ),
    statusHistory: historyMap.get(row.enrollment_id) ?? [],
  };
}

export async function listStudentsWorkspace(params: {
  q?: string;
  status?: string;
  classGroupId?: string;
  programId?: string;
  needsReview?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<StudentsWorkspaceData> {
  await requirePagePermission("students:write");

  const supabase = await createSupabaseServerClient();
  const today = jakartaDateFromTimestamp(new Date().toISOString());

  const pageSize = Math.max(1, Math.min(50, params.pageSize ?? 20));
  const requestedPage = Math.max(1, params.page ?? 1);
  const offset = (requestedPage - 1) * pageSize;

  let listQuery = supabase
    .from("student_enrollment_list")
    .select(DIRECTORY_COLUMNS, { count: "exact" });

  if (params.status && isEnrollmentStatus(params.status)) {
    listQuery = listQuery.eq("status", params.status);
  }

  if (params.classGroupId && UUID_REGEX.test(params.classGroupId)) {
    listQuery = listQuery.eq("class_group_id", params.classGroupId);
  }

  if (params.programId && UUID_REGEX.test(params.programId)) {
    listQuery = listQuery.eq("program_id", params.programId);
  }

  if (params.needsReview) {
    listQuery = listQuery.eq("needs_review", true);
  }

  const rawSearch = String(params.q ?? "").trim();
  if (rawSearch) {
    const safeText = rawSearch.replace(/[%_,()]/g, " ").trim();
    const digits = cleanPhone(rawSearch);
    const clauses: string[] = [];
    if (safeText) {
      clauses.push(`full_name.ilike.%${safeText}%`);
    }
    if (digits) {
      clauses.push(`phone.ilike.%${digits}%`);
    } else if (safeText) {
      clauses.push(`phone.ilike.%${safeText}%`);
    }
    if (clauses.length > 0) {
      listQuery = listQuery.or(clauses.join(","));
    }
  }

  const [
    directoryRes,
    needsReviewRes,
    totalCountRes,
    activeCountRes,
    pendingCountRes,
    programsRes,
    classGroupsRes,
    mentorsRes,
  ] = await Promise.all([
    listQuery
      .order("sort_priority", { ascending: true })
      .order("created_at", { ascending: false })
      .order("enrollment_id", { ascending: true })
      .range(offset, offset + pageSize - 1),
    supabase
      .from("student_enrollment_list")
      .select(DIRECTORY_COLUMNS, { count: "exact" })
      .eq("needs_review", true)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("enrollments")
      .select("id", { count: "exact", head: true }),
    supabase
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
    supabase
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    supabase
      .from("programs")
      .select("id, name, is_active")
      .order("name", { ascending: true }),
    supabase
      .from("class_groups")
      .select("id, name, program_id, mentor_id, whatsapp_group_url, is_active")
      .order("name", { ascending: true }),
    supabase
      .from("profiles")
      .select("id, full_name, email, role, is_enabled")
      .eq("role", "mentor")
      .eq("is_enabled", true)
      .order("full_name", { ascending: true }),
  ]);

  if (directoryRes.error) {
    throw new Error(`Gagal memuat data siswa: ${directoryRes.error.message}`);
  }
  if (needsReviewRes.error) {
    throw new Error(
      `Gagal memuat daftar perlu ditinjau: ${needsReviewRes.error.message}`
    );
  }
  if (programsRes.error) {
    throw new Error(`Gagal memuat program: ${programsRes.error.message}`);
  }
  if (classGroupsRes.error) {
    throw new Error(
      `Gagal memuat kelompok kelas: ${classGroupsRes.error.message}`
    );
  }
  if (mentorsRes.error) {
    throw new Error(`Gagal memuat daftar mentor: ${mentorsRes.error.message}`);
  }

  let directoryRows = (directoryRes.data ?? []) as RawDirectoryViewRow[];
  const totalFiltered = directoryRes.count ?? directoryRows.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const safePage = Math.min(totalPages, requestedPage);

  // If requested page exceeded totalPages on a non-empty filter, fetch the last valid page
  if (requestedPage > totalPages && totalFiltered > 0) {
    const fallbackOffset = (safePage - 1) * pageSize;
    let fallbackQuery = supabase
      .from("student_enrollment_list")
      .select(DIRECTORY_COLUMNS);

    if (params.status && isEnrollmentStatus(params.status)) {
      fallbackQuery = fallbackQuery.eq("status", params.status);
    }
    if (params.classGroupId && UUID_REGEX.test(params.classGroupId)) {
      fallbackQuery = fallbackQuery.eq("class_group_id", params.classGroupId);
    }
    if (params.programId && UUID_REGEX.test(params.programId)) {
      fallbackQuery = fallbackQuery.eq("program_id", params.programId);
    }
    if (params.needsReview) {
      fallbackQuery = fallbackQuery.eq("needs_review", true);
    }
    if (rawSearch) {
      const safeText = rawSearch.replace(/[%_,()]/g, " ").trim();
      const digits = cleanPhone(rawSearch);
      const clauses: string[] = [];
      if (safeText) clauses.push(`full_name.ilike.%${safeText}%`);
      if (digits) clauses.push(`phone.ilike.%${digits}%`);
      else if (safeText) clauses.push(`phone.ilike.%${safeText}%`);
      if (clauses.length > 0) {
        fallbackQuery = fallbackQuery.or(clauses.join(","));
      }
    }

    const fallbackRes = await fallbackQuery
      .order("sort_priority", { ascending: true })
      .order("created_at", { ascending: false })
      .order("enrollment_id", { ascending: true })
      .range(fallbackOffset, fallbackOffset + pageSize - 1);

    if (!fallbackRes.error) {
      directoryRows = (fallbackRes.data ?? []) as RawDirectoryViewRow[];
    }
  }

  const needsReviewRaw = (needsReviewRes.data ?? []) as RawDirectoryViewRow[];

  // Batch-load status history for visible rows + needs-review rows
  const targetEnrollmentIds = Array.from(
    new Set([
      ...directoryRows.map((r) => r.enrollment_id),
      ...needsReviewRaw.map((r) => r.enrollment_id),
    ])
  );

  const historyMap = new Map<string, StatusHistoryEntry[]>();
  if (targetEnrollmentIds.length > 0) {
    const historyRes = await supabase
      .from("enrollment_status_history")
      .select(
        "id, enrollment_id, from_status, to_status, finished_on, changed_at"
      )
      .in("enrollment_id", targetEnrollmentIds)
      .order("changed_at", { ascending: false });

    if (historyRes.error) {
      throw new Error(
        `Gagal memuat riwayat status siswa: ${historyRes.error.message}`
      );
    }

    for (const h of (historyRes.data ?? []) as RawHistoryRow[]) {
      const existing = historyMap.get(h.enrollment_id) ?? [];
      existing.push({
        id: h.id,
        fromStatus: h.from_status,
        toStatus: h.to_status,
        finishedOn: h.finished_on,
        changedAt: h.changed_at,
      });
      historyMap.set(h.enrollment_id, existing);
    }
  }

  const programsList = (programsRes.data ?? []) as RawProgramRow[];
  const programNameById = new Map(programsList.map((p) => [p.id, p.name]));

  const mentorsList = (mentorsRes.data ?? []) as RawMentorProfileRow[];
  const mentorNameById = new Map(mentorsList.map((m) => [m.id, m.full_name]));

  const classGroupsList = (classGroupsRes.data ?? []) as RawClassGroupRow[];
  const classGroups: ClassGroupOption[] = classGroupsList
    .filter((cg) => cg.is_active)
    .map((cg) => ({
      id: cg.id,
      name: cg.name,
      programId: cg.program_id,
      programName: cg.program_id
        ? (programNameById.get(cg.program_id) ?? null)
        : null,
      mentorId: cg.mentor_id,
      mentorName: cg.mentor_id ? (mentorNameById.get(cg.mentor_id) ?? null) : null,
      whatsappGroupUrl: cg.whatsapp_group_url,
      isActive: cg.is_active,
    }));

  const rows = directoryRows.map((r) =>
    mapViewRowToStudentEnrollment(r, today, historyMap)
  );
  const needsReviewRows = needsReviewRaw.map((r) =>
    mapViewRowToStudentEnrollment(r, today, historyMap)
  );

  return {
    today,
    rows,
    needsReviewRows,
    stats: {
      totalEnrollments: totalCountRes.count ?? rows.length,
      activeCount: activeCountRes.count ?? 0,
      pendingCount: pendingCountRes.count ?? 0,
      needsReviewCount: needsReviewRes.count ?? needsReviewRows.length,
    },
    programs: programsList
      .filter((p) => p.is_active)
      .map((p) => ({ id: p.id, name: p.name })),
    classGroups,
    mentors: mentorsList.map((m) => ({
      id: m.id,
      fullName: m.full_name,
      email: m.email,
    })),
    pagination: {
      page: safePage,
      pageSize,
      totalFiltered,
      totalPages,
    },
  };
}

export interface StudentImportWorkspaceData {
  defaultStartMonth: string;
  programs: ProgramOption[];
  needsReviewCount: number;
}

export async function getStudentImportWorkspace(): Promise<StudentImportWorkspaceData> {
  await requirePagePermission("students:import");

  const supabase = await createSupabaseServerClient();
  const today = jakartaDateFromTimestamp(new Date().toISOString());

  const [programsRes, needsReviewRes] = await Promise.all([
    supabase
      .from("programs")
      .select("id, name, is_active")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("student_enrollment_list")
      .select("enrollment_id", { count: "exact", head: true })
      .eq("needs_review", true),
  ]);

  if (programsRes.error) {
    throw new Error(`Gagal memuat daftar program: ${programsRes.error.message}`);
  }

  return {
    defaultStartMonth: today.slice(0, 7),
    programs: ((programsRes.data ?? []) as RawProgramRow[]).map((p) => ({
      id: p.id,
      name: p.name,
    })),
    needsReviewCount: needsReviewRes.count ?? 0,
  };
}
