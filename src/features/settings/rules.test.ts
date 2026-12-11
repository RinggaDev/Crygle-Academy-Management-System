import { describe, expect, it } from "vitest";
import {
  createProgramSchema,
  normalizeProgramKey,
  updateAppSettingsSchema,
} from "./rules";

describe("T13-3 Settings validation rules", () => {
  it("validates program name and normalizes duplicate keys case-insensitively", () => {
    expect(createProgramSchema.safeParse({ name: " " }).success).toBe(false);
    expect(createProgramSchema.safeParse({ name: "Motion Graphics" }).success).toBe(
      true
    );
    expect(normalizeProgramKey("  UI/UX   Design ")).toBe("ui/ux design");
    expect(normalizeProgramKey("ui/ux design")).toBe("ui/ux design");
  });

  it("validates app_settings fields and allows optional blanks", () => {
    expect(
      updateAppSettingsSchema.safeParse({
        courseName: "",
      }).success
    ).toBe(false);

    expect(
      updateAppSettingsSchema.safeParse({
        courseName: "Crygle Academy",
        email: "not-an-email",
      }).success
    ).toBe(false);

    const valid = updateAppSettingsSchema.safeParse({
      courseName: "Crygle Academy",
      address: "Jl. Merdeka No. 1",
      bank: "BCA 123456",
      phone: "081234567890",
      email: "halo@crygle.example",
      founderName: "Pak Dimas",
      founderRole: "Founder",
    });
    expect(valid.success).toBe(true);
  });
});
