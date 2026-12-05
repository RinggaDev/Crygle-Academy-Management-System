import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { assertAuthorized, AuthorizationError, toActiveUser } from "./auth-guards";

function collectSourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

describe("AUTH-3 / AUTH-4 / AUTH-5 server authorization guards", () => {
  const founderProfile = {
    id: "u1",
    full_name: "Demo Founder",
    email: "founder@crygle.local",
    role: "founder",
    is_enabled: true,
  };

  const adminProfile = {
    id: "u2",
    full_name: "Demo Admin",
    email: "admin@crygle.local",
    role: "admin",
    is_enabled: true,
  };

  const mentorProfile = {
    id: "u3",
    full_name: "Demo Mentor",
    email: "mentor@crygle.local",
    role: "mentor",
    is_enabled: true,
  };

  it("AUTH-3 disabled user is refused by toActiveUser and assertAuthorized", () => {
    const disabled = { ...founderProfile, is_enabled: false };
    expect(toActiveUser(disabled)).toBeNull();
    expect(() => assertAuthorized(disabled)).toThrowError(AuthorizationError);
    try {
      assertAuthorized(disabled);
    } catch (err) {
      expect((err as AuthorizationError).code).toBe("DISABLED");
    }
  });

  it("AUTH-4 / AUTH-5 Admin and Mentor are refused for users:manage", () => {
    expect(assertAuthorized(founderProfile, "users:manage").role).toBe("founder");
    expect(() => assertAuthorized(adminProfile, "users:manage")).toThrowError(
      AuthorizationError
    );
    expect(() => assertAuthorized(mentorProfile, "users:manage")).toThrowError(
      AuthorizationError
    );
  });

  it("AUTH-4 Mentor is refused for admissions, students, payments, finance, audit", () => {
    for (const action of [
      "admissions:approve",
      "students:write",
      "payments:record",
      "finance:manage",
      "audit:read",
    ] as const) {
      expect(() => assertAuthorized(mentorProfile, action)).toThrowError(
        AuthorizationError
      );
    }
  });
});

describe("AUTH-8 service key & public route isolation", () => {
  const srcDir = path.resolve(process.cwd(), "src");
  const allFiles = collectSourceFiles(srcDir).filter(
    (file) => !file.endsWith(".test.ts") && !file.endsWith(".test.tsx")
  );

  it("AUTH-8 SUPABASE_SERVICE_ROLE_KEY appears only in server-only admin client", () => {
    const matches = allFiles.filter((file) =>
      fs.readFileSync(file, "utf8").includes("SUPABASE_SERVICE_ROLE_KEY")
    );

    expect(matches.length).toBe(1);
    expect(matches[0].replace(/\\/g, "/")).toMatch(/src\/lib\/supabase\/admin\.ts$/);
  });

  it("AUTH-8 no client component imports admin client", () => {
    const clientFiles = allFiles.filter((file) => {
      const content = fs.readFileSync(file, "utf8");
      return content.includes('"use client"') || content.includes("'use client'");
    });

    for (const file of clientFiles) {
      const content = fs.readFileSync(file, "utf8");
      expect(content).not.toContain("supabase/admin");
      expect(content).not.toContain("createSupabaseAdminClient");
    }
  });

  it("(public) routes never import auth or supabase modules", () => {
    const publicDir = path.join(srcDir, "app", "(public)");
    const publicFiles = collectSourceFiles(publicDir);

    for (const file of publicFiles) {
      const content = fs.readFileSync(file, "utf8");
      expect(content).not.toContain("@/lib/auth");
      expect(content).not.toContain("@/lib/supabase");
    }
  });
});
