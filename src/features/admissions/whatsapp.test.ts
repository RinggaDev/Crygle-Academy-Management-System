import { describe, expect, it } from "vitest";
import {
  buildApprovedRegistrationWhatsappUrl,
  buildCourseTechnicalOverviewMessage,
  isApprovedRegistrationReadyForWhatsapp,
} from "./whatsapp";

describe("T13-2 Approved registration wa.me technical overview", () => {
  it("T13-2 shows wa.me only for active approved enrollments with class group, fee > 0, and start month", () => {
    expect(
      isApprovedRegistrationReadyForWhatsapp({
        status: "pending",
        enrollment: null,
      })
    ).toBe(false);

    expect(
      isApprovedRegistrationReadyForWhatsapp({
        status: "rejected",
        enrollment: {
          classGroupId: null,
          classGroupName: null,
          monthlyFee: 0,
          startMonth: "2026-12-01",
        },
      })
    ).toBe(false);

    expect(
      isApprovedRegistrationReadyForWhatsapp({
        status: "active",
        enrollment: {
          classGroupId: "grp-1",
          classGroupName: null,
          monthlyFee: 350000,
          startMonth: "2026-12-01",
        },
      })
    ).toBe(false);

    expect(
      isApprovedRegistrationReadyForWhatsapp({
        status: "active",
        enrollment: {
          classGroupId: "grp-1",
          classGroupName: "Web Sabtu",
          monthlyFee: 350000,
          startMonth: "2026-12-01",
        },
      })
    ).toBe(true);
  });

  it("T13-2 normalizes guardian phone and includes fee, start date, and device requirements in Indonesian", () => {
    const input = {
      guardianName: "Ibu Rina",
      studentName: "Budi Santoso",
      phone: "0812-3456-7890",
      programName: "Web Programming",
      classGroupName: "Web Sabtu",
      monthlyFee: 350000,
      startMonth: "2026-12-01",
    };

    const message = buildCourseTechnicalOverviewMessage(input);
    expect(message).toContain("Course Technical Overview");
    expect(message).toContain("350.000");
    expect(message).toContain("Desember 2026");
    expect(message).toContain("Laptop/PC");

    const url = buildApprovedRegistrationWhatsappUrl(input);
    expect(url.startsWith("https://wa.me/6281234567890?text=")).toBe(true);
  });
});
