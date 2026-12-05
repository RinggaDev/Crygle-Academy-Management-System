import { describe, expect, it } from "vitest";
import {
  ALL_ACTIONS,
  ALL_ROLES,
  can,
  type PermissionAction,
  type UserRole,
} from "./permissions";

describe("AUTH-7 permission matrix (03-rules-and-roles.md)", () => {
  const expected: Record<PermissionAction, Record<UserRole, boolean>> = {
    "admissions:approve": { founder: true, admin: true, mentor: false },
    "students:write": { founder: true, admin: true, mentor: false },
    "students:import": { founder: true, admin: true, mentor: false },
    "payments:record": { founder: true, admin: true, mentor: false },
    "payments:void": { founder: true, admin: false, mentor: false },
    "bills:edit_amount": { founder: true, admin: false, mentor: false },
    "schedule:manage": { founder: true, admin: true, mentor: false },
    "finance:manage": { founder: true, admin: false, mentor: false },
    "exports:run": { founder: true, admin: false, mentor: false },
    "users:manage": { founder: true, admin: false, mentor: false },
    "months:reopen": { founder: true, admin: false, mentor: false },
    "sensitive_data:read": { founder: true, admin: true, mentor: false },
    "teaching:write_own": { founder: false, admin: false, mentor: true },
    "teaching:monitor": { founder: true, admin: true, mentor: false },
    "audit:read": { founder: true, admin: true, mentor: false },
  };

  it("AUTH-7 covers every row of the permission matrix for every role", () => {
    expect(Object.keys(expected).sort()).toEqual([...ALL_ACTIONS].sort());

    for (const action of ALL_ACTIONS) {
      for (const role of ALL_ROLES) {
        expect(can(role, action), `${role} -> ${action}`).toBe(expected[action][role]);
      }
    }
  });

  it("AUTH-3 / AUTH-4 returns false for null or undefined role", () => {
    for (const action of ALL_ACTIONS) {
      expect(can(null, action)).toBe(false);
      expect(can(undefined, action)).toBe(false);
    }
  });
});
