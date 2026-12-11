import { describe, expect, it } from "vitest";
import { getNavItemsForRole } from "./navigation";

describe("AUTH-4 role-based sidebar navigation", () => {
  it("AUTH-4 Founder sees users, finance, exports, and staff modules, not mentor-only items", () => {
    const ids = getNavItemsForRole("founder").map((i) => i.id);
    expect(ids).toContain("users");
    expect(ids).toContain("settings");
    expect(ids).toContain("finance");
    expect(ids).toContain("exports");
    expect(ids).toContain("admissions");
    expect(ids).not.toContain("mentor-classes");
  });

  it("AUTH-4 Admin does not see users, finance, exports, or mentor-only items", () => {
    const ids = getNavItemsForRole("admin").map((i) => i.id);
    expect(ids).toContain("admissions");
    expect(ids).toContain("students");
    expect(ids).toContain("payments");
    expect(ids).toContain("audit");
    expect(ids).not.toContain("users");
    expect(ids).not.toContain("settings");
    expect(ids).not.toContain("finance");
    expect(ids).not.toContain("exports");
    expect(ids).not.toContain("mentor-classes");
  });

  it("AUTH-4 Mentor sees only dashboard and own-class teaching items", () => {
    const ids = getNavItemsForRole("mentor").map((i) => i.id);
    expect(ids).toEqual(["dashboard", "mentor-classes", "mentor-journals"]);
  });
});
