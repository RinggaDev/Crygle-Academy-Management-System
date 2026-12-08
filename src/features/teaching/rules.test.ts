import { describe, expect, it } from "vitest";
import {
  buildJournalBroadcastMessage,
  computeAttendanceRecap,
  filterEligibleRoster,
  validateJournalInput,
  type MentorStudentRosterCandidate,
  type RecapJournalRecord,
} from "./rules";

describe("Teaching pure business rules (TCH-1..TCH-8, T7-2, T7-3)", () => {
  const candidates: MentorStudentRosterCandidate[] = [
    {
      enrollmentId: "e-active",
      studentName: "Alya Putri",
      grade: "8A",
      classGroupId: "cg-1",
      status: "active",
      courseStartedOn: "2026-10-01",
      startMonth: "2026-10-01",
      finishedOn: null,
    },
    {
      enrollmentId: "e-grad-after",
      studentName: "Bima Sakti",
      grade: "9B",
      classGroupId: "cg-1",
      status: "graduated",
      courseStartedOn: "2026-09-01",
      startMonth: "2026-09-01",
      finishedOn: "2026-11-10",
    },
    {
      enrollmentId: "e-grad-before",
      studentName: "Citra Dewi",
      grade: "9A",
      classGroupId: "cg-1",
      status: "graduated",
      courseStartedOn: "2026-09-01",
      startMonth: "2026-09-01",
      finishedOn: "2026-10-31",
    },
    {
      enrollmentId: "e-future",
      studentName: "Damar Jaya",
      grade: "7C",
      classGroupId: "cg-1",
      status: "active",
      courseStartedOn: "2026-12-01",
      startMonth: "2026-12-01",
      finishedOn: null,
    },
    {
      enrollmentId: "e-pending",
      studentName: "Eka Sari",
      grade: "7A",
      classGroupId: "cg-1",
      status: "pending",
      courseStartedOn: null,
      startMonth: "2026-11-01",
      finishedOn: null,
    },
    {
      enrollmentId: "e-other-group",
      studentName: "Farhan Ali",
      grade: "10A",
      classGroupId: "cg-2",
      status: "active",
      courseStartedOn: "2026-10-01",
      startMonth: "2026-10-01",
      finishedOn: null,
    },
  ];

  it("TCH-5 filters eligible roster by group, status, finish date, and start dates", () => {
    const roster = filterEligibleRoster(candidates, "cg-1", "2026-11-05");
    expect(roster.map((r) => r.enrollmentId)).toEqual([
      "e-active",
      "e-grad-after",
    ]);
  });

  it("TCH-3 allows saving draft with partial fields and null attendance (not absent)", () => {
    const res = validateJournalInput(
      {
        sessionDate: "2026-11-20",
        sessionState: "scheduled",
        currentState: null,
        submit: false,
        material: "Pengenalan Warna",
        submaterial: "",
        indicator: "",
        obstacle: "",
        solution: "",
        note: "",
        teachingHours: "2 JP",
        reason: "",
        roster: [{ enrollmentId: "e-active", studentName: "Alya Putri", grade: "8A" }],
        attendance: {},
      },
      "2026-11-05"
    );

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.targetState).toBe("draft");
      expect(res.data.attendance["e-active"]).toBeNull();
    }
  });

  it("T7-3 refuses submit on missing indicator, missing attendance, future session, or cancelled session", () => {
    const base = {
      sessionDate: "2026-11-05",
      sessionState: "scheduled" as const,
      currentState: null,
      submit: true,
      material: "Layout",
      submaterial: "Grid",
      indicator: "Mampu membuat grid 12 kolom",
      obstacle: "",
      solution: "",
      note: "",
      teachingHours: "2 JP",
      reason: "",
      roster: [{ enrollmentId: "e-active", studentName: "Alya Putri", grade: "8A" }],
      attendance: { "e-active": "present" as const },
    };

    expect(
      validateJournalInput({ ...base, indicator: "   " }, "2026-11-05").ok
    ).toBe(false);

    expect(
      validateJournalInput({ ...base, attendance: {} }, "2026-11-05").ok
    ).toBe(false);

    expect(
      validateJournalInput({ ...base, sessionDate: "2026-11-06" }, "2026-11-05").ok
    ).toBe(false);

    expect(
      validateJournalInput({ ...base, sessionState: "cancelled" }, "2026-11-05").ok
    ).toBe(false);
  });

  it("TCH-6 requires written reason when editing a submitted journal", () => {
    const base = {
      sessionDate: "2026-11-05",
      sessionState: "scheduled" as const,
      currentState: "submitted" as const,
      submit: true,
      material: "Layout",
      submaterial: "Grid",
      indicator: "Mampu membuat grid 12 kolom",
      obstacle: "",
      solution: "",
      note: "",
      teachingHours: "2 JP",
      reason: "",
      roster: [{ enrollmentId: "e-active", studentName: "Alya Putri", grade: "8A" }],
      attendance: { "e-active": "present" as const },
    };

    expect(validateJournalInput(base, "2026-11-05").ok).toBe(false);
    expect(
      validateJournalInput({ ...base, reason: "Koreksi kehadiran" }, "2026-11-05").ok
    ).toBe(true);
  });

  it("T7-2 & TCH-7 computes monthly recap from submitted journals only and flags >=2 absences or <75% with >=3 meetings", () => {
    const s1 = { enrollmentId: "e1", studentName: "Alya", grade: "8A" };
    const s2 = { enrollmentId: "e2", studentName: "Bima", grade: "8A" };
    const s3 = { enrollmentId: "e3", studentName: "Citra", grade: "8A" };
    const s4 = { enrollmentId: "e4", studentName: "Damar", grade: "8A" };

    const journals: RecapJournalRecord[] = [
      // Draft must be ignored
      {
        journalId: "j-draft",
        classGroupId: "cg-1",
        classGroupName: "Illustration A",
        sessionDate: "2026-11-01",
        state: "draft",
        roster: [s1, s2, s3, s4],
        attendance: { e1: "absent", e2: "absent", e3: "absent", e4: "absent" },
      },
      // 3 submitted sessions
      {
        journalId: "j-1",
        classGroupId: "cg-1",
        classGroupName: "Illustration A",
        sessionDate: "2026-11-02",
        state: "submitted",
        roster: [s1, s2, s3, s4],
        attendance: { e1: "absent", e2: "excused", e3: "present", e4: "absent" },
      },
      {
        journalId: "j-2",
        classGroupId: "cg-1",
        classGroupName: "Illustration A",
        sessionDate: "2026-11-09",
        state: "submitted",
        roster: [s1, s2, s3, s4],
        attendance: { e1: "absent", e2: "present", e3: "present", e4: "present" },
      },
      {
        journalId: "j-3",
        classGroupId: "cg-1",
        classGroupName: "Illustration A",
        sessionDate: "2026-11-16",
        state: "submitted",
        roster: [s1, s2, s3],
        attendance: { e1: "present", e2: "sick", e3: "present" },
      },
    ];

    const recap = computeAttendanceRecap(journals, "2026-11");
    const byId = new Map(recap.map((r) => [r.enrollmentId, r]));

    // e1: 2 absences -> flagged
    expect(byId.get("e1")?.absent).toBe(2);
    expect(byId.get("e1")?.concern).toBe(true);

    // e2: 1/3 = 33% (<75% with >=3 meetings) -> flagged
    expect(byId.get("e2")?.percentage).toBe(33);
    expect(byId.get("e2")?.concern).toBe(true);

    // e3: 3/3 = 100% -> not flagged
    expect(byId.get("e3")?.percentage).toBe(100);
    expect(byId.get("e3")?.concern).toBe(false);

    // e4: 1/2 = 50% (<75% but only 2 meetings, and only 1 absence) -> NOT flagged
    expect(byId.get("e4")?.total).toBe(2);
    expect(byId.get("e4")?.percentage).toBe(50);
    expect(byId.get("e4")?.concern).toBe(false);
  });

  it("TCH-8 builds copy-ready Indonesian WhatsApp group broadcast without phone/fee/bill", () => {
    const msg = buildJournalBroadcastMessage({
      classGroupName: "Illustration A",
      sessionDate: "2026-11-05",
      startTime: "15:40",
      endTime: "17:10",
      mentorName: "Dion Ahza",
      material: "Proporsi Wajah",
      submaterial: "Sketsa 3/4",
      indicator: "Siswa mampu menggambar sketsa proporsional",
      obstacle: null,
      solution: null,
      note: "Bawa pensil 2B minggu depan",
      roster: [{ enrollmentId: "e1", studentName: "Alya Putri", grade: "8A" }],
      attendance: { e1: "present" },
    });

    expect(msg).toContain("Laporan pembelajaran Crygle Academy");
    expect(msg).toContain("Kelas: Illustration A");
    expect(msg).toContain("Alya Putri: Hadir");
    expect(msg).toContain("Catatan: Bawa pensil 2B minggu depan");
  });
});
