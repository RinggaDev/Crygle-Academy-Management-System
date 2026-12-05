import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/lib/auth-guards";

const requireActionPermissionMock = vi.fn();
const requirePagePermissionMock = vi.fn();
const rpcMock = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  AuthorizationError,
  requireActionPermission: (...args: unknown[]) =>
    requireActionPermissionMock(...args),
  requirePagePermission: (...args: unknown[]) =>
    requirePagePermissionMock(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    rpc: rpcMock,
  }),
}));

import {
  approveRegistrationAction,
  createClassGroupAction,
  rejectRegistrationAction,
} from "./actions";
import { listAdmissionsWorkspace } from "./queries";

describe("Admissions server actions & Mentor refusal (ADM-5, ADM-6, ADM-7, ADM-11, T3-1, T3-3)", () => {
  beforeEach(() => {
    requireActionPermissionMock.mockReset();
    requirePagePermissionMock.mockReset();
    rpcMock.mockReset();
  });

  it("ADM-11 / T3-1 Mentor cannot open inbox or run approve, reject, or createClassGroup on the server", async () => {
    const forbidden = new AuthorizationError(
      "Anda tidak memiliki izin untuk melakukan tindakan ini.",
      "FORBIDDEN"
    );

    requirePagePermissionMock.mockRejectedValueOnce(forbidden);
    await expect(listAdmissionsWorkspace({})).rejects.toThrowError(
      AuthorizationError
    );

    requireActionPermissionMock.mockRejectedValue(forbidden);

    const approveFd = new FormData();
    approveFd.set("registrationId", "50000000-0000-4000-8000-000000000002");
    approveFd.set("classGroupId", "30000000-0000-4000-8000-000000000001");
    approveFd.set("monthlyFee", "350000");
    approveFd.set("startMonth", "2026-12");

    const approveRes = await approveRegistrationAction(
      { ok: false, error: null },
      approveFd
    );
    expect(approveRes.ok).toBe(false);
    expect(approveRes.error).toContain("tidak memiliki izin");

    const rejectRes = await rejectRegistrationAction(
      "50000000-0000-4000-8000-000000000002"
    );
    expect(rejectRes.ok).toBe(false);
    expect(rejectRes.error).toContain("tidak memiliki izin");

    const groupFd = new FormData();
    groupFd.set("name", "Kelas Baru");
    groupFd.set("programId", "20000000-0000-4000-8000-000000000001");
    groupFd.set("mentorId", "10000000-0000-4000-8000-000000000003");
    const groupRes = await createClassGroupAction(
      { ok: false, error: null },
      groupFd
    );
    expect(groupRes.ok).toBe(false);
    expect(groupRes.error).toContain("tidak memiliki izin");

    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("ADM-6 blocks approveRegistrationAction when fee is 0 or class group is missing", async () => {
    requireActionPermissionMock.mockResolvedValue({
      id: "u-admin",
      role: "admin",
    });

    const zeroFeeFd = new FormData();
    zeroFeeFd.set("registrationId", "50000000-0000-4000-8000-000000000002");
    zeroFeeFd.set("classGroupId", "30000000-0000-4000-8000-000000000001");
    zeroFeeFd.set("monthlyFee", "0");
    zeroFeeFd.set("startMonth", "2026-12");

    const zeroFeeRes = await approveRegistrationAction(
      { ok: false, error: null },
      zeroFeeFd
    );
    expect(zeroFeeRes.ok).toBe(false);
    expect(zeroFeeRes.error).toContain("lebih dari 0");

    const missingGroupFd = new FormData();
    missingGroupFd.set("registrationId", "50000000-0000-4000-8000-000000000002");
    missingGroupFd.set("classGroupId", "");
    missingGroupFd.set("monthlyFee", "350000");
    missingGroupFd.set("startMonth", "2026-12");

    const missingGroupRes = await approveRegistrationAction(
      { ok: false, error: null },
      missingGroupFd
    );
    expect(missingGroupRes.ok).toBe(false);
    expect(missingGroupRes.error).toContain("kelompok kelas");

    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("ADM-5 / ADM-7 / T3-3 approve and reject call atomic audit RPCs and handle repeat approval safely", async () => {
    requireActionPermissionMock.mockResolvedValue({
      id: "u-founder",
      role: "founder",
    });

    const fd = new FormData();
    fd.set("registrationId", "50000000-0000-4000-8000-000000000002");
    fd.set("classGroupId", "30000000-0000-4000-8000-000000000001");
    fd.set("monthlyFee", "350000");
    fd.set("startMonth", "2026-12");

    rpcMock.mockResolvedValueOnce({
      data: { noop: false, enrollment_id: "e1" },
      error: null,
    });
    const firstApprove = await approveRegistrationAction(
      { ok: false, error: null },
      fd
    );
    expect(firstApprove.ok).toBe(true);
    expect(firstApprove.noop).toBe(false);
    expect(rpcMock).toHaveBeenCalledWith("approve_registration_with_audit", {
      p_registration_id: "50000000-0000-4000-8000-000000000002",
      p_class_group_id: "30000000-0000-4000-8000-000000000001",
      p_monthly_fee: 350000,
      p_start_month: "2026-12-01",
    });

    // Second approve is a no-op
    rpcMock.mockResolvedValueOnce({
      data: { noop: true, enrollment_id: "e1" },
      error: null,
    });
    const secondApprove = await approveRegistrationAction(
      { ok: false, error: null },
      fd
    );
    expect(secondApprove.ok).toBe(true);
    expect(secondApprove.noop).toBe(true);

    // Reject calls reject_registration_with_audit
    rpcMock.mockResolvedValueOnce({
      data: { noop: false, enrollment_id: "e2" },
      error: null,
    });
    const rejectRes = await rejectRegistrationAction(
      "50000000-0000-4000-8000-000000000004"
    );
    expect(rejectRes.ok).toBe(true);
    expect(rpcMock).toHaveBeenCalledWith("reject_registration_with_audit", {
      p_registration_id: "50000000-0000-4000-8000-000000000004",
    });
  });
});
