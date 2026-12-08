import { requirePagePermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  jakartaMonthFromTimestamp,
  jakartaTodayFromTimestamp,
  normalizeTimeHm,
  type SessionMode,
  type SessionState,
} from "@/features/schedule/rules";
import {
  computeAttendanceRecap,
  filterEligibleRoster,
  type AttendanceRecapRow,
  type AttendanceStatus,
  type JournalState,
  type MentorStudentRosterCandidate,
  type RecapJournalRecord,
  type RosterStudent,
} from "./rules";

export interface MentorClassGroupSummary {
  id: string;
  name: string;
  programName: string;
  mentorId: string | null;
  mentorName: string;
  whatsappGroupUrl: string | null;
  isActive: boolean;
  activeStudentCount: number;
}

export interface MentorStudentDirectoryRow {
  enrollmentId: string;
  classGroupId: string;
  classGroupName: string;
  programName: string;
  studentName: string;
  grade: string | null;
  status: "pending" | "active" | "rejected" | "graduated" | "stopped";
  registeredOn: string | null;
  courseStartedOn: string | null;
  startMonth: string | null;
  finishedOn: string | null;
}

export interface JournalRevisionEntry {
  id: string;
  reason: string;
  changedAt: string;
  snapshot: {
    material: string | null;
    submaterial: string | null;
    indicator: string | null;
    obstacle: string | null;
    solution: string | null;
    note: string | null;
    teaching_hours: string | null;
    attendance: Record<string, AttendanceStatus | null>;
  };
}

export interface TeachingJournalEntry {
  id: string;
  sessionId: string;
  classGroupId: string;
  classGroupName: string;
  mentorId: string;
  mentorName: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  state: JournalState;
  material: string;
  submaterial: string;
  indicator: string;
  obstacle: string;
  solution: string;
  note: string;
  teachingHours: string;
  submittedAt: string | null;
  updatedAt: string;
  roster: RosterStudent[];
  attendance: Record<string, AttendanceStatus | null>;
  revisions: JournalRevisionEntry[];
}

export interface TeachingSessionRow {
  id: string;
  classGroupId: string;
  classGroupName: string;
  programName: string;
  mentorId: string | null;
  mentorName: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  mode: SessionMode;
  room: string | null;
  state: SessionState;
  roster: RosterStudent[];
  journal: TeachingJournalEntry | null;
}

export interface MentorTeachingWorkspaceData {
  today: string;
  selectedMonth: string;
  mentorId: string;
  mentorName: string;
  groups: MentorClassGroupSummary[];
  students: MentorStudentDirectoryRow[];
  sessions: TeachingSessionRow[];
  nextSession: TeachingSessionRow | null;
  recap: AttendanceRecapRow[];
}

export interface MonitorMentorRow {
  id: string;
  fullName: string;
  email: string;
  isEnabled: boolean;
  assignedGroupCount: number;
}

export interface TeachingMonitorWorkspaceData {
  today: string;
  selectedMonth: string;
  mentors: MonitorMentorRow[];
  groups: MentorClassGroupSummary[];
  journals: TeachingJournalEntry[];
  overdueSessions: TeachingSessionRow[];
  recap: AttendanceRecapRow[];
}

const MONTH_INPUT_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function nextMonthStart(ym: string): string {
  const year = Number(ym.slice(0, 4));
  const month = Number(ym.slice(5, 7));
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
}

