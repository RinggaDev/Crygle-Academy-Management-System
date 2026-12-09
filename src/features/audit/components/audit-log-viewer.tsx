"use client";

import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, ShieldCheck } from "lucide-react";
import type { AuditLogWorkspaceData } from "../queries";

export function AuditLogViewer({
  workspace,
  currentFilters,
}: {
  workspace: AuditLogWorkspaceData;
  currentFilters: {
    action: string;
    dateFrom: string;
    dateTo: string;
  };
}) {
  const router = useRouter();

  function applyFilters(next: {
    page?: number;
    action?: string;
    dateFrom?: string;
    dateTo?: string;
  }) {
    const sp = new URLSearchParams();
    const p = next.page ?? 1;
    const action = next.action ?? currentFilters.action;
    const dateFrom = next.dateFrom ?? currentFilters.dateFrom;
    const dateTo = next.dateTo ?? currentFilters.dateTo;

    if (p > 1) sp.set("page", String(p));
    if (action) sp.set("action", action);
    if (dateFrom) sp.set("dateFrom", dateFrom);
    if (dateTo) sp.set("dateTo", dateTo);

    const qs = sp.toString();
    router.replace(qs ? `/dashboard/audit?${qs}` : "/dashboard/audit");
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#20232c]">
          Audit log
        </h1>
        <p className="mt-0.5 text-xs text-[#727886]">
          Catatan permanen perubahan data (hanya-baca, tidak dapat diubah atau dihapus).
        </p>
      </div>

      {/* Filters */}
      <section className="rounded-xl border border-[#e9ebf0] bg-white p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-[#727886]">
              Jenis aksi
            </span>
            <select
              aria-label="Filter jenis aksi"
              value={currentFilters.action}
              onChange={(e) => applyFilters({ action: e.target.value, page: 1 })}
              className="w-full rounded-lg border border-[#dce2ec] px-3 py-1.5 text-xs"
            >
              <option value="">Semua aksi</option>
              {workspace.actionOptions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-[#727886]">
              Dari tanggal (WIB)
            </span>
            <input
              type="date"
              aria-label="Dari tanggal"
              value={currentFilters.dateFrom}
              onChange={(e) =>
                applyFilters({ dateFrom: e.target.value, page: 1 })
              }
              className="w-full rounded-lg border border-[#dce2ec] px-3 py-1.5 text-xs"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-[#727886]">
              Sampai tanggal (WIB)
            </span>
            <input
              type="date"
              aria-label="Sampai tanggal"
              value={currentFilters.dateTo}
              onChange={(e) => applyFilters({ dateTo: e.target.value, page: 1 })}
              className="w-full rounded-lg border border-[#dce2ec] px-3 py-1.5 text-xs"
            />
          </label>
        </div>
      </section>

      {/* Table */}
      <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#e9ebf0] bg-[#f8fafc] text-[11px] font-semibold tracking-wide text-[#6b7280] uppercase">
                <th className="px-4 py-3">Waktu WIB</th>
                <th className="px-4 py-3">Aktor</th>
                <th className="px-4 py-3">Aksi</th>
                <th className="px-4 py-3">Entitas</th>
                <th className="px-4 py-3">Alasan / Ringkasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1f6]">
              {workspace.rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 whitespace-nowrap text-[#5e6879]">
                    {new Date(r.at).toLocaleString("id-ID", {
                      timeZone: "Asia/Jakarta",
                    })}{" "}
                    WIB
                  </td>
                  <td className="px-4 py-3 font-medium text-[#20232c]">
                    {r.actorName}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-[#eef3f9] px-2 py-0.5 font-mono text-[11px] font-medium text-[#235F9C]">
                      {r.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[#304357]">
                    {r.entityType}
                    {r.entityId && (
                      <span className="block font-mono text-[10px] text-[#8a93a4]">
                        {r.entityId.slice(0, 8)}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[#304357]">
                    {r.reason && (
                      <div className="font-medium text-[#20232c]">
                        Alasan: {r.reason}
                      </div>
                    )}
                    {r.details && (
                      <code className="block max-w-md truncate text-[10px] text-[#727886]">
                        {JSON.stringify(r.details)}
                      </code>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {workspace.rows.length === 0 && (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <ShieldCheck className="h-8 w-8 text-[#9aa3b2]" />
              <h3 className="mt-3 text-sm font-semibold text-[#20232c]">
                Belum ada catatan audit pada filter ini
              </h3>
            </div>
          )}
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-[#e9ebf0] px-4 py-3 text-xs text-[#727886]">
          <span>
            Total <b>{workspace.totalCount}</b> catatan · Halaman{" "}
            <b>{workspace.page}</b> dari <b>{workspace.totalPages}</b>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={workspace.page <= 1}
              onClick={() => applyFilters({ page: workspace.page - 1 })}
              className="inline-flex items-center gap-1 rounded-lg border border-[#dce2ec] px-2.5 py-1 text-[#304357] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={workspace.page >= workspace.totalPages}
              onClick={() => applyFilters({ page: workspace.page + 1 })}
              className="inline-flex items-center gap-1 rounded-lg border border-[#dce2ec] px-2.5 py-1 text-[#304357] disabled:opacity-40"
            >
              Berikutnya
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
