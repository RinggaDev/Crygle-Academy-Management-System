import { requirePagePermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  defaultStartMonthFromTimestamp,
} from "./rules";
import {
  type EnrollmentStatus,
  type SessionMode,
} from "./constants";

export interface AdmissionInboxRow {
  id: string;
  referenceCode: string;
  studentName: string;
  guardianName: string;
  phone: string;
  email: string | null;
  grade: string | null;
  reason: string | null;
  mode: SessionMode | null;
  programId: string;
  programName: string;
  consentGiven: boolean;
  submittedAt: string;
  defaultStartMonth: string;
  status: EnrollmentStatus;
  enrollment: {
    id: string;
    studentId: string;
    classGroupId: string | null;
    classGroupName: string | null;
    monthlyFee: number;
    startMonth: string;
    registeredOn: string | null;
    finishedOn: string | null;
  } | null;
}

export interface ClassGroupOption {
  id: string;
  name: string;
  programId: string | null;
  programName: string | null;
  mentorId: string | null;
  mentorName: string | null;
  whatsappGroupUrl: string | null;
  isActive: boolean;
}

export interface ProgramOption {
  id: string;
  name: string;
}

export interface MentorOption {
  id: string;
  fullName: string;
  email: string;
}

export interface AdmissionsWorkspaceData {
  rows: AdmissionInboxRow[];
  stats: {
    total: number;
    pending: number;
    active: number;
    completedOrInactive: number;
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

interface RawRegistrationRow {
  id: string;
  student_name: string;
  guardian_name: string;
  phone: string;
  email: string | null;
  grade: string | null;
  reason: string | null;
  mode: SessionMode | null;
  program_id: string;
  consent_given: boolean;
  submitted_at: string;
}

interface RawEnrollmentRow {
  id: string;
  registration_id: string | null;
  student_id: string;
  class_group_id: string | null;
  status: EnrollmentStatus;
  monthly_fee: number | string;
  start_month: string;
  registered_on: string | null;
  finished_on: string | null;
}

interface RawClassGroupRow {
  id: string;
  name: string;
  program_id: string | null;
  mentor_id: string | null;
  whatsapp_group_url: string | null;
  is_active: boolean;
}

interface RawProgramRow {
  id: string;
  name: string;
  is_active: boolean;
}

interface RawMentorProfileRow {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_enabled: boolean;
}

const VALID_STATUS_FILTERS = new Set<string>([
  "pending",
  "active",
  "rejected",
  "graduated",
  "stopped",
]);

export async function listAdmissionsWorkspace(params: {
  status?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}): Promise<AdmissionsWorkspaceData> {
  await requirePagePermission("admissions:approve");

  const supabase = await createSupabaseServerClient();

  const [
    registrationsRes,
    enrollmentsRes,
    programsRes,
    classGroupsRes,
    mentorsRes,
  ] = await Promise.all([
    supabase
      .from("registrations")
      .select(
        "id, student_name, guardian_name, phone, email, grade, reason, mode, program_id, consent_given, submitted_at"
      )
      .order("submitted_at", { ascending: false }),
    supabase
      .from("enrollments")
      .select(
        "id, registration_id, student_id, class_group_id, status, monthly_fee, start_month, registered_on, finished_on"
      )
      .not("registration_id", "is", null),
    supabase
      .from("programs")
      .select("id, name, is_active")
      .order("name", { ascending: true }),
    supabase
      .from("class_groups")
      .select(
        "id, name, program_id, mentor_id, whatsapp_group_url, is_active"
      )
      .order("name", { ascending: true }),
    supabase
      .from("profiles")
      .select("id, full_name, email, role, is_enabled")
      .eq("role", "mentor")
      .eq("is_enabled", true)
      .order("full_name", { ascending: true }),
  ]);

  if (registrationsRes.error) {
    throw new Error(
      `Gagal memuat data pendaftaran: ${registrationsRes.error.message}`
    );
  }
  if (enrollmentsRes.error) {
    throw new Error(
      `Gagal memuat status keikutsertaan: ${enrollmentsRes.error.message}`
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
      mentorName: cg.mentor_id
        ? (mentorNameById.get(cg.mentor_id) ?? null)
        : null,
      whatsappGroupUrl: cg.whatsapp_group_url,
      isActive: cg.is_active,
    }));

  const classGroupNameById = new Map(
    classGroupsList.map((cg) => [cg.id, cg.name])
  );

  const enrollmentByRegId = new Map<string, RawEnrollmentRow>();
  for (const row of (enrollmentsRes.data ?? []) as RawEnrollmentRow[]) {
    if (row.registration_id) {
      enrollmentByRegId.set(row.registration_id, row);
    }
  }

  const allRows: AdmissionInboxRow[] = (
    (registrationsRes.data ?? []) as RawRegistrationRow[]
  ).map((reg) => {
    const enrollment = enrollmentByRegId.get(reg.id) ?? null;
    const liveStatus: EnrollmentStatus = enrollment?.status ?? "pending";
    const referenceCode = `KF-${reg.id.slice(0, 8).toUpperCase()}`;

    return {
      id: reg.id,
      referenceCode,
      studentName: reg.student_name,
      guardianName: reg.guardian_name,
      phone: reg.phone,
      email: reg.email,
      grade: reg.grade,
      reason: reg.reason,
      mode: reg.mode,
      programId: reg.program_id,
      programName: programNameById.get(reg.program_id) ?? "Program",
      consentGiven: reg.consent_given,
      submittedAt: reg.submitted_at,
      defaultStartMonth: enrollment?.start_month
        ? enrollment.start_month.slice(0, 7)
        : defaultStartMonthFromTimestamp(reg.submitted_at),
      status: liveStatus,
      enrollment: enrollment
        ? {
            id: enrollment.id,
            studentId: enrollment.student_id,
            classGroupId: enrollment.class_group_id,
            classGroupName: enrollment.class_group_id
              ? (classGroupNameById.get(enrollment.class_group_id) ?? null)
              : null,
            monthlyFee: Number(enrollment.monthly_fee ?? 0),
            startMonth: enrollment.start_month.slice(0, 7),
            registeredOn: enrollment.registered_on,
            finishedOn: enrollment.finished_on,
          }
        : null,
    };
  });

  const stats = {
    total: allRows.length,
    pending: allRows.filter((r) => r.status === "pending").length,
    active: allRows.filter((r) => r.status === "active").length,
    completedOrInactive: allRows.filter((r) =>
      ["rejected", "graduated", "stopped"].includes(r.status)
    ).length,
  };

  const statusFilter =
    params.status && VALID_STATUS_FILTERS.has(params.status)
      ? (params.status as EnrollmentStatus)
      : "all";
  const query = String(params.q ?? "").trim().toLowerCase();

  const filtered = allRows.filter((row) => {
    if (statusFilter !== "all" && row.status !== statusFilter) {
      return false;
    }
    if (query) {
      const haystack = [
        row.referenceCode,
        row.studentName,
        row.guardianName,
        row.phone,
        row.programName,
        row.grade ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });

  const pageSize = Math.max(1, Math.min(100, params.pageSize ?? 20));
  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const page = Math.min(totalPages, Math.max(1, params.page ?? 1));
  const offset = (page - 1) * pageSize;
  const paginatedRows = filtered.slice(offset, offset + pageSize);

  return {
    rows: paginatedRows,
    stats,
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
      page,
      pageSize,
      totalFiltered,
      totalPages,
    },
  };
}