function buildSessionsAndJournals(args: {
  rawSessions: {
    id: string;
    class_group_id: string;
    session_date: string;
    start_time: string;
    end_time: string;
    mentor_id: string | null;
    room: string | null;
    mode: SessionMode;
    state: SessionState;
  }[];
  rawJournals: {
    id: string;
    session_id: string;
    mentor_id: string;
    state: JournalState;
    material: string | null;
    submaterial: string | null;
    indicator: string | null;
    obstacle: string | null;
    solution: string | null;
    note: string | null;
    teaching_hours: string | null;
    submitted_at: string | null;
    updated_at: string;
  }[];
  rawAttendance: {
    journal_id: string;
    enrollment_id: string;
    status: AttendanceStatus | null;
  }[];
  rawRevisions: {
    id: string;
    journal_id: string;
    reason: string;
    snapshot: JournalRevisionEntry["snapshot"];
    changed_at: string;
  }[];
  students: MentorStudentDirectoryRow[];
  groupById: Map<string, MentorClassGroupSummary>;
  mentorNameById: Map<string, string>;
}): {
  sessions: TeachingSessionRow[];
  journals: TeachingJournalEntry[];
} {
  const studentByEnrollment = new Map(
    args.students.map((s) => [s.enrollmentId, s])
  );
  const rosterCandidates: MentorStudentRosterCandidate[] = args.students.map(
    (s) => ({
      enrollmentId: s.enrollmentId,
      studentName: s.studentName,
      grade: s.grade,
      classGroupId: s.classGroupId,
      status: s.status,
      courseStartedOn: s.courseStartedOn,
      startMonth: s.startMonth,
      finishedOn: s.finishedOn,
    })
  );

  const attendanceByJournal = new Map<
    string,
    { enrollmentId: string; status: AttendanceStatus | null }[]
  >();
  for (const a of args.rawAttendance) {
    const arr = attendanceByJournal.get(a.journal_id) ?? [];
    arr.push({ enrollmentId: a.enrollment_id, status: a.status });
    attendanceByJournal.set(a.journal_id, arr);
  }

  const revisionsByJournal = new Map<string, JournalRevisionEntry[]>();
  for (const r of args.rawRevisions) {
    const arr = revisionsByJournal.get(r.journal_id) ?? [];
    arr.push({
      id: r.id,
      reason: r.reason,
      changedAt: r.changed_at,
      snapshot: r.snapshot,
    });
    revisionsByJournal.set(r.journal_id, arr);
  }

  const journalBySession = new Map<string, TeachingJournalEntry>();
  const sessionById = new Map(args.rawSessions.map((s) => [s.id, s]));

  for (const j of args.rawJournals) {
    const sess = sessionById.get(j.session_id);
    if (!sess) continue;
    const grp = args.groupById.get(sess.class_group_id);
    const attRows = attendanceByJournal.get(j.id) ?? [];
    const attMap: Record<string, AttendanceStatus | null> = {};
    for (const row of attRows) {
      attMap[row.enrollmentId] = row.status;
    }

    const roster: RosterStudent[] =
      j.state === "submitted"
        ? attRows
            .map((row) => {
              const st = studentByEnrollment.get(row.enrollmentId);
              return {
                enrollmentId: row.enrollmentId,
                studentName: st?.studentName ?? "Siswa",
                grade: st?.grade ?? null,
              };
            })
            .sort((a, b) => a.studentName.localeCompare(b.studentName, "id"))
        : filterEligibleRoster(
            rosterCandidates,
            sess.class_group_id,
            sess.session_date
          );

    journalBySession.set(j.session_id, {
      id: j.id,
      sessionId: j.session_id,
      classGroupId: sess.class_group_id,
      classGroupName: grp?.name ?? "Kelompok kelas",
      mentorId: j.mentor_id,
      mentorName:
        args.mentorNameById.get(j.mentor_id) ?? grp?.mentorName ?? "Mentor",
      sessionDate: sess.session_date,
      startTime: normalizeTimeHm(sess.start_time),
      endTime: normalizeTimeHm(sess.end_time),
      state: j.state,
      material: j.material ?? "",
      submaterial: j.submaterial ?? "",
      indicator: j.indicator ?? "",
      obstacle: j.obstacle ?? "",
      solution: j.solution ?? "",
      note: j.note ?? "",
      teachingHours: j.teaching_hours ?? "",
      submittedAt: j.submitted_at,
      updatedAt: j.updated_at,
      roster,
      attendance: attMap,
      revisions: (revisionsByJournal.get(j.id) ?? []).sort((a, b) =>
        b.changedAt.localeCompare(a.changedAt)
      ),
    });
  }

  const sessions: TeachingSessionRow[] = args.rawSessions.map((s) => {
    const grp = args.groupById.get(s.class_group_id);
    const journal = journalBySession.get(s.id) ?? null;
    const roster =
      journal?.state === "submitted"
        ? journal.roster
        : filterEligibleRoster(rosterCandidates, s.class_group_id, s.session_date);
    const mentorId = s.mentor_id ?? grp?.mentorId ?? null;

    return {
      id: s.id,
      classGroupId: s.class_group_id,
      classGroupName: grp?.name ?? "Kelompok kelas",
      programName: grp?.programName ?? "Program",
      mentorId,
      mentorName:
        (mentorId ? args.mentorNameById.get(mentorId) : null) ??
        grp?.mentorName ??
        "Mentor",
      sessionDate: s.session_date,
      startTime: normalizeTimeHm(s.start_time),
      endTime: normalizeTimeHm(s.end_time),
      mode: s.mode,
      room: s.room,
      state: s.state,
      roster,
      journal,
    };
  });

  return {
    sessions,
    journals: Array.from(journalBySession.values()),
  };
}

