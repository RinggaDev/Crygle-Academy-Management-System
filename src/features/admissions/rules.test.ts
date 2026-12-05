import { describe, expect, it } from "vitest";
import {
  buildDedupeKey,
  cleanPhone,
  decideRateLimit,
  defaultStartMonthFromTimestamp,
  extractClientIp,
  hashIpAddress,
  isSameStudent,
  isValidApprovalFee,
  isValidPhone,
  normalizeText,
  validateApprovalInput,
  validateClassGroupInput,
  validatePublicRegistration,
} from "./rules";

describe("Admissions pure business rules", () => {
  it("ADM-1 accepts a valid public registration with optional fields omitted or filled", () => {
    const minimal = validatePublicRegistration({
      studentName: "Rafi Pratama",
      guardianName: "Sinta Pratama",
      phone: "0812-3456-7890",
      program: "Illustration",
      consentGiven: true,
    });

    expect(minimal.ok).toBe(true);
    if (minimal.ok) {
      expect(minimal.data.phone).toBe("081234567890");
      expect(minimal.data.grade).toBeNull();
      expect(minimal.data.mode).toBeNull();
      expect(minimal.data.email).toBeNull();
      expect(minimal.data.reason).toBeNull();
      expect(minimal.data.consentGiven).toBe(true);
      expect(minimal.data.dedupeKey).toMatch(/^[0-9a-f]{64}$/);
    }

    const full = validatePublicRegistration({
      studentName: "Nadia Putri",
      guardianName: "Bambang Putri",
      phone: "+62 813 0000 9999",
      program: "Web Programming",
      grade: "SMA 10",
      mode: "Online",
      email: "Wali.Nadia@Example.invalid",
      reason: "Ingin membuat portofolio web",
      consentGiven: "on",
    });

    expect(full.ok).toBe(true);
    if (full.ok) {
      expect(full.data.phone).toBe("6281300009999");
      expect(full.data.mode).toBe("online");
      expect(full.data.email).toBe("wali.nadia@example.invalid");
    }
  });

  it("ADM-2 rejects missing required fields, invalid phone length, unknown program, and missing consent", () => {
    const noConsent = validatePublicRegistration({
      studentName: "Rafi Pratama",
      guardianName: "Sinta Pratama",
      phone: "081234567890",
      program: "Illustration",
      consentGiven: false,
    });
    expect(noConsent.ok).toBe(false);
    if (!noConsent.ok) {
      expect(noConsent.fieldErrors.consentGiven).toBeTruthy();
    }

    const missingFields = validatePublicRegistration({
      studentName: "   ",
      guardianName: "",
      phone: "0812-34", // only 6 digits
      program: "Unknown Program",
      consentGiven: true,
    });
    expect(missingFields.ok).toBe(false);
    if (!missingFields.ok) {
      expect(missingFields.fieldErrors.studentName).toBeTruthy();
      expect(missingFields.fieldErrors.guardianName).toBeTruthy();
      expect(missingFields.fieldErrors.phone).toBeTruthy();
      expect(missingFields.fieldErrors.program).toBeTruthy();
    }

    expect(isValidPhone(cleanPhone("08123456"))).toBe(false); // 8 digits
    expect(isValidPhone(cleanPhone("081234567"))).toBe(true); // 9 digits
    expect(isValidPhone(cleanPhone("081234567890123"))).toBe(true); // 15 digits
    expect(isValidPhone(cleanPhone("0812345678901234"))).toBe(false); // 16 digits
  });

  it("ADM-3 same registration sent twice produces the exact same dedupe key after normalization", () => {
    const first = buildDedupeKey({
      studentName: "  Alya   Kusuma ",
      phone: "0812-0000-0101",
      program: "UI/UX Design",
    });
    const second = buildDedupeKey({
      studentName: "alya kusuma",
      phone: "0812 0000 0101",
      program: "ui/ux design",
    });
    const differentProgram = buildDedupeKey({
      studentName: "alya kusuma",
      phone: "081200000101",
      program: "3D Design",
    });

    expect(first).toBe(second);
    expect(first).not.toBe(differentProgram);
    expect(normalizeText("  Álya\u00A0  Kusuma  ")).toBe("álya kusuma");
  });

  it("ADM-4 hashes IP with REGISTRATION_IP_SALT and refuses the 11th submission within an hour", () => {
    const rawIp = "203.0.113.42";
    const hashA = hashIpAddress(rawIp, "test-secret-salt-1");
    const hashB = hashIpAddress(" 203.0.113.42 ", "test-secret-salt-1");
    const hashDifferentSalt = hashIpAddress(rawIp, "test-secret-salt-2");

    expect(hashA).toBe(hashB);
    expect(hashA).not.toBe(hashDifferentSalt);
    expect(hashA).not.toContain(rawIp);
    expect(() => hashIpAddress(rawIp, "   ")).toThrow();

    // 1st through 10th submission (0..9 prior attempts in the last hour) allowed
    for (let priorAttempts = 0; priorAttempts <= 9; priorAttempts++) {
      expect(decideRateLimit(priorAttempts).allowed).toBe(true);
    }

    // 11th submission (10 prior attempts in the last hour) refused
    expect(decideRateLimit(10)).toEqual({ allowed: false, remaining: 0 });
    expect(decideRateLimit(15).allowed).toBe(false);

    const fakeHeaders = new Headers({
      "x-forwarded-for": "198.51.100.7, 10.0.0.1",
    });
    expect(extractClientIp(fakeHeaders)).toBe("198.51.100.7");
  });

  it("ADM-5 matches same student by normalized name + phone (never phone alone) and resolves Asia/Jakarta start month", () => {
    expect(
      isSameStudent(
        { fullName: "Alya Kusuma", phone: "0812-0000-0101" },
        { fullName: "  alya   kusuma ", phone: "081200000101" }
      )
    ).toBe(true);

    // Siblings sharing guardian phone must NOT match as the same student
    expect(
      isSameStudent(
        { fullName: "Alya Kusuma", phone: "081200000101" },
        { fullName: "Bima Kusuma", phone: "081200000101" }
      )
    ).toBe(false);

    // 23:30 UTC on the last day of October is November 1st 06:30 WIB (Asia/Jakarta)
    expect(defaultStartMonthFromTimestamp("2026-10-31T23:30:00Z")).toBe(
      "2026-11"
    );
  });

  it("ADM-6 blocks approval when fee is missing, 0, negative, float, above 1.000.000.000, or class group is missing", () => {
    const validRegId = "50000000-0000-4000-8000-000000000002";
    const validGroupId = "30000000-0000-4000-8000-000000000001";

    expect(isValidApprovalFee(0)).toBe(false);
    expect(isValidApprovalFee(-100_000)).toBe(false);
    expect(isValidApprovalFee(350_000.5)).toBe(false);
    expect(isValidApprovalFee(1_000_000_001)).toBe(false);
    expect(isValidApprovalFee(350_000)).toBe(true);
    expect(isValidApprovalFee(1_000_000_000)).toBe(true);

    expect(
      validateApprovalInput({
        registrationId: validRegId,
        classGroupId: "",
        monthlyFee: 350000,
        startMonth: "2026-12",
      }).ok
    ).toBe(false);

    expect(
      validateApprovalInput({
        registrationId: validRegId,
        classGroupId: validGroupId,
        monthlyFee: 0,
        startMonth: "2026-12",
      }).ok
    ).toBe(false);

    expect(
      validateApprovalInput({
        registrationId: validRegId,
        classGroupId: validGroupId,
        monthlyFee: "",
        startMonth: "2026-12",
      }).ok
    ).toBe(false);

    const valid = validateApprovalInput({
      registrationId: validRegId,
      classGroupId: validGroupId,
      monthlyFee: "350000",
      startMonth: "2026-12",
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.monthlyFee).toBe(350000);
      expect(valid.data.startMonthDate).toBe("2026-12-01");
    }
  });

  it("validates minimal class group creation input and WhatsApp invite URL", () => {
    const programId = "20000000-0000-4000-8000-000000000001";
    const mentorId = "10000000-0000-4000-8000-000000000003";

    expect(
      validateClassGroupInput({
        name: "Illustration Kids Sabtu",
        programId,
        mentorId,
        whatsappGroupUrl: "",
      })
    ).toEqual({
      ok: true,
      data: {
        name: "Illustration Kids Sabtu",
        programId,
        mentorId,
        whatsappGroupUrl: null,
      },
    });

    expect(
      validateClassGroupInput({
        name: "Illustration Kids Sabtu",
        programId,
        mentorId,
        whatsappGroupUrl: "https://wa.me/628123456789",
      }).ok
    ).toBe(false);

    expect(
      validateClassGroupInput({
        name: "Illustration Kids Sabtu",
        programId,
        mentorId,
        whatsappGroupUrl: "https://chat.whatsapp.com/InviteCode_123",
      }).ok
    ).toBe(true);
  });
});
