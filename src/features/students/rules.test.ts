import { describe, expect, it } from "vitest";
import {
  canTransitionEnrollmentStatus,
  countNeedsReviewEnrollments,
  formatEnrollmentDuration,
  getAllowedNextStatuses,
  hasDuplicateNameInClassGroup,
  hasEnrollmentParticipated,
  isEnrollmentNeedingReview,
  resolveDefaultFinishDate,
  validateNeedsReviewFixInput,
  validateStudentEnrollmentInput,
} from "./rules";

const GROUP_A = "30000000-0000-4000-8000-000000000001";
const GROUP_B = "30000000-0000-4000-8000-000000000002";
const PROGRAM_ILL = "20000000-0000-4000-8000-000000000001";

describe("students business rules", () => {
  describe("STU-2 required fields and WhatsApp validation", () => {
    it("STU-2 refuses missing student name, missing guardian, or invalid WhatsApp digits", () => {
      const noName = validateStudentEnrollmentInput(
        {
          fullName: "   ",
          guardianName: "Ibu Rina",
          phone: "08123456789",
          programId: PROGRAM_ILL,
          status: "pending",
          monthlyFee: 0,
          startMonth: "2026-12",
        },
        { today: "2026-12-07" }
      );
      expect(noName.ok).toBe(false);

      const noGuardian = validateStudentEnrollmentInput(
        {
          fullName: "Raka Pratama",
          guardianName: "",
          phone: "08123456789",
          programId: PROGRAM_ILL,
          status: "pending",
          monthlyFee: 0,
          startMonth: "2026-12",
        },
        { today: "2026-12-07" }
      );
      expect(noGuardian.ok).toBe(false);

      const shortPhone = validateStudentEnrollmentInput(
        {
          fullName: "Raka Pratama",
          guardianName: "Ibu Rina",
          phone: "0812-3456", // 8 digits
          programId: PROGRAM_ILL,
          status: "pending",
          monthlyFee: 0,
          startMonth: "2026-12",
        },
        { today: "2026-12-07" }
      );
      expect(shortPhone.ok).toBe(false);

      const longPhone = validateStudentEnrollmentInput(
        {
          fullName: "Raka Pratama",
          guardianName: "Ibu Rina",
          phone: "62812345678901234", // 17 digits
          programId: PROGRAM_ILL,
          status: "pending",
          monthlyFee: 0,
          startMonth: "2026-12",
        },
        { today: "2026-12-07" }
      );
      expect(longPhone.ok).toBe(false);
    });

    it("STU-2 cleans messy WhatsApp strings to 9-15 digits and defaults startMonth to current month", () => {
      const valid = validateStudentEnrollmentInput(
        {
          fullName: "  Raka Pratama ",
          guardianName: " Ibu Rina ",
          phone: "+62 812-3456-7890",
          grade: " SMP 8 ",
          programId: PROGRAM_ILL,
          status: "pending",
          monthlyFee: "0",
          startMonth: "",
        },
        { today: "2026-12-07" }
      );

      expect(valid.ok).toBe(true);
      if (valid.ok) {
        expect(valid.data.phone).toBe("6281234567890");
        expect(valid.data.startMonth).toBe("2026-12");
        expect(valid.data.startMonthDate).toBe("2026-12-01");
      }
    });
  });

  describe("STU-3 making an enrollment Aktif requires class group and fee > 0 (except unreviewed import)", () => {
    it("STU-3 refuses manual Aktif when class group is missing or fee is 0, negative, float, or > 1.000.000.000", () => {
      const noGroup = validateStudentEnrollmentInput(
        {
          fullName: "Dina Putri",
          guardianName: "Pak Tono",
          phone: "08123456789",
          programId: PROGRAM_ILL,
          classGroupId: "",
          monthlyFee: 400000,
          startMonth: "2026-12",
          status: "active",
        },
        { today: "2026-12-07" }
      );
      expect(noGroup.ok).toBe(false);

      const zeroFee = validateStudentEnrollmentInput(
        {
          fullName: "Dina Putri",
          guardianName: "Pak Tono",
          phone: "08123456789",
          programId: PROGRAM_ILL,
          classGroupId: GROUP_A,
          monthlyFee: 0,
          startMonth: "2026-12",
          status: "active",
        },
        { today: "2026-12-07" }
      );
      expect(zeroFee.ok).toBe(false);

      const floatFee = validateStudentEnrollmentInput(
        {
          fullName: "Dina Putri",
          guardianName: "Pak Tono",
          phone: "08123456789",
          programId: PROGRAM_ILL,
          classGroupId: GROUP_A,
          monthlyFee: 350000.5,
          startMonth: "2026-12",
          status: "active",
        },
        { today: "2026-12-07" }
      );
      expect(floatFee.ok).toBe(false);

      const tooLargeFee = validateStudentEnrollmentInput(
        {
          fullName: "Dina Putri",
          guardianName: "Pak Tono",
          phone: "08123456789",
          programId: PROGRAM_ILL,
          classGroupId: GROUP_A,
          monthlyFee: 1_000_000_001,
          startMonth: "2026-12",
          status: "active",
        },
        { today: "2026-12-07" }
      );
      expect(tooLargeFee.ok).toBe(false);
    });

    it("STU-3 allows editing guardian/contact on an unreviewed imported active student, but refuses clearing once reviewed", () => {
      const unreviewedImportEdit = validateStudentEnrollmentInput(
        {
          fullName: "Farhan Hidayat",
          guardianName: "Ibu Dewi",
          phone: "08123456789",
          programId: PROGRAM_ILL,
          classGroupId: null,
          monthlyFee: 0,
          startMonth: "2026-09",
          status: "active",
        },
        {
          today: "2026-12-07",
          existing: {
            enrollmentId: "60000000-0000-4000-8000-000000000008",
            source: "import",
            status: "active",
            monthlyFee: 0,
            classGroupId: null,
            finishedOn: null,
          },
        }
      );
      expect(unreviewedImportEdit.ok).toBe(true);

      const reviewedImportCleared = validateStudentEnrollmentInput(
        {
          fullName: "Farhan Hidayat",
          guardianName: "Ibu Dewi",
          phone: "08123456789",
          programId: PROGRAM_ILL,
          classGroupId: GROUP_A,
          monthlyFee: 0,
          startMonth: "2026-09",
          status: "active",
        },
        {
          today: "2026-12-07",
          existing: {
            enrollmentId: "60000000-0000-4000-8000-000000000008",
            source: "import",
            status: "active",
            monthlyFee: 450000,
            classGroupId: GROUP_A,
            finishedOn: null,
          },
        }
      );
      expect(reviewedImportCleared.ok).toBe(false);
    });
  });

  describe("STU-4 making an enrollment Lulus requires class group and finish date", () => {
    it("STU-4 refuses Lulus without class group or finish date, and accepts when both are provided", () => {
      const missingClass = validateStudentEnrollmentInput(
        {
          fullName: "Gita Maharani",
          guardianName: "Pak Agus",
          phone: "08123456789",
          programId: PROGRAM_ILL,
          classGroupId: null,
          monthlyFee: 400000,
          startMonth: "2026-04",
          status: "graduated",
          finishedOn: "2026-10-30",
        },
        { today: "2026-12-07" }
      );
      expect(missingClass.ok).toBe(false);

      const missingFinish = validateStudentEnrollmentInput(
        {
          fullName: "Gita Maharani",
          guardianName: "Pak Agus",
          phone: "08123456789",
          programId: PROGRAM_ILL,
          classGroupId: GROUP_A,
          monthlyFee: 400000,
          startMonth: "2026-04",
          status: "graduated",
          finishedOn: "",
        },
        { today: "2026-12-07" }
      );
      expect(missingFinish.ok).toBe(false);

      const validGraduated = validateStudentEnrollmentInput(
        {
          fullName: "Gita Maharani",
          guardianName: "Pak Agus",
          phone: "08123456789",
          programId: PROGRAM_ILL,
          classGroupId: GROUP_A,
          monthlyFee: 400000,
          startMonth: "2026-04",
          status: "graduated",
          registeredOn: "2026-03-20",
          courseStartedOn: "2026-04-02",
          finishedOn: "2026-10-30",
        },
        { today: "2026-12-07" }
      );
      expect(validGraduated.ok).toBe(true);
    });
  });

  describe("STU-5 duplicate student name in class group", () => {
    it("STU-5 refuses same normalized name in the same class group and accepts same name in another class group", () => {
      const roster = [
        {
          enrollmentId: "e-1",
          fullName: "Alya Kusuma",
          classGroupId: GROUP_A,
        },
      ];

      expect(
        hasDuplicateNameInClassGroup(
          { fullName: "  alya   kusuma ", classGroupId: GROUP_A },
          roster
        )
      ).toBe(true);

      expect(
        hasDuplicateNameInClassGroup(
          { fullName: "Alya Kusuma", classGroupId: GROUP_B },
          roster
        )
      ).toBe(false);

      // Editing the same enrollment keeps its own slot without false positive
      expect(
        hasDuplicateNameInClassGroup(
          {
            enrollmentId: "e-1",
            fullName: "Alya Kusuma",
            classGroupId: GROUP_A,
          },
          roster
        )
      ).toBe(false);
    });
  });

  describe("STU-6 & 03-rules-and-roles status transitions and finish date defaults", () => {
    it("STU-6 allows only valid transitions on edits and defaults finish date to today on Reject, Lulus, and Nonaktif", () => {
      expect(canTransitionEnrollmentStatus("pending", "active")).toBe(true);
      expect(canTransitionEnrollmentStatus("pending", "rejected")).toBe(true);
      expect(canTransitionEnrollmentStatus("pending", "graduated")).toBe(false);
      expect(canTransitionEnrollmentStatus("active", "graduated")).toBe(true);
      expect(canTransitionEnrollmentStatus("active", "stopped")).toBe(true);
      expect(canTransitionEnrollmentStatus("active", "pending")).toBe(false);
      expect(canTransitionEnrollmentStatus("stopped", "active")).toBe(false);
      expect(canTransitionEnrollmentStatus("graduated", "active")).toBe(false);

      expect(getAllowedNextStatuses("pending")).toEqual([
        "pending",
        "active",
        "rejected",
      ]);
      expect(getAllowedNextStatuses("active")).toEqual([
        "active",
        "graduated",
        "stopped",
      ]);
      expect(getAllowedNextStatuses("stopped")).toEqual(["stopped"]);

      expect(
        resolveDefaultFinishDate({
          previousStatus: "pending",
          nextStatus: "rejected",
          previousFinishedOn: null,
          today: "2026-12-07",
        })
      ).toBe("2026-12-07");

      expect(
        resolveDefaultFinishDate({
          previousStatus: "active",
          nextStatus: "graduated",
          previousFinishedOn: null,
          today: "2026-12-07",
        })
      ).toBe("2026-12-07");

      expect(
        resolveDefaultFinishDate({
          previousStatus: "active",
          nextStatus: "stopped",
          previousFinishedOn: null,
          today: "2026-12-07",
        })
      ).toBe("2026-12-07");
    });
  });

  describe("STU-7 needs review detection and resolution", () => {
    it("STU-7 flags active enrollments with fee 0 or null class group and clears when both are filled", () => {
      expect(
        isEnrollmentNeedingReview({
          status: "active",
          monthlyFee: 0,
          classGroupId: null,
        })
      ).toBe(true);

      expect(
        isEnrollmentNeedingReview({
          status: "active",
          monthlyFee: 0,
          classGroupId: GROUP_A,
        })
      ).toBe(true);

      expect(
        isEnrollmentNeedingReview({
          status: "active",
          monthlyFee: 400000,
          classGroupId: null,
        })
      ).toBe(true);

      expect(
        isEnrollmentNeedingReview({
          status: "active",
          monthlyFee: 400000,
          classGroupId: GROUP_A,
        })
      ).toBe(false);

      expect(
        isEnrollmentNeedingReview({
          status: "graduated",
          monthlyFee: 0,
          classGroupId: null,
        })
      ).toBe(false);

      expect(
        countNeedsReviewEnrollments([
          { status: "active", monthlyFee: 0, classGroupId: GROUP_A },
          { status: "active", monthlyFee: 350000, classGroupId: null },
          { status: "active", monthlyFee: 350000, classGroupId: GROUP_A },
          { status: "graduated", monthlyFee: 0, classGroupId: null },
        ])
      ).toBe(2);

      const badFix = validateNeedsReviewFixInput({
        enrollmentId: "60000000-0000-4000-8000-000000000008",
        classGroupId: GROUP_A,
        monthlyFee: 0,
      });
      expect(badFix.ok).toBe(false);

      const goodFix = validateNeedsReviewFixInput({
        enrollmentId: "60000000-0000-4000-8000-000000000008",
        classGroupId: GROUP_A,
        monthlyFee: "450000",
      });
      expect(goodFix.ok).toBe(true);
    });
  });

  describe("STU-8 date order validation", () => {
    it("STU-8 refuses course_started_on < registered_on, finished_on < course_started_on, finished_on < registered_on, and invalid calendar dates", () => {
      const startBeforeReg = validateStudentEnrollmentInput(
        {
          fullName: "Siswa Tanggal",
          guardianName: "Wali",
          phone: "08123456789",
          programId: PROGRAM_ILL,
          classGroupId: GROUP_A,
          monthlyFee: 400000,
          startMonth: "2026-10",
          status: "active",
          registeredOn: "2026-10-10",
          courseStartedOn: "2026-10-05",
        },
        { today: "2026-12-07" }
      );
      expect(startBeforeReg.ok).toBe(false);
      if (!startBeforeReg.ok) {
        expect(startBeforeReg.error).toMatch(/mendahului tanggal pendaftaran/i);
      }

      const finishBeforeStart = validateStudentEnrollmentInput(
        {
          fullName: "Siswa Tanggal",
          guardianName: "Wali",
          phone: "08123456789",
          programId: PROGRAM_ILL,
          classGroupId: GROUP_A,
          monthlyFee: 400000,
          startMonth: "2026-10",
          status: "graduated",
          registeredOn: "2026-10-01",
          courseStartedOn: "2026-10-10",
          finishedOn: "2026-10-08",
        },
        { today: "2026-12-07" }
      );
      expect(finishBeforeStart.ok).toBe(false);
      if (!finishBeforeStart.ok) {
        expect(finishBeforeStart.error).toMatch(/mendahului tanggal mulai kelas/i);
      }

      const finishBeforeReg = validateStudentEnrollmentInput(
        {
          fullName: "Siswa Tanggal",
          guardianName: "Wali",
          phone: "08123456789",
          programId: PROGRAM_ILL,
          status: "rejected",
          monthlyFee: 0,
          startMonth: "2026-10",
          registeredOn: "2026-10-10",
          finishedOn: "2026-10-05",
        },
        { today: "2026-12-07" }
      );
      expect(finishBeforeReg.ok).toBe(false);
      if (!finishBeforeReg.ok) {
        expect(finishBeforeReg.error).toMatch(/mendahului tanggal pendaftaran/i);
      }

      const invalidCalendarDay = validateStudentEnrollmentInput(
        {
          fullName: "Siswa Tanggal",
          guardianName: "Wali",
          phone: "08123456789",
          programId: PROGRAM_ILL,
          status: "pending",
          monthlyFee: 0,
          startMonth: "2026-02",
          registeredOn: "2026-02-30",
        },
        { today: "2026-12-07" }
      );
      expect(invalidCalendarDay.ok).toBe(false);
    });
  });

  describe("STU-9 duration text rules for every case in SPEC section 2", () => {
    it("STU-9 returns 'Belum mengikuti kelas' for Menunggu or Reject with no participation", () => {
      expect(
        formatEnrollmentDuration(
          {
            status: "pending",
            startMonth: "2026-12",
            courseStartedOn: null,
            finishedOn: null,
            hasParticipated: false,
          },
          "2026-12-07"
        )
      ).toBe("Belum mengikuti kelas");

      expect(
        formatEnrollmentDuration(
          {
            status: "rejected",
            startMonth: "2026-10",
            courseStartedOn: null,
            finishedOn: "2026-10-02",
            hasParticipated: false,
          },
          "2026-12-07"
        )
      ).toBe("Belum mengikuti kelas");

      expect(hasEnrollmentParticipated(["pending", "rejected"])).toBe(false);
      expect(hasEnrollmentParticipated(["pending", "active", "stopped"])).toBe(
        true
      );
    });

    it("STU-9 calculates full months and remaining days when courseStartedOn is set (to finishedOn or today)", () => {
      expect(
        formatEnrollmentDuration(
          {
            status: "graduated",
            startMonth: "2026-07",
            courseStartedOn: "2026-07-01",
            finishedOn: "2026-10-15",
            hasParticipated: true,
          },
          "2028-01-01"
        )
      ).toBe("3 bulan 14 hari");

      expect(
        formatEnrollmentDuration(
          {
            status: "active",
            startMonth: "2026-10",
            courseStartedOn: "2026-10-04",
            finishedOn: null,
            hasParticipated: true,
          },
          "2026-11-04"
        )
      ).toBe("1 bulan");

      // Leap-year month-end clamping (Jan 31 -> Feb 29 = 1 bulan)
      expect(
        formatEnrollmentDuration(
          {
            status: "graduated",
            startMonth: "2024-01",
            courseStartedOn: "2024-01-31",
            finishedOn: "2024-02-29",
            hasParticipated: true,
          },
          "2026-12-07"
        )
      ).toBe("1 bulan");
    });

    it("STU-9 counts inclusive calendar months from startMonth when courseStartedOn is not set", () => {
      expect(
        formatEnrollmentDuration(
          {
            status: "graduated",
            startMonth: "2026-07",
            courseStartedOn: null,
            finishedOn: "2026-10-15",
            hasParticipated: true,
          },
          "2026-12-07"
        )
      ).toBe("4 bulan kalender (berdasarkan bulan mulai)");

      expect(
        formatEnrollmentDuration(
          {
            status: "active",
            startMonth: "2026-10-01",
            courseStartedOn: null,
            finishedOn: null,
            hasParticipated: true,
          },
          "2026-12-07"
        )
      ).toBe("3 bulan kalender (berdasarkan bulan mulai)");
    });

    it("STU-9 returns 'Tanggal selesai belum diisi' when finish date is missing for a stopped status", () => {
      expect(
        formatEnrollmentDuration(
          {
            status: "stopped",
            startMonth: "2026-07",
            courseStartedOn: null,
            finishedOn: null,
            hasParticipated: true,
          },
          "2026-12-07"
        )
      ).toBe("Tanggal selesai belum diisi");

      expect(
        formatEnrollmentDuration(
          {
            status: "graduated",
            startMonth: "2026-07",
            courseStartedOn: null,
            finishedOn: null,
            hasParticipated: true,
          },
          "2026-12-07"
        )
      ).toBe("Tanggal selesai belum diisi");
    });

    it("STU-9 returns error text when finish date is before start date", () => {
      expect(
        formatEnrollmentDuration(
          {
            status: "stopped",
            startMonth: "2026-07",
            courseStartedOn: "2026-07-15",
            finishedOn: "2026-07-10",
            hasParticipated: true,
          },
          "2026-12-07"
        )
      ).toBe("Tanggal selesai mendahului tanggal mulai");

      expect(
        formatEnrollmentDuration(
          {
            status: "stopped",
            startMonth: "2026-07",
            courseStartedOn: null,
            finishedOn: "2026-06-30",
            hasParticipated: true,
          },
          "2026-12-07"
        )
      ).toBe("Tanggal selesai mendahului tanggal mulai");
    });
  });
});