export async function getMentorTeachingWorkspace(params: {
  month?: string;
  classGroupId?: string;
}): Promise<MentorTeachingWorkspaceData> {
  const user = await requirePagePermission("teaching:write_own");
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

  const [groupsRes, programsRes, studentsRes, sessionsRes, nextSessRes] =
    await Promise.all([
      supabase
        .from("class_groups")
        .select("id, name, program_id, mentor_id, whatsapp_group_url, is_active")
        .order("name", { ascending: true }),
      supabase.from("programs").select("id, name"),
      supabase
        .from("mentor_class_students")
        .select(
          "enrollment_id, class_group_id, class_group_name, program_name, student_name, grade, status, registered_on, course_started_on, start_month, finished_on"
        )
        .order("student_name", { ascending: true }),
      sessionsQuery,
      supabase
        .from("class_sessions")
        .select(
          "id, class_group_id, session_date, start_time, end_time, mentor_id, room, mode, state"
        )
        .eq("state", "scheduled")
        .gte("session_date", today)
        .order("session_date", { ascending: true })
        .order("start_time", { ascending: true })
        .limit(1),
    ]);

  if (groupsRes.error) {
    throw new Error(`Gagal memuat kelas mentor: ${groupsRes.error.message}`);
  }
  if (studentsRes.error) {
    throw new Error(`Gagal memuat peserta kelas: ${studentsRes.error.message}`);
  }
  if (sessionsRes.error) {
    throw new Error(`Gagal memuat jadwal mentor: ${sessionsRes.error.message}`);
  }

  const programMap = new Map(
    ((programsRes.data ?? []) as { id: string; name: string }[]).map((p) => [
      p.id,
      p.name,
    ])
  );

  const students: MentorStudentDirectoryRow[] = (
    (studentsRes.data ?? []) as {
      enrollment_id: string;
      class_group_id: string;
      class_group_name: string;
      program_name: string;
      student_name: string;
      grade: string | null;
      status: MentorStudentDirectoryRow["status"];
      registered_on: string | null;
      course_started_on: string | null;
      start_month: string | null;
      finished_on: string | null;
    }[]
  ).map((r) => ({
    enrollmentId: r.enrollment_id,
    classGroupId: r.class_group_id,
    classGroupName: r.class_group_name,
    programName: r.program_name,
    studentName: r.student_name,
    grade: r.grade,
    status: r.status,
    registeredOn: r.registered_on,
    courseStartedOn: r.course_started_on,
    startMonth: r.start_month,
    finishedOn: r.finished_on,
  }));

  const activeCounts = new Map<string, number>();
  for (const st of students) {
    if (st.status === "active") {
      activeCounts.set(
        st.classGroupId,
        (activeCounts.get(st.classGroupId) ?? 0) + 1
      );
    }
  }

  const groups: MentorClassGroupSummary[] = (
    (groupsRes.data ?? []) as {
      id: string;
      name: string;
      program_id: string | null;
      mentor_id: string | null;
      whatsapp_group_url: string | null;
      is_active: boolean;
    }[]
  ).map((g) => ({
    id: g.id,
    name: g.name,
    programName: g.program_id ? (programMap.get(g.program_id) ?? "Program") : "Program",
    mentorId: g.mentor_id,
    mentorName: user.fullName,
    whatsappGroupUrl: g.whatsapp_group_url,
    isActive: g.is_active,
    activeStudentCount: activeCounts.get(g.id) ?? 0,
  }));

  const rawSessions = (sessionsRes.data ?? []) as {
    id: string;
    class_group_id: string;
    session_date: string;
    start_time: string;
    end_time: string;
    mentor_id: string | null;
    room: string | null;
    mode: SessionMode;
    state: SessionState;
  }[];

  const nextRaw = ((nextSessRes.data ?? []) as typeof rawSessions)[0] ?? null;
  const allSessionIds = Array.from(
    new Set([
      ...rawSessions.map((s) => s.id),
      ...(nextRaw ? [nextRaw.id] : []),
    ])
  );

  let rawJournals: Parameters<typeof buildSessionsAndJournals>[0]["rawJournals"] =
    [];
  let rawAttendance: Parameters<
    typeof buildSessionsAndJournals
  >[0]["rawAttendance"] = [];
  let rawRevisions: Parameters<
    typeof buildSessionsAndJournals
  >[0]["rawRevisions"] = [];

  if (allSessionIds.length > 0) {
    const journalsRes = await supabase
      .from("session_journals")
      .select(
        "id, session_id, mentor_id, state, material, submaterial, indicator, obstacle, solution, note, teaching_hours, submitted_at, updated_at"
      )
      .in("session_id", allSessionIds);

    if (journalsRes.error) {
      throw new Error(
        `Gagal memuat jurnal mengajar: ${journalsRes.error.message}`
      );
    }
    rawJournals = (journalsRes.data ?? []) as typeof rawJournals;

    const journalIds = rawJournals.map((j) => j.id);
    if (journalIds.length > 0) {
      const [attRes, revRes] = await Promise.all([
        supabase
          .from("attendance_records")
          .select("journal_id, enrollment_id, status")
          .in("journal_id", journalIds),
        supabase
          .from("journal_revisions")
          .select("id, journal_id, reason, snapshot, changed_at")
          .in("journal_id", journalIds),
      ]);
      rawAttendance = (attRes.data ?? []) as typeof rawAttendance;
      rawRevisions = (revRes.data ?? []) as typeof rawRevisions;
    }
  }

  const groupById = new Map(groups.map((g) => [g.id, g]));
  const mentorNameById = new Map([[user.id, user.fullName]]);

  const combinedSessions =
    nextRaw && !rawSessions.some((s) => s.id === nextRaw.id)
      ? [...rawSessions, nextRaw]
      : rawSessions;

  const built = buildSessionsAndJournals({
    rawSessions: combinedSessions,
    rawJournals,
    rawAttendance,
    rawRevisions,
    students,
    groupById,
    mentorNameById,
  });

  const monthSessionIds = new Set(rawSessions.map((s) => s.id));
  const sessions = built.sessions.filter((s) => monthSessionIds.has(s.id));
  const nextSession = nextRaw
    ? (built.sessions.find((s) => s.id === nextRaw.id) ?? null)
    : null;

  const recapRecords: RecapJournalRecord[] = built.journals
    .filter((j) => monthSessionIds.has(j.sessionId))
    .map((j) => ({
      journalId: j.id,
      classGroupId: j.classGroupId,
      classGroupName: j.classGroupName,
      sessionDate: j.sessionDate,
      state: j.state,
      roster: j.roster,
      attendance: j.attendance,
    }));

  const recap = computeAttendanceRecap(
    recapRecords,
    selectedMonth,
    params.classGroupId && UUID_REGEX.test(params.classGroupId)
      ? params.classGroupId
      : ""
  );

  return {
    today,
    selectedMonth,
    mentorId: user.id,
    mentorName: user.fullName,
    groups,
    students,
    sessions,
    nextSession,
    recap,
  };
}

