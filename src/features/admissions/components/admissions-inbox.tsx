"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  GraduationCap,
  Mail,
  MessageCircle,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import { MonthPicker, SelectField } from "@/components/ui/pickers";
import {
  approveRegistrationAction,
  createClassGroupAction,
  rejectRegistrationAction,
  type AdmissionsActionResult,
} from "../actions";
import {
  buildApprovedRegistrationWhatsappUrl,
  isApprovedRegistrationReadyForWhatsapp,
} from "../whatsapp";
import {
  ENROLLMENT_STATUS_LABELS,
  INBOX_STATUS_FILTERS,
  type EnrollmentStatus,
} from "../constants";
import type {
  AdmissionInboxRow,
  AdmissionsWorkspaceData,
} from "../queries";

const emptyActionState: AdmissionsActionResult = { ok: false, error: null };

function formatWibDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "Belum tercatat";
  return `${dt.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  })} WIB`;
}

function formatRupiahDisplay(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatMonthLabel(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const dt = new Date(`${ym}-01T12:00:00Z`);
  return dt.toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function StatusBadge({ status }: { status: EnrollmentStatus }) {
  const toneClass =
    status === "active" || status === "graduated"
      ? "bg-[#eaf8f1] text-[#218461]"
      : status === "pending"
        ? "bg-[#fff5e9] text-[#b87b30]"
        : status === "rejected"
          ? "bg-[#fff1f1] text-[#b73943]"
          : "bg-[#f0f1f5] text-[#777d89]";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${toneClass}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {ENROLLMENT_STATUS_LABELS[status]}
    </span>
  );
}

export function AdmissionsInbox({
  workspace,
  currentStatusFilter,
  currentQuery,
  isFounder,
}: {
  workspace: AdmissionsWorkspaceData;
  currentStatusFilter: string;
  currentQuery: string;
  isFounder: boolean;
}) {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState(currentQuery);
  const [detailRow, setDetailRow] = useState<AdmissionInboxRow | null>(null);
  const [approveRow, setApproveRow] = useState<AdmissionInboxRow | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdmissionInboxRow | null>(
    null
  );
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [showGroupsPanel, setShowGroupsPanel] = useState(false);
  const [feedback, setFeedback] = useState<AdmissionsActionResult | null>(null);
  const [rejectPending, startRejectTransition] = useTransition();

  const [approveState, approveFormAction, approvePending] = useActionState(
    async (prev: AdmissionsActionResult, fd: FormData) => {
      const res = await approveRegistrationAction(prev, fd);
      if (res.ok) {
        setApproveRow(null);
        setDetailRow(null);
        setFeedback(res);
      }
      return res;
    },
    emptyActionState
  );

  const [groupState, groupFormAction, groupPending] = useActionState(
    async (prev: AdmissionsActionResult, fd: FormData) => {
      const res = await createClassGroupAction(prev, fd);
      if (res.ok) {
        setCreateGroupOpen(false);
        setFeedback(res);
      }
      return res;
    },
    emptyActionState
  );

  function navigateFilters(next: {
    status?: string;
    q?: string;
    page?: number;
  }) {
    const params = new URLSearchParams();
    const status = next.status ?? currentStatusFilter;
    const q = (next.q ?? searchInput).trim();
    const page = next.page ?? 1;

    if (status && status !== "all") params.set("status", status);
    if (q) params.set("q", q);
    if (page > 1) params.set("page", String(page));

    const qs = params.toString();
    router.push(qs ? `/dashboard/admissions?${qs}` : "/dashboard/admissions");
  }

  function handleConfirmReject(row: AdmissionInboxRow) {
    startRejectTransition(async () => {
      const res = await rejectRegistrationAction(row.id);
      setFeedback(res);
      if (res.ok) {
        setRejectTarget(null);
        setDetailRow(null);
      }
    });
  }

  const statItems = [
    {
      label: "Total pendaftaran",
      value: workspace.stats.total,
      desc: "Seluruh respons formulir kursus",
      icon: Mail,
      mint: false,
    },
    {
      label: "Menunggu ditinjau",
      value: workspace.stats.pending,
      desc: "Lengkapi kelas dan tarif sebelum aktivasi",
      icon: Clock,
      mint: false,
    },
    {
      label: "Sudah aktif",
      value: workspace.stats.active,
      desc: "Terhubung ke Data siswa dan Pembayaran",
      icon: CheckCircle2,
      mint: true,
    },
    {
      label: "Selesai / tidak aktif",
      value: workspace.stats.completedOrInactive,
      desc: "Lulus, Reject, dan arsip Nonaktif",
      icon: Users,
      mint: false,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <span className="block text-[10px] font-semibold tracking-[1.5px] text-[#9395a1]">
            MANAJEMEN KURSUS
          </span>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#20232c] sm:text-[27px]">
            Pendaftaran
          </h1>
          <p className="mt-1 text-xs text-[#727886]">
            Respons formulir kursus, siap ditinjau dan diaktifkan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowGroupsPanel((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#e0e3e9] bg-white px-3.5 py-2.5 text-xs font-medium text-[#505563] transition hover:bg-[#f5f8fb]"
          >
            <GraduationCap className="h-4 w-4 text-[#235F9C]" />
            Kelompok kelas ({workspace.classGroups.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setCreateGroupOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e0e3e9] bg-white px-3.5 py-2.5 text-xs font-medium text-[#505563] transition hover:bg-[#f5f8fb]"
          >
            <Plus className="h-4 w-4" />
            Tambah kelompok kelas
          </button>

          <Link
            href="/daftar"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-[#235F9C] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#1B4B7C]"
          >
            Buka form pendaftaran
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Action Feedback */}
      {feedback && (
        <div
          role={feedback.ok ? "status" : "alert"}
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs ${
            feedback.ok
              ? "border-[#cde9dc] bg-[#eaf8f1] text-[#218461]"
              : "border-[#edc8cc] bg-[#fff4f4] text-[#b44954]"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.ok ? feedback.message : feedback.error}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup pesan"
            className="opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statItems.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className={`rounded-xl border p-5 ${
                item.mint
                  ? "border-[#dceee5] bg-[#f0f8f5]"
                  : "border-[#e9ebf0] bg-white"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#727886]">
                <span>{item.label}</span>
                <span
                  className={`grid h-8 w-8 place-items-center rounded-lg ${
                    item.mint
                      ? "bg-[#e0f1e8] text-[#239b79]"
                      : "bg-[#f5f8fb] text-[#8091a3]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <strong
                className={`mt-2.5 block text-2xl font-semibold tracking-tight ${
                  item.mint ? "text-[#357c65]" : "text-[#20232c]"
                }`}
              >
                {item.value}
              </strong>
              <small className="mt-1 block text-[11px] text-[#727886]">
                {item.desc}
              </small>
            </div>
          );
        })}
      </div>

      {/* Minimal Class Groups Panel */}
      {showGroupsPanel && (
        <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f0f1f4] px-6 py-4">
            <div>
              <h2 className="text-sm font-semibold text-[#20232c]">
                Kelompok kelas &amp; mentor
              </h2>
              <p className="mt-0.5 text-[11px] text-[#727886]">
                Daftar kelompok kelas aktif yang dapat dipilih saat menyetujui
                pendaftaran.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setCreateGroupOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#235F9C] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C]"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah kelompok kelas
            </button>
          </div>

          {workspace.classGroups.length === 0 ? (
            <div className="px-6 py-8 text-center text-xs text-[#727886]">
              Belum ada kelompok kelas aktif. Tambahkan kelompok kelas sebelum
              menyetujui pendaftaran.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#f0f1f4] bg-[#fbfcfd] text-[10px] font-semibold tracking-wider text-[#9196a1]">
                    <th className="px-6 py-3">KELOMPOK KELAS</th>
                    <th className="px-6 py-3">PROGRAM</th>
                    <th className="px-6 py-3">MENTOR</th>
                    <th className="px-6 py-3">GRUP WHATSAPP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1f2f6]">
                  {workspace.classGroups.map((cg) => (
                    <tr key={cg.id} className="hover:bg-[#fcfdfe]">
                      <td className="px-6 py-3.5 font-semibold text-[#20232c]">
                        {cg.name}
                      </td>
                      <td className="px-6 py-3.5 text-[#505563]">
                        {cg.programName ?? "—"}
                      </td>
                      <td className="px-6 py-3.5 text-[#505563]">
                        {cg.mentorName ?? "Belum ditentukan"}
                      </td>
                      <td className="px-6 py-3.5">
                        {cg.whatsappGroupUrl ? (
                          <a
                            href={cg.whatsappGroupUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#235F9C] hover:underline"
                          >
                            Buka grup <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        ) : (
                          <span className="text-[#9195a1]">Belum diisi</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Inbox Panel */}
      <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3 border-b border-[#f0f1f4] px-6 py-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigateFilters({ q: searchInput, page: 1 });
            }}
            className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-[#e1e4eb] bg-white px-3 sm:max-w-xs"
          >
            <Search className="h-4 w-4 shrink-0 text-[#a1a6b0]" />
            <input
              type="search"
              aria-label="Cari pendaftaran"
              placeholder="Cari nama, wali, WhatsApp, atau nomor pendaftaran…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full border-0 bg-transparent py-2 text-xs text-[#20232c] outline-none"
            />
          </form>

          <SelectField
            ariaLabel="Status pendaftaran"
            value={currentStatusFilter}
            onValueChange={(value) =>
              navigateFilters({ status: value, page: 1 })
            }
            options={INBOX_STATUS_FILTERS.map((opt) => ({
              value: opt.value,
              label: opt.label,
            }))}
            className="w-48 text-xs"
          />

          {(currentQuery || currentStatusFilter !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                navigateFilters({ status: "all", q: "", page: 1 });
              }}
              className="text-xs font-medium text-[#235F9C] hover:text-[#1B4B7C]"
            >
              Reset filter
            </button>
          )}

          <span className="ml-auto text-[11px] text-[#727886]">
            {workspace.pagination.totalFiltered} respons
          </span>
        </div>

        {/* Table */}
        {workspace.rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center text-[#727886]">
            <Mail className="mb-2.5 h-8 w-8 text-[#9195a1]" />
            <h3 className="text-sm font-semibold text-[#20232c]">
              {workspace.stats.total > 0
                ? "Tidak ada respons pada filter ini"
                : "Belum ada respons pendaftaran"}
            </h3>
            <p className="mt-1 max-w-md text-xs">
              {workspace.stats.total > 0
                ? "Coba cari nama lain atau pilih Semua status."
                : "Gunakan tombol Buka form pendaftaran di atas. Setelah berhasil dikirim, respons akan tampil di sini."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#f0f1f4] bg-[#fbfcfd] text-[10px] font-semibold tracking-wider text-[#9196a1]">
                  <th className="px-6 py-3">TANGGAL</th>
                  <th className="px-6 py-3">NAMA SISWA</th>
                  <th className="px-6 py-3">WALI</th>
                  <th className="px-6 py-3">WHATSAPP</th>
                  <th className="px-6 py-3">PROGRAM</th>
                  <th className="px-6 py-3">STATUS</th>
                  <th className="px-6 py-3 text-right">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f2f6]">
                {workspace.rows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#fcfdfe]">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <b className="block font-semibold text-[#20232c]">
                        {row.referenceCode}
                      </b>
                      <small className="mt-0.5 block text-[11px] text-[#727886]">
                        {formatWibDateTime(row.submittedAt)}
                      </small>
                    </td>
                    <td className="px-6 py-4">
                      <b className="block font-semibold text-[#20232c]">
                        {row.studentName}
                      </b>
                      <small className="mt-0.5 block text-[11px] text-[#727886]">
                        {row.grade || "Kelas sekolah belum diisi"}
                      </small>
                    </td>
                    <td className="px-6 py-4 font-medium text-[#20232c]">
                      {row.guardianName}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-[#505563]">
                      {row.phone}
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-block rounded-md border border-[#e7ecf1] bg-[#fbfcfd] px-2 py-0.5 text-[11px] font-medium text-[#505563]">
                        {row.programName}
                      </span>
                      {row.mode && (
                        <small className="mt-1 block text-[11px] capitalize text-[#727886]">
                          {row.mode}
                        </small>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailRow(row)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#e0e3e9] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#505563] transition hover:bg-[#f5f8fb]"
                        >
                          Lihat respons
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>

                        {row.status === "pending" && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setFeedback(null);
                                setApproveRow(row);
                              }}
                              className="inline-flex items-center rounded-lg bg-[#235F9C] px-2.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-[#1B4B7C]"
                            >
                              Setujui &amp; aktifkan
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setFeedback(null);
                                setRejectTarget(row);
                              }}
                              className="inline-flex items-center rounded-lg bg-[#fff1f1] px-2.5 py-1.5 text-[11px] font-medium text-[#b73943] transition hover:bg-[#ffe3e3]"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {workspace.pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#f0f1f4] px-6 py-3 text-xs text-[#727886]">
            <span>
              Halaman {workspace.pagination.page} dari{" "}
              {workspace.pagination.totalPages}
            </span>
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                disabled={workspace.pagination.page <= 1}
                onClick={() =>
                  navigateFilters({ page: workspace.pagination.page - 1 })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#e0e3e9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#505563] disabled:opacity-45"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={
                  workspace.pagination.page >= workspace.pagination.totalPages
                }
                onClick={() =>
                  navigateFilters({ page: workspace.pagination.page + 1 })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#e0e3e9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#505563] disabled:opacity-45"
              >
                Berikutnya
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      <p className="max-w-3xl text-[11px] leading-relaxed text-[#727886]">
        Semua respons formulir disimpan apa adanya dan tetap tampil di sini
        setelah pendaftaran disetujui, ditolak (Reject), lulus, atau
        dinonaktifkan.
      </p>

      {/* 1. Read-Only Detail Modal (Original Answers) */}
      {detailRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141d27]/40 p-4 backdrop-blur-[2px]"
          onClick={() => setDetailRow(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="registration-detail-title"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <span className="block text-[10px] font-semibold tracking-[1.5px] text-[#9395a1]">
                  CRYGLE ACADEMY
                </span>
                <h2
                  id="registration-detail-title"
                  className="mt-1 text-lg font-semibold text-[#20232c]"
                >
                  Detail respons pendaftaran
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                aria-label="Tutup dialog"
                className="rounded-md p-1 text-[#9296a1] hover:text-[#20232c]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f4f8fb] p-4">
              <div>
                <b className="block text-sm font-semibold text-[#20232c]">
                  {detailRow.studentName}
                </b>
                <p className="mt-0.5 text-xs text-[#727886]">
                  {detailRow.referenceCode} &middot; {detailRow.programName}
                </p>
              </div>
              <StatusBadge status={detailRow.status} />
            </div>

            <div className="mt-4">
              <p className="mb-3 text-[11px] font-medium text-[#727886]">
                Jawaban asli dari formulir pendaftaran publik (hanya-baca):
              </p>
              <dl className="grid gap-4 rounded-xl border border-[#e9ebf0] p-4 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] text-[#727886]">Nama siswa</dt>
                  <dd className="mt-1 font-medium text-[#20232c]">
                    {detailRow.studentName}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#727886]">
                    Kelas / sekolah
                  </dt>
                  <dd className="mt-1 font-medium text-[#20232c]">
                    {detailRow.grade || "Belum diisi"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#727886]">Nama wali</dt>
                  <dd className="mt-1 font-medium text-[#20232c]">
                    {detailRow.guardianName}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#727886]">WhatsApp wali</dt>
                  <dd className="mt-1 font-medium text-[#20232c]">
                    {detailRow.phone}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#727886]">Email wali</dt>
                  <dd className="mt-1 font-medium break-all text-[#20232c]">
                    {detailRow.email || "Belum diisi"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#727886]">
                    Program pilihan
                  </dt>
                  <dd className="mt-1 font-medium text-[#20232c]">
                    {detailRow.programName}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#727886]">
                    Preferensi belajar
                  </dt>
                  <dd className="mt-1 font-medium capitalize text-[#20232c]">
                    {detailRow.mode || "Belum diisi"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#727886]">Dikirim pada</dt>
                  <dd className="mt-1 font-medium text-[#20232c]">
                    {formatWibDateTime(detailRow.submittedAt)}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[11px] text-[#727886]">Tujuan belajar</dt>
                  <dd className="mt-1 whitespace-pre-wrap font-medium text-[#20232c]">
                    {detailRow.reason || "Belum diisi"}
                  </dd>
                </div>
              </dl>
            </div>

            {detailRow.enrollment && detailRow.status !== "pending" && (
              <div className="mt-4 rounded-xl border border-[#e1ebf4] bg-[#f8fbfe] p-4 text-xs">
                <b className="block font-semibold text-[#304357]">
                  Data keikutsertaan terkini
                </b>
                <div className="mt-2 grid gap-2 text-[#505563] sm:grid-cols-3">
                  <div>
                    <span className="block text-[11px] text-[#727886]">
                      Kelompok kelas
                    </span>
                    <b>{detailRow.enrollment.classGroupName || "—"}</b>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[#727886]">
                      Biaya bulanan
                    </span>
                    <b>
                      {detailRow.enrollment.monthlyFee > 0
                        ? formatRupiahDisplay(detailRow.enrollment.monthlyFee)
                        : "—"}
                    </b>
                  </div>
                  <div>
                    <span className="block text-[11px] text-[#727886]">
                      Bulan mulai
                    </span>
                    <b>{formatMonthLabel(detailRow.enrollment.startMonth)}</b>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-[#e9ebf0] pt-4">
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 text-xs font-medium text-[#505563] hover:bg-[#f5f8fb]"
              >
                Tutup
              </button>

              {isApprovedRegistrationReadyForWhatsapp(detailRow) &&
                detailRow.enrollment &&
                (() => {
                  const waUrl = buildApprovedRegistrationWhatsappUrl({
                    guardianName: detailRow.guardianName,
                    studentName: detailRow.studentName,
                    phone: detailRow.phone,
                    programName: detailRow.programName,
                    classGroupName: detailRow.enrollment.classGroupName ?? "",
                    monthlyFee: detailRow.enrollment.monthlyFee,
                    startMonth: detailRow.enrollment.startMonth,
                  });
                  if (!waUrl) return null;
                  return (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#239b79] px-4 py-2 text-xs font-medium text-white hover:bg-[#1c8164]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Kirim Overview Teknis (WA)
                    </a>
                  );
                })()}

              {detailRow.status === "pending" && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailRow;
                      setDetailRow(null);
                      setRejectTarget(target);
                    }}
                    className="rounded-lg bg-[#fff1f1] px-4 py-2 text-xs font-medium text-[#b73943] hover:bg-[#ffe3e3]"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailRow;
                      setDetailRow(null);
                      setApproveRow(target);
                    }}
                    className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C]"
                  >
                    Setujui &amp; aktifkan
                  </button>
                </>
              )}
            </div>
          </section>
        </div>
      )}

      {/* 2. Approve Modal */}
      {approveRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141d27]/40 p-4 backdrop-blur-[2px]"
          onClick={() => !approvePending && setApproveRow(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="approve-registration-title"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <span className="block text-[10px] font-semibold tracking-[1.5px] text-[#9395a1]">
                  CRYGLE ACADEMY
                </span>
                <h2
                  id="approve-registration-title"
                  className="mt-1 text-lg font-semibold text-[#20232c]"
                >
                  Tinjau &amp; aktifkan pendaftaran
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setApproveRow(null)}
                aria-label="Tutup dialog"
                className="rounded-md p-1 text-[#9296a1] hover:text-[#20232c]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 rounded-xl bg-[#f4f8fb] p-4 text-xs">
              <b className="block text-sm font-semibold text-[#20232c]">
                {approveRow.studentName}
              </b>
              <p className="mt-0.5 text-[#727886]">
                {approveRow.programName} &middot; Wali:{" "}
                {approveRow.guardianName} ({approveRow.phone})
              </p>
            </div>

            <form action={approveFormAction} className="space-y-4">
              <input
                type="hidden"
                name="registrationId"
                value={approveRow.id}
              />

              {approveState.error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3.5 py-2.5 text-xs text-[#b44954]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{approveState.error}</span>
                </div>
              )}

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="approve-classGroupId"
                    className="text-xs font-medium text-[#626877]"
                  >
                    Kelompok kelas <span className="text-[#b73943]">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setCreateGroupOpen(true)}
                    className="text-[11px] font-medium text-[#235F9C] hover:text-[#1B4B7C]"
                  >
                    + Tambah kelompok kelas
                  </button>
                </div>
                <SelectField
                  id="approve-classGroupId"
                  name="classGroupId"
                  defaultValue=""
                  required
                  placeholder="Pilih kelompok kelas"
                  ariaLabel="Kelompok kelas"
                  options={[
                    { value: "", label: "Pilih kelompok kelas" },
                    ...workspace.classGroups.map((cg) => ({
                      value: cg.id,
                      label: `${cg.name}${cg.programName ? ` · ${cg.programName}` : ""}${cg.mentorName ? ` · ${cg.mentorName}` : ""}`,
                    })),
                  ]}
                  className="text-xs"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="approve-monthlyFee"
                    className="mb-1.5 block text-xs font-medium text-[#626877]"
                  >
                    Biaya bulanan (Rp) <span className="text-[#b73943]">*</span>
                  </label>
                  <input
                    id="approve-monthlyFee"
                    name="monthlyFee"
                    type="number"
                    min={1}
                    max={1000000000}
                    step={1}
                    required
                    placeholder="Contoh: 350000"
                    className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2.5 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                  />
                  <small className="mt-1 block text-[11px] text-[#727886]">
                    Rupiah bulat di atas 0.
                  </small>
                </div>

                <div>
                  <label
                    htmlFor="approve-startMonth"
                    className="mb-1.5 block text-xs font-medium text-[#626877]"
                  >
                    Bulan mulai <span className="text-[#b73943]">*</span>
                  </label>
                  <MonthPicker
                    id="approve-startMonth"
                    name="startMonth"
                    defaultValue={approveRow.defaultStartMonth}
                    required
                    ariaLabel="Bulan mulai"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-[#e1ebf4] bg-[#f4f8fb] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#53708d]">
                Setelah disimpan, pendaftaran dihubungkan ke data siswa,
                keikutsertaan menjadi <b>Aktif</b>, serta tercatat pada riwayat
                status dan audit log.
              </div>

              <div className="flex justify-end gap-2 border-t border-[#e9ebf0] pt-4">
                <button
                  type="button"
                  onClick={() => setApproveRow(null)}
                  className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 text-xs font-medium text-[#505563] hover:bg-[#f5f8fb]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={approvePending}
                  className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-60"
                >
                  {approvePending ? "Menyimpan..." : "Setujui & aktifkan"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* 3. Reject Confirmation Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141d27]/40 p-4 backdrop-blur-[2px]"
          onClick={() => !rejectPending && setRejectTarget(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-registration-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2
                id="reject-registration-title"
                className="text-lg font-semibold text-[#20232c]"
              >
                Tolak pendaftaran (Reject)
              </h2>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                aria-label="Tutup dialog"
                className="rounded-md p-1 text-[#9296a1] hover:text-[#20232c]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl bg-[#fff4f4] p-4 text-xs text-[#b44954]">
              <b className="block font-semibold">{rejectTarget.studentName}</b>
              <span className="mt-0.5 block">
                {rejectTarget.referenceCode} &middot; {rejectTarget.programName}
              </span>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#727886]">
              Status pendaftaran akan diubah menjadi <b>Reject</b> dan dicatat
              di audit log. Respons asli tetap tersimpan di kotak masuk.
            </p>

            <div className="mt-5 flex justify-end gap-2 border-t border-[#e9ebf0] pt-4">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 text-xs font-medium text-[#505563] hover:bg-[#f5f8fb]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={rejectPending}
                onClick={() => handleConfirmReject(rejectTarget)}
                className="rounded-lg bg-[#b73943] px-4 py-2 text-xs font-medium text-white hover:bg-[#9c2e37] disabled:opacity-60"
              >
                {rejectPending ? "Memproses..." : "Ya, tandai Reject"}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* 4. Minimal Create Class Group Modal */}
      {createGroupOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141d27]/40 p-4 backdrop-blur-[2px]"
          onClick={() => !groupPending && setCreateGroupOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-class-group-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <span className="block text-[10px] font-semibold tracking-[1.5px] text-[#9395a1]">
                  KELOMPOK KELAS
                </span>
                <h2
                  id="create-class-group-title"
                  className="mt-1 text-lg font-semibold text-[#20232c]"
                >
                  Tambah kelompok kelas
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateGroupOpen(false)}
                aria-label="Tutup dialog"
                className="rounded-md p-1 text-[#9296a1] hover:text-[#20232c]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {workspace.mentors.length === 0 ? (
              <div className="space-y-4 text-xs text-[#727886]">
                <div className="rounded-lg border border-[#f2d6b3] bg-[#fff8ef] p-3.5 text-[#9a6324]">
                  Belum ada akun Mentor yang aktif. Kelompok kelas memerlukan
                  mentor pengajar.
                </div>
                {isFounder && (
                  <Link
                    href="/dashboard/users"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#235F9C] px-4 py-2 font-medium text-white hover:bg-[#1B4B7C]"
                  >
                    Buka Pengguna &amp; peran
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            ) : (
              <form action={groupFormAction} className="space-y-4">
                {groupState.error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2.5 text-xs text-[#b44954]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{groupState.error}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="cg-name"
                    className="mb-1.5 block text-xs font-medium text-[#626877]"
                  >
                    Nama kelompok kelas{" "}
                    <span className="text-[#b73943]">*</span>
                  </label>
                  <input
                    id="cg-name"
                    name="name"
                    type="text"
                    required
                    maxLength={150}
                    placeholder="Contoh: Illustration Sabtu Pagi"
                    className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs outline-none focus:border-[#235F9C]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cg-programId"
                    className="mb-1.5 block text-xs font-medium text-[#626877]"
                  >
                    Program <span className="text-[#b73943]">*</span>
                  </label>
                  <SelectField
                    id="cg-programId"
                    name="programId"
                    defaultValue=""
                    required
                    placeholder="Pilih program"
                    ariaLabel="Program"
                    options={[
                      { value: "", label: "Pilih program" },
                      ...workspace.programs.map((p) => ({
                        value: p.id,
                        label: p.name,
                      })),
                    ]}
                    className="text-xs"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cg-mentorId"
                    className="mb-1.5 block text-xs font-medium text-[#626877]"
                  >
                    Mentor pengajar <span className="text-[#b73943]">*</span>
                  </label>
                  <SelectField
                    id="cg-mentorId"
                    name="mentorId"
                    defaultValue=""
                    required
                    placeholder="Pilih mentor"
                    ariaLabel="Mentor pengajar"
                    options={[
                      { value: "", label: "Pilih mentor" },
                      ...workspace.mentors.map((m) => ({
                        value: m.id,
                        label: `${m.fullName} (${m.email})`,
                      })),
                    ]}
                    className="text-xs"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cg-whatsappGroupUrl"
                    className="mb-1.5 block text-xs font-medium text-[#626877]"
                  >
                    Tautan undangan grup WhatsApp{" "}
                    <span className="text-[#9195a1]">(opsional)</span>
                  </label>
                  <input
                    id="cg-whatsappGroupUrl"
                    name="whatsappGroupUrl"
                    type="url"
                    placeholder="https://chat.whatsapp.com/..."
                    className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs outline-none focus:border-[#235F9C]"
                  />
                </div>

                <div className="flex justify-end gap-2 border-t border-[#e9ebf0] pt-4">
                  <button
                    type="button"
                    onClick={() => setCreateGroupOpen(false)}
                    className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 text-xs font-medium text-[#505563] hover:bg-[#f5f8fb]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={groupPending}
                    className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-60"
                  >
                    {groupPending ? "Menyimpan..." : "Simpan kelompok kelas"}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
