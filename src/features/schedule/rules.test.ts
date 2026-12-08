import { describe, expect, it } from "vitest";
import {
  generateRecurringDates,
  isIdenticalScheduledSession,
  jakartaMonthFromTimestamp,
  normalizeScheduleName,
  parseHolidayExclusions,
  sessionsOverlap,
  validateClassGroupFormInput,
  validateGenerateSessionsInput,
  validateRescheduleSessionInput,
} from "./rules";

const GROUP_A = "c6000000-0000-4000-8000-000000000001";
const GROUP_B = "c6000000-0000-4000-8000-000000000002";
const PROGRAM_ILL = "20000000-0000-4000-8000-000000000001";
const MENTOR_A = "e6000000-0000-4000-8000-000000000003";
const SESSION_1 = "a6000000-0000-4000-8000-000000000001";

describe("schedule business rules (SCH-1..SCH-6, T6-1, T6-2)", () => {
  it("SCH-2 generates recurring dates for month & weekdays while skipping holiday dates", () => {
    const parsedHolidays = parseHolidayExclusions("2026-12-12, 2026-12-26");
    expect(parsedHolidays.ok).toBe(true);
    if (!parsedHolidays.ok) return;

    // Saturdays (6) in Dec 2026: 5, 12, 19, 26 -> skip 12 & 26 -> 5, 19
    const dates = generateRecurringDates({
      month: "2026-12",
      weekdays: [6],
      exclusions: parsedHolidays.dates,
    });
    expect(dates).toEqual(["2026-12-05", "2026-12-19"]);

    const badHoliday = parseHolidayExclusions("2026-02-30");
    expect(badHoliday.ok).toBe(false);
  });

  it("T6-2 / SCH-4 enforces normalized class-name overlap, allows different names, touching times, and cancelled sessions", () => {
    expect(normalizeScheduleName("  KELAS   Coding ")).toBe("kelas coding");

    // Same normalized name overlapping on same date -> conflict
    expect(
      sessionsOverlap(
        {
          classGroupId: GROUP_A,
          className: "  Design   Weekend ",
          sessionDate: "2026-12-05",
          startTime: "15:40",
          endTime: "17:10",
        },
        {
          classGroupId: GROUP_B,
          className: "design weekend",
          sessionDate: "2026-12-05",
          startTime: "16:00",
          endTime: "17:30",
        }
      )
    ).toBe(true);

    // Different class names at exact same time -> allowed
    expect(
      sessionsOverlap(
        {
          classGroupId: GROUP_A,
          className: "Design Weekend",
          sessionDate: "2026-12-05",
          startTime: "15:40",
          endTime: "17:10",
        },
        {
          classGroupId: GROUP_B,
          className: "Coding Weekend",
          sessionDate: "2026-12-05",
          startTime: "15:40",
          endTime: "17:10",
        }
      )
    ).toBe(false);

    // Touching endpoints (end == start) -> allowed
    expect(
      sessionsOverlap(
        {
          classGroupId: GROUP_A,
          className: "Design Weekend",
          sessionDate: "2026-12-05",
          startTime: "15:40",
          endTime: "17:10",
        },
        {
          classGroupId: GROUP_A,
          className: "Design Weekend",
          sessionDate: "2026-12-05",
          startTime: "17:10",
          endTime: "18:30",
        }
      )
    ).toBe(false);

    // Cancelled session does not conflict
    expect(
      sessionsOverlap(
        {
          classGroupId: GROUP_A,
          className: "Design Weekend",
          sessionDate: "2026-12-05",
          startTime: "15:40",
          endTime: "17:10",
          state: "cancelled",
        },
        {
          classGroupId: GROUP_A,
          className: "Design Weekend",
          sessionDate: "2026-12-05",
          startTime: "15:40",
          endTime: "17:10",
          state: "scheduled",
        }
      )
    ).toBe(false);

    // T6-1 identical session check
    expect(
      isIdenticalScheduledSession(
        {
          classGroupId: GROUP_A,
          className: "Design Weekend",
          sessionDate: "2026-12-05",
          startTime: "15:40:00",
          endTime: "17:10:00",
          state: "scheduled",
        },
        {
          classGroupId: GROUP_A,
          className: "Design Weekend",
          sessionDate: "2026-12-05",
          startTime: "15:40",
          endTime: "17:10",
          state: "scheduled",
        }
      )
    ).toBe(true);
  });

  it("handles Asia/Jakarta month boundary (23:30 UTC on last day of month -> next month WIB)", () => {
    expect(jakartaMonthFromTimestamp("2026-11-30T23:30:00Z")).toBe("2026-12");
  });

  it("SCH-1 / SCH-2 / SCH-6 validates class group, recurring generator, and reschedule inputs", () => {
    expect(
      validateClassGroupFormInput({
        name: "UI/UX Malam",
        programId: PROGRAM_ILL,
        mentorId: MENTOR_A,
        whatsappGroupUrl: "https://evil.example/abc",
      }).ok
    ).toBe(false);

    expect(
      validateClassGroupFormInput({
        id: GROUP_A,
        name: "UI/UX Malam",
        programId: PROGRAM_ILL,
        mentorId: MENTOR_A,
        whatsappGroupUrl: "https://chat.whatsapp.com/ValidCode123",
        isActive: true,
      }).ok
    ).toBe(true);

    expect(
      validateGenerateSessionsInput({
        classGroupId: GROUP_A,
        month: "2026-12",
        weekdays: [6],
        startTime: "17:00",
        endTime: "16:00",
        mode: "offline",
      }).ok
    ).toBe(false);

    const genValid = validateGenerateSessionsInput({
      classGroupId: GROUP_A,
      month: "2026-12",
      weekdays: [6],
      startTime: "15:40",
      endTime: "17:10",
      mentorId: MENTOR_A,
      mode: "online",
      room: "Zoom Room 1",
      exclusions: "2026-12-26",
    });
    expect(genValid.ok).toBe(true);
    if (genValid.ok) {
      expect(genValid.data.dates).toEqual([
        "2026-12-05",
        "2026-12-12",
        "2026-12-19",
      ]);
    }

    expect(
      validateRescheduleSessionInput({
        sessionId: SESSION_1,
        sessionDate: "2026-12-20",
        startTime: "10:00",
        endTime: "11:30",
        mentorId: MENTOR_A,
        mode: "offline",
        room: "Lab A",
      }).ok
    ).toBe(true);
  });
});
