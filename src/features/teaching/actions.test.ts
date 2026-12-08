import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/lib/auth";

const mockRequireActionPermission = vi.fn();
const mockRequirePagePermission = vi.fn();
const mockRpc = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/auth", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    requireActionPermission: (...args: unknown[]) =>
      mockRequireActionPermission(...args),
    requirePagePermission: (...args: unknown[]) =>
      mockRequirePagePermission(...args),
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
  })),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { saveSessionJournalAction } from "./actions";
import {
  getMentorTeachingWorkspace,
  getTeachingMonitorWorkspace,
} from "./queries";

function makeChain(result: { data: unknown; error: null }) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    gte: () => chain,
    lt: () => chain,
    in: () => chain,
    order: () => chain,
    limit: () => Promise.resolve(result),
    then: (resolve: (v: unknown) => void) =>
      Promise.resolve(result).then(resolve),
  };
  return chain;
}

describe("Teaching server actions & Mentor data isolation (T7-1, TCH-1..TCH-9)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("T7-1 refuses Admin/Founder from submitting mentor journals via saveSessionJournalAction", async () => {
    mockRequireActionPermission.mockRejectedValueOnce(
      new AuthorizationError(
        "Anda tidak memiliki izin untuk aksi ini.",
        "FORBIDDEN"
      )
    );

    const fd = new FormData();
    fd.set("sessionId", "f7000000-0000-4000-8000-000000000001");
    fd.set("submit", "true");

    const res = await saveSessionJournalAction({ ok: false, error: null }, fd);
    expect(res.ok).toBe(false);
    expect(res.error).toContain("izin");
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("TCH-1 & TCH-2 getMentorTeachingWorkspace queries mentor_class_students (never students/enrollments/bills/payments) and leaks zero fee/bill/phone fields", async () => {
    mockRequirePagePermission.mockResolvedValue({
      id: "e7000000-0000-4000-8000-000000000003",
      email: "mentor@example.invalid",
      fullName: "Dion Ahza",
      role: "mentor",
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "class_groups") {
        return makeChain({
          data: [
            {
              id: "c7000000-0000-4000-8000-000000000001",
              name: "Illustration A",
              program_id: "p1",
              mentor_id: "e7000000-0000-4000-8000-000000000003",
              whatsapp_group_url: "https://chat.whatsapp.com/Abcdefghijk",
              is_active: true,
            },
          ],
          error: null,
        });
      }
      if (table === "programs") {
        return makeChain({
          data: [{ id: "p1", name: "Illustration" }],
          error: null,
        });
      }
      if (table === "mentor_class_students") {
        return makeChain({
          data: [
            {
              enrollment_id: "a7000000-0000-4000-8000-000000000001",
              class_group_id: "c7000000-0000-4000-8000-000000000001",
              class_group_name: "Illustration A",
              program_name: "Illustration",
              student_name: "Alya Putri",
              grade: "8A",
              status: "active",
              registered_on: "2026-10-01",
              course_started_on: "2026-10-05",
              start_month: "2026-10-01",
              finished_on: null,
            },
          ],
          error: null,
        });
      }
      return makeChain({ data: [], error: null });
    });

    const workspace = await getMentorTeachingWorkspace({ month: "2026-11" });
    const queriedTables = mockFrom.mock.calls.map((c) => c[0]);

    expect(queriedTables).toContain("mentor_class_students");
    expect(queriedTables).not.toContain("students");
    expect(queriedTables).not.toContain("enrollments");
    expect(queriedTables).not.toContain("bills");
    expect(queriedTables).not.toContain("payments");

    const serialized = JSON.stringify(workspace);
    expect(serialized).not.toContain("phone");
    expect(serialized).not.toContain("guardian");
    expect(serialized).not.toContain("monthlyFee");
    expect(serialized).not.toContain("bill");
  });

  it("TCH-9 refuses Mentor from opening Founder/Admin teaching monitor workspace", async () => {
    mockRequirePagePermission.mockRejectedValueOnce(
      new AuthorizationError("Akses ditolak.", "FORBIDDEN")
    );

    await expect(getTeachingMonitorWorkspace({})).rejects.toBeInstanceOf(
      AuthorizationError
    );
  });
});
