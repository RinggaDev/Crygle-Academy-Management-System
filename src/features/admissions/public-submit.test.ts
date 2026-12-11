import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const rpcMock = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    rpc: rpcMock,
  }),
}));

import { POST } from "@/app/api/daftar/route";

function resolveLocalImport(fromFile: string, specifier: string, srcRoot: string): string | null {
  let base: string | null = null;

  if (specifier.startsWith("@/")) {
    base = path.join(srcRoot, specifier.slice(2));
  } else if (specifier.startsWith(".")) {
    base = path.resolve(path.dirname(fromFile), specifier);
  } else {
    return null;
  }

  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.jsx`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }

  throw new Error(`Unresolved local import "${specifier}" from ${fromFile}`);
}

function walkLocalImportTree(entryFiles: string[], srcRoot: string): string[] {
  const visited = new Set<string>();
  const queue = [...entryFiles];
  const importRegex =
    /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

  while (queue.length > 0) {
    const current = queue.shift()!;
    const normalized = path.resolve(current);
    if (visited.has(normalized)) continue;
    visited.add(normalized);

    const source = fs.readFileSync(normalized, "utf8");
    let match: RegExpExecArray | null;
    importRegex.lastIndex = 0;

    while ((match = importRegex.exec(source)) !== null) {
      const specifier = match[1] ?? match[2];
      if (!specifier) continue;
      const target = resolveLocalImport(normalized, specifier, srcRoot);
      if (target && !visited.has(path.resolve(target))) {
        queue.push(target);
      }
    }
  }

  return [...visited]
    .map((file) => path.relative(process.cwd(), file).replace(/\\/g, "/"))
    .sort();
}

describe("Public registration route & T3-2 standalone import tree", () => {
  beforeEach(() => {
    rpcMock.mockReset();
    process.env.REGISTRATION_IP_SALT = "unit-test-registration-ip-salt";
  });

  it("ADM-1 / ADM-3 cleans phone, hashes IP with REGISTRATION_IP_SALT (never stores raw IP), and submits via RPC", async () => {
    rpcMock.mockResolvedValueOnce({
      data: { status: "created", registration_id: "r1" },
      error: null,
    });

    const rawIp = "203.0.113.88";
    const req = new Request("http://localhost/api/daftar", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": `${rawIp}, 10.0.0.2`,
      },
      body: JSON.stringify({
        studentName: "Rafi Pratama",
        guardianName: "Sinta Pratama",
        phone: "0812-3456-7890",
        program: "Illustration",
        grade: "SMP 8",
        mode: "Online",
        email: "wali@example.invalid",
        reason: "Belajar ilustrasi",
        consentGiven: true,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });

    expect(rpcMock).toHaveBeenCalledTimes(1);
    const [fnName, rpcArgs] = rpcMock.mock.calls[0]!;
    expect(fnName).toBe("submit_public_registration");
    expect(rpcArgs.p_phone).toBe("081234567890");
    expect(rpcArgs.p_consent_given).toBe(true);
    expect(rpcArgs.p_ip_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rpcArgs.p_ip_hash).not.toContain(rawIp);
    expect(JSON.stringify(rpcArgs)).not.toContain(rawIp);
  });

  it("ADM-2 rejects missing consent or missing required fields on the server with 400", async () => {
    const req = new Request("http://localhost/api/daftar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        studentName: "Rafi Pratama",
        guardianName: "Sinta Pratama",
        phone: "081234567890",
        program: "Illustration",
        consentGiven: false,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const payload = await res.json();
    expect(payload.ok).toBe(false);
    expect(payload.fieldErrors.consentGiven).toBeTruthy();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("ADM-4 returns 429 in Indonesian when IP hash exceeds 10 submissions in an hour", async () => {
    rpcMock.mockResolvedValueOnce({
      data: { status: "rate_limited" },
      error: null,
    });

    const req = new Request("http://localhost/api/daftar", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "198.51.100.99",
      },
      body: JSON.stringify({
        studentName: "Rafi Pratama",
        guardianName: "Sinta Pratama",
        phone: "081234567890",
        program: "Illustration",
        consentGiven: true,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(429);
    const payload = await res.json();
    expect(payload.ok).toBe(false);
    expect(payload.error).toContain("10 pendaftaran per jam");
  });

  it("T3-2 /daftar transitive import tree contains zero dashboard, auth, session, or database files", () => {
    const srcRoot = path.resolve(process.cwd(), "src");
    const entries = [
      path.join(srcRoot, "app", "(public)", "layout.tsx"),
      path.join(srcRoot, "app", "(public)", "daftar", "page.tsx"),
    ];

    const tree = walkLocalImportTree(entries, srcRoot);

    expect(tree).toEqual([
      "src/app/(public)/daftar/page.tsx",
      "src/app/(public)/daftar/registration-form.tsx",
      "src/app/(public)/layout.tsx",
      "src/components/ui/button.tsx",
      "src/components/ui/calendar.tsx",
      "src/components/ui/checkbox.tsx",
      "src/components/ui/pickers.tsx",
      "src/components/ui/popover.tsx",
      "src/components/ui/select.tsx",
      "src/features/admissions/constants.ts",
    ]);

    for (const file of tree) {
      expect(file).not.toContain("(dashboard)");
      expect(file).not.toContain("dashboard-shell");
      expect(file).not.toContain("src/lib/auth");
      expect(file).not.toContain("src/lib/permissions");
      expect(file).not.toContain("src/lib/navigation");
      expect(file).not.toContain("src/lib/supabase");
      expect(file).not.toContain("src/features/users");
    }
  });
});
