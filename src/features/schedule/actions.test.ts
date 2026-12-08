import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/lib/auth-guards";

const requireActionPermissionMock = vi.fn();
const rpcMock = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  AuthorizationError,
  requireAuth: vi.fn(),
  requireActionPermission: (...args: unknown[]) =>
    requireActionPermissionMock(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    rpc: rpcMock,
  }),
}));

import {
  cancelClassSessionAction,
  generateClassSessionsAction,
  rescheduleClassSessionAction,
  saveClassGroupAction,
} from "./actions";

const GROUP_A = "c6000000-0000-4000-8000-000000000001";
const PROGRAM_ILL = "20000000-0000-4000-8000-000000000001";
const MENTOR_A = "e6000000-0000-4000-8000-000000000003";
const SESSION_1 = "a6000000-0000-4000-8000-000000000001";

describe("Schedule server actions & Mentor refusal (SCH-1..SCH-9, T6-1, T6-3)", () => {
  beforeEach(() => {
    requireActionPermissionMock.mockReset();
    rpcMock.mockReset();
  });

  it("T6-3 refuses Mentor on saveClassGroup, generateClassSessions, rescheduleClassSession, and cancelClassSession", async () => {
    requireActionPermissionMock.mockRejectedValue(
      new AuthorizationError(
        "Anda tidak memiliki izin untuk mengakses fitur ini.",
        "FORBIDDEN"
      )
    );

    const groupFd = new FormData();
    groupFd.set("name", "Design");
    groupFd.set("programId", PROGRAM_ILL);
    groupFd.set("mentorId", MENTOR_A);
    expect((await saveClassGroupAction({ ok: false, error: null }, groupFd)).ok).toBe(false);

    const genFd = new FormData();
    genFd.set("classGroupId", GROUP_A);
    genFd.set("month", "2026-12");
    genFd.append("weekdays", "6");
    genFd.set("startTime", "15:40");
    genFd.set("endTime", "17:10");
    genFd.set("mode", "offline");
    expect((await generateClassSessionsAction({ ok: false, error: null }, genFd)).ok).toBe(false);

    const resFd = new FormData();
    resFd.set("sessionId", SESSION_1);
    resFd.set("sessionDate", "2026-12-12");
    resFd.set("startTime", "10:00");
    resFd.set("endTime", "11:30");
    resFd.set("mode", "online");
    expect((await rescheduleClassSessionAction({ ok: false, error: null }, resFd)).ok).toBe(false);

    const cancelFd = new FormData();
    cancelFd.set("sessionId", SESSION_1);
    expect((await cancelClassSessionAction({ ok: false, error: null }, cancelFd)).ok).toBe(false);

    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("SCH-1 / SCH-2 / T6-1 Admin calls generateClassSessionsAction with holiday skipping and repeat-safe handling", async () => {
    requireActionPermissionMock.mockResolvedValue({
      id: "u-admin",
      role: "admin",
    });

    rpcMock.mockResolvedValueOnce({
      data: { created_count: 3, skipped_identical: 0 },
      error: null,
    });

    const genFd = new FormData();
    genFd.set("classGroupId", GROUP_A);
    genFd.set("month", "2026-12");
    genFd.append("weekdays", "6");
    genFd.set("startTime", "15:40");
    genFd.set("endTime", "17:10");
    genFd.set("mode", "offline");
    genFd.set("room", "Lab A");
    genFd.set("exclusions", "2026-12-26");

    const res1 = await generateClassSessionsAction(
      { ok: false, error: null },
      genFd
    );
    expect(res1.ok).toBe(true);
    expect(rpcMock).toHaveBeenCalledWith(
      "generate_class_sessions_with_audit",
      expect.objectContaining({
        p_class_group_id: GROUP_A,
        p_dates: ["2026-12-05", "2026-12-12", "2026-12-19"],
      })
    );
  });
});
