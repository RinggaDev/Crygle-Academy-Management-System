import { AuthorizationError, requireAuth } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  ClassGroupOption,
  MentorOption,
  ProgramOption,
} from "@/features/admissions/queries";
import {
  jakartaMonthFromTimestamp,
  jakartaTodayFromTimestamp,
  normalizeTimeHm,
  type SessionMode,
  type SessionState,
} from "./rules";

export type { ClassGroupOption, MentorOption, ProgramOption };

export interface ScheduleSessionRow {
  id: string;
  classGroupId: string;
  classGroupName: string;
  programName: string;
  sessionDate: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  mentorId: string | null;
  mentorName: string | null;
  room: string | null;
  mode: SessionMode;
  state: SessionState;
}

export interface ScheduleWorkspaceData {
  today: string;
  currentMonth: string;
  selectedMonth: string;
  canManage: boolean;
  sessions: ScheduleSessionRow[];
  classGroups: ClassGroupOption[];
  programs: ProgramOption[];
  mentors: MentorOption[];
}

const MONTH_INPUT_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function nextMonthStart(ym: string): string {
  const year = Number(ym.slice(0, 4));
  const month = Number(ym.slice(5, 7));
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
}

export async function getScheduleWorkspace(params: {
  month?: string;
  classGroupId?: string;
  mentorId?: string;
  q?: string;
}): Promise<ScheduleWorkspaceData> {
  const user = await requireAuth();
  const canManage = can(user.role, "schedule:manage");
  const canReadOwn = can(user.role, "teaching:write_own");

  if (!canManage && !canReadOwn) {
    throw new AuthorizationError(
      "Anda tidak memiliki izin untuk mengakses jadwal kelas.",
      "FORBIDDEN"
    );
  }

  const supabase = await createSupabaseServerClient();
  const nowIso = new Date().toISOString();
  const today = jakartaTodayFromTimestamp(nowIso);
  const currentMonth = jakartaMonthFromTimestamp(nowIso);

  const selectedMonth =
    params.month && MONTH_INPUT_REGEX.test(params.month.trim())
      ? params.month.trim()
      : currentMonth;
  const monthStart = `${selectedMonth}-01`;
  const monthEndExclusive = nextMonthStart(selectedMonth);

  let sessionsQuery = supabase
    .from("class_sessions")
    .select(
      "id, class_group_id, session_date, start_time, end_time, mentor_id, room, mode, state"
    )
    .gte("session_date", monthStart)
    .lt("session_date", monthEndExclusive)
    .order("session_date", { ascending: true })
    .order("start_time", { ascending: true });

  if (params.classGroupId && UUID_REGEX.test(params.classGroupId)) {
    sessionsQuery = sessionsQuery.eq("class_group_id", params.classGroupId);
  }

  if (params.mentorId && UUID_REGEX.test(params.mentorId)) {
    sessionsQuery = sessionsQuery.eq("mentor_id", params.mentorId);
  }

  const [sessionsRes, classGroupsRes, programsRes, mentorsRes] =
    await Promise.all([
      sessionsQuery,
      supabase
        .from("class_groups")
        .select("id, name, program_id, mentor_id, whatsapp_group_url, is_active")
        .order("name", { ascending: true }),
      supabase
        .from("programs")
        .select("id, name, is_active")
        .eq("is_active", true)
        .order("name", { ascending: true }),
      canManage
        ? supabase
            .from("profiles")
            .select("id, full_name, email")
            .eq("role", "mentor")
            .eq("is_enabled", true)
            .order("full_name", { ascending: true })
        : Promise.resolve({
            data: [{ id: user.id, full_name: user.fullName, email: user.email }],
            error: null,
          }),
    ]);

  if (sessionsRes.error) {
    throw new Error(`Gagal memuat sesi jadwal: ${sessionsRes.error.message}`);
  }
  if (classGroupsRes.error) {
    throw new Error(
      `Gagal memuat kelompok kelas: ${classGroupsRes.error.message}`
    );
  }
  if (programsRes.error) {
    throw new Error(`Gagal memuat program: ${programsRes.error.message}`);
  }
  if (mentorsRes.error) {
    throw new Error(`Gagal memuat mentor: ${mentorsRes.error.message}`);
  }

  const programsList = (programsRes.data ?? []) as {
    id: string;
    name: string;
  }[];
  const programNameById = new Map(programsList.map((p) => [p.id, p.name]));

  const mentorsList = (mentorsRes.data ?? []) as {
    id: string;
    full_name: string;
    email: string;
  }[];
  const mentorNameById = new Map(mentorsList.map((m) => [m.id, m.full_name]));

  const classGroups: ClassGroupOption[] = (
    (classGroupsRes.data ?? []) as {
      id: string;
      name: string;
      program_id: string | null;
      mentor_id: string | null;
      whatsapp_group_url: string | null;
      is_active: boolean;
    }[]
  ).map((cg) => ({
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

  const groupMap = new Map(classGroups.map((cg) => [cg.id, cg]));

  const rawSearch = String(params.q ?? "").trim().toLowerCase();

  const sessions: ScheduleSessionRow[] = (
    (sessionsRes.data ?? []) as {
      id: string;
      class_group_id: string;
      session_date: string;
      start_time: string;
      end_time: string;
      mentor_id: string | null;
      room: string | null;
      mode: SessionMode;
      state: SessionState;
    }[]
  )
    .map((s) => {
      const grp = groupMap.get(s.class_group_id);
      const effectiveMentorId = s.mentor_id ?? grp?.mentorId ?? null;
      const effectiveMentorName = effectiveMentorId
        ? (mentorNameById.get(effectiveMentorId) ?? grp?.mentorName ?? null)
        : (grp?.mentorName ?? null);

      return {
        id: s.id,
        classGroupId: s.class_group_id,
        classGroupName: grp?.name ?? "Kelompok kelas",
        programName: grp?.programName ?? "Program",
        sessionDate: s.session_date,
        startTime: normalizeTimeHm(s.start_time),
        endTime: normalizeTimeHm(s.end_time),
        mentorId: effectiveMentorId,
        mentorName: effectiveMentorName,
        room: s.room,
        mode: s.mode,
        state: s.state,
      };
    })
    .filter((s) => {
      if (!rawSearch) return true;
      const haystack = [
        s.classGroupName,
        s.programName,
        s.mentorName ?? "",
        s.room ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(rawSearch);
    });

  return {
    today,
    currentMonth,
    selectedMonth,
    canManage,
    sessions,
    classGroups,
    programs: programsList.map((p) => ({ id: p.id, name: p.name })),
    mentors: mentorsList.map((m) => ({
      id: m.id,
      fullName: m.full_name,
      email: m.email,
    })),
  };
}
