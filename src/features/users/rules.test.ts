import { describe, expect, it } from "vitest";
import { canToggleUserEnabled, createUserSchema, updateUserSchema } from "./rules";

describe("AUTH-5 user management rules", () => {
  it("accepts valid user creation input and normalizes email", () => {
    const res = createUserSchema.safeParse({
      fullName: "  Mentor Baru  ",
      email: "Mentor.Baru@Crygle.Local",
      password: "password123",
      role: "mentor",
    });

    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.fullName).toBe("Mentor Baru");
      expect(res.data.email).toBe("mentor.baru@crygle.local");
    }
  });

  it("rejects short password, invalid email, and invalid role", () => {
    expect(
      createUserSchema.safeParse({
        fullName: "A",
        email: "bad-email",
        password: "123",
        role: "student",
      }).success
    ).toBe(false);
  });

  it("validates updateUserSchema", () => {
    const res = updateUserSchema.safeParse({
      targetId: "10000000-0000-4000-8000-000000000003",
      fullName: "Mentor Updated",
      email: "mentor2@crygle.local",
      role: "mentor",
    });
    expect(res.success).toBe(true);
  });

  it("prevents founder from disabling their own account", () => {
    expect(canToggleUserEnabled("u1", "u1", false)).toEqual({
      allowed: false,
      reason: "Anda tidak dapat menonaktifkan akun Anda sendiri.",
    });
    expect(canToggleUserEnabled("u1", "u2", false)).toEqual({ allowed: true });
    expect(canToggleUserEnabled("u1", "u1", true)).toEqual({ allowed: true });
  });
});