export async function getTeachingMonitorWorkspace(params: {
  month?: string;
  mentorId?: string;
  classGroupId?: string;
}): Promise<TeachingMonitorWorkspaceData> {
  await requirePagePermission("teaching:monitor");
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

  const [groupsRes, programsRes, mentorsRes, studentsRes, sessionsRes] =
    await Promise.all([
      supabase
        .from("class_groups")
        .select("id, name, program_id, mentor_id, whatsapp_group_url, is_active")
        .order("name", { ascending: true }),
      supabase.from("programs").select("id, name"),
      supabase
        .from("profiles")
        .select("id, full_name, email, is_enabled")
        .eq("role", "mentor")
        .order("full_name", { ascending: true }),
      supabase
        .from("mentor_class_students")
        .select(
          "enrollment_id, class_group_id, class_group_name, program_name, student_name, grade, status, registered_on, course_started_on, start_month, finished_on"
        )
        .order("student_name", { ascending: true }),
      sessionsQuery,
    ]);

  if (groupsRes.error) {
    throw new Error(`Gagal memuat kelompok kelas: ${groupsRes.error.message}`);
  }
  if (sessionsRes.error) {
    throw new Error(`Gagal memuat sesi jadwal: ${sessionsRes.error.message}`);
  }

  const programMap = new Map(
    ((programsRes.data ?? []) as { id: string; name: string }[]).map((p) => [
      p.id,
      p.name,
    ])
  );

  const rawMentors = (mentorsRes.data ?? []) as {
    id: string;
    full_name: string;
    email: string;
    is_enabled: boolean;
  }[];
  const mentorNameById = new Map(rawMentors.map((m) => [m.id, m.full_name]));

  const students: MentorStudentDirectoryRow[] = (
    (studentsRes.data ?? []) as {
      enrollment_id: string;
      class_group_id: string;
      class_group_name: string;
      program_name: string;
      student_name: string;
      grade: string | null;
      status: MentorStudentDirectoryRow["status"];
      registered_on: string | null;
      course_started_on: string | null;
      start_month: string | null;
      finished_on: string | null;
    }[]
  ).map((r) => ({
    enrollmentId: r.enrollment_id,
    classGroupId: r.class_group_id,
    classGroupName: r.class_group_name,
    programName: r.program_name,
    studentName: r.student_name,
    grade: r.grade,
    status: r.status,
    registeredOn: r.registered_on,
    courseStartedOn: r.course_started_on,
    startMonth: r.start_month,
    finishedOn: r.finished_on,
  }));

  const activeCounts = new Map<string, number>();
  for (const st of students) {
    if (st.status === "active") {
      activeCounts.set(
        st.classGroupId,
        (activeCounts.get(st.classGroupId) ?? 0) + 1
      );
    }
  }

  const assignedCounts = new Map<string, number>();
  const groups: MentorClassGroupSummary[] = (
    (groupsRes.data ?? []) as {
      id: string;
      name: string;
      program_id: string | null;
      mentor_id: string | null;
      whatsapp_group_url: string | null;
      is_active: boolean;
    }[]
  ).map((g) => {
    if (g.mentor_id) {
      assignedCounts.set(
        g.mentor_id,
        (assignedCounts.get(g.mentor_id) ?? 0) + 1
      );
    }
    return {
      id: g.id,
      name: g.name,
      programName: g.program_id
        ? (programMap.get(g.program_id) ?? "Program")
        : "Program",
      mentorId: g.mentor_id,
      mentorName: g.mentor_id
        ? (mentorNameById.get(g.mentor_id) ?? "Mentor")
        : "Belum ditetapkan",
      whatsappGroupUrl: g.whatsapp_group_url,
      isActive: g.is_active,
      activeStudentCount: activeCounts.get(g.id) ?? 0,
    };
  });

  const mentors: MonitorMentorRow[] = rawMentors.map((m) => ({
    id: m.id,
    fullName: m.full_name,
    email: m.email,
    isEnabled: m.is_enabled,
    assignedGroupCount: assignedCounts.get(m.id) ?? 0,
  }));

  const rawSessions = (sessionsRes.data ?? []) as Parameters<
    typeof buildSessionsAndJournals
  >[0]["rawSessions"];
  const sessionIds = rawSessions.map((s) => s.id);

  let rawJournals: Parameters<typeof buildSessionsAndJournals>[0]["rawJournals"] =
    [];
  let rawAttendance: Parameters<
    typeof buildSessionsAndJournals
  >[0]["rawAttendance"] = [];
  let rawRevisions: Parameters<
    typeof buildSessionsAndJournals
  >[0]["rawRevisions"] = [];

  if (sessionIds.length > 0) {
    const journalsRes = await supabase
      .from("session_journals")
      .select(
        "id, session_id, mentor_id, state, material, submaterial, indicator, obstacle, solution, note, teaching_hours, submitted_at, updated_at"
      )
      .in("session_id", sessionIds);
    rawJournals = (journalsRes.data ?? []) as typeof rawJournals;

    const journalIds = rawJournals.map((j) => j.id);
    if (journalIds.length > 0) {
      const [attRes, revRes] = await Promise.all([
        supabase
          .from("attendance_records")
          .select("journal_id, enrollment_id, status")
          .in("journal_id", journalIds),
        supabase
          .from("journal_revisions")
          .select("id, journal_id, reason, snapshot, changed_at")
          .in("journal_id", journalIds),
      ]);
      rawAttendance = (attRes.data ?? []) as typeof rawAttendance;
      rawRevisions = (revRes.data ?? []) as typeof rawRevisions;
    }
  }

  const groupById = new Map(groups.map((g) => [g.id, g]));
  const built = buildSessionsAndJournals({
    rawSessions,
    rawJournals,
    rawAttendance,
    rawRevisions,
    students,
    groupById,
    mentorNameById,
  });

  const overdueSessions = built.sessions.filter(
    (s) =>
      s.state === "scheduled" &&
      s.sessionDate <= today &&
      s.journal?.state !== "submitted"
  );

  const recapRecords: RecapJournalRecord[] = built.journals.map((j) => ({
    journalId: j.id,
    classGroupId: j.classGroupId,
    classGroupName: j.classGroupName,
    sessionDate: j.sessionDate,
    state: j.state,
    roster: j.roster,
    attendance: j.attendance,
  }));

  const recap = computeAttendanceRecap(
    recapRecords,
    selectedMonth,
    params.classGroupId && UUID_REGEX.test(params.classGroupId)
      ? params.classGroupId
      : ""
  );

  return {
    today,
    selectedMonth,
    mentors,
    groups,
    journals: built.journals.sort((a, b) =>
      b.sessionDate.localeCompare(a.sessionDate)
    ),
    overdueSessions,
    recap,
  };
}
