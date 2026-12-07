"use client";

import { useActionState, useState } from "react";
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
  FileSpreadsheet,
  History,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import {
  createClassGroupAction,
  type AdmissionsActionResult,
} from "@/features/admissions/actions";
import { INBOX_STATUS_FILTERS } from "@/features/admissions/constants";
import {
  resolveNeedsReviewAction,
  saveStudentEnrollmentAction,
  type StudentsActionResult,
} from "../actions";
import type {
  StudentEnrollmentRow,
  StudentsWorkspaceData,
} from "../queries";
import {
  ALL_ENROLLMENT_STATUSES,
  ENROLLMENT_STATUS_LABELS,
  getAllowedNextStatuses,
  isTerminalEnrollmentStatus,
  type EnrollmentStatus,
} from "../constants";

const emptyStudentsState: StudentsActionResult = { ok: false, error: null };
const emptyGroupState: AdmissionsActionResult = { ok: false, error: null };

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function formatRupiahDisplay(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDisplayDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const dt = new Date(`${isoDate}T12:00:00Z`);
  return dt.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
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

export function StudentsDirectory({
  workspace,
  currentFilters,
  isFounder,
}: {
  workspace: StudentsWorkspaceData;
  currentFilters: {
    q: string;
    status: string;
    classGroupId: string;
    programId: string;
    needsReview: boolean;
  };
  isFounder: boolean;
}) {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState(currentFilters.q);
  const [showNeedsReviewDrawer, setShowNeedsReviewDrawer] = useState(false);

  // Add / Edit Student modal state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<StudentEnrollmentRow | null>(
    null
  );
  const [statusDraft, setStatusDraft] = useState<EnrollmentStatus>("pending");
  const [selectedProgramId, setSelectedProgramId] = useState<string>("");
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [finishedOnDraft, setFinishedOnDraft] = useState<string>("");

  // Quick fix modal for "Needs Review" (STU-7)
  const [reviewFixRow, setReviewFixRow] = useState<StudentEnrollmentRow | null>(
    null
  );
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const [saveState, saveFormAction, savePending] = useActionState(
    async (prev: StudentsActionResult, fd: FormData) => {
      const res = await saveStudentEnrollmentAction(prev, fd);
      if (res.ok) {
        setFormModalOpen(false);
        setEditingRow(null);
        setFeedback({
          ok: true,
          message: res.message ?? "Perubahan berhasil disimpan.",
        });
      }
      return res;
    },
    emptyStudentsState
  );

  const [fixState, fixFormAction, fixPending] = useActionState(
    async (prev: StudentsActionResult, fd: FormData) => {
      const res = await resolveNeedsReviewAction(prev, fd);
      if (res.ok) {
        setReviewFixRow(null);
        setFeedback({
          ok: true,
          message:
            res.message ??
            "Kelompok kelas dan biaya bulanan berhasil dilengkapi.",
        });
      }
      return res;
    },
    emptyStudentsState
  );

  const [groupState, groupFormAction, groupPending] = useActionState(
    async (prev: AdmissionsActionResult, fd: FormData) => {
      const res = await createClassGroupAction(prev, fd);
      if (res.ok) {
        setCreateGroupOpen(false);
        if (res.classGroupId) {
          setSelectedGroupId(res.classGroupId);
        }
        setFeedback({
          ok: true,
          message: res.message ?? "Kelompok kelas berhasil ditambahkan.",
        });
      }
      return res;
    },
    emptyGroupState
  );

  function openAddStudentModal() {
    setEditingRow(null);
    setStatusDraft("pending");
    setSelectedProgramId(workspace.programs[0]?.id ?? "");
    setSelectedGroupId("");
    setFinishedOnDraft("");
    setFormModalOpen(true);
  }

  function openEditStudentModal(row: StudentEnrollmentRow) {
    setEditingRow(row);
    setStatusDraft(row.status);
    setSelectedProgramId(row.programId);
    setSelectedGroupId(row.classGroupId ?? "");
    setFinishedOnDraft(row.finishedOn ?? "");
    setFormModalOpen(true);
  }

  function handleStatusSelectChange(nextStatus: EnrollmentStatus) {
    setStatusDraft(nextStatus);
    if (isTerminalEnrollmentStatus(nextStatus)) {
      if (editingRow) {
        if (editingRow.status !== nextStatus && !editingRow.finishedOn) {
          setFinishedOnDraft(workspace.today);
        } else if (editingRow.finishedOn && !finishedOnDraft) {
          setFinishedOnDraft(editingRow.finishedOn);
        }
      } else if (!finishedOnDraft) {
        setFinishedOnDraft(workspace.today);
      }
    } else {
      setFinishedOnDraft("");
    }
  }

  function handleGroupSelectChange(nextGroupId: string) {
    setSelectedGroupId(nextGroupId);
    if (nextGroupId) {
      const grp = workspace.classGroups.find((cg) => cg.id === nextGroupId);
      if (grp?.programId) {
        setSelectedProgramId(grp.programId);
      }
    }
  }

  function navigateFilters(next: {
    q?: string;
    status?: string;
    classGroupId?: string;
    programId?: string;
    needsReview?: boolean;
    page?: number;
  }) {
    const params = new URLSearchParams();
    const q = (next.q ?? searchInput).trim();
    const status = next.status ?? currentFilters.status;
    const classGroupId = next.classGroupId ?? currentFilters.classGroupId;
    const programId = next.programId ?? currentFilters.programId;
    const needsReview = next.needsReview ?? currentFilters.needsReview;
    const page = next.page ?? 1;

    if (q) params.set("q", q);
    if (status && status !== "all") params.set("status", status);
    if (classGroupId) params.set("classGroup", classGroupId);
    if (programId) params.set("program", programId);
    if (needsReview) params.set("needsReview", "1");
    if (page > 1) params.set("page", String(page));

    const qs = params.toString();
    router.push(qs ? `/dashboard/students?${qs}` : "/dashboard/students");
  }

  const hasAnyActiveFilter =
    Boolean(currentFilters.q) ||
    currentFilters.status !== "all" ||
    Boolean(currentFilters.classGroupId) ||
    Boolean(currentFilters.programId) ||
    currentFilters.needsReview;

  const allowedFormStatuses = editingRow
    ? getAllowedNextStatuses(editingRow.status)
    : ALL_ENROLLMENT_STATUSES;

  const avatarTones = [
    "bg-[#eaf1f8] text-[#235F9C]",
    "bg-[#eaf8f1] text-[#218461]",
    "bg-[#fff5e9] text-[#b87b30]",
    "bg-[#f2effb] text-[#5e47a8]",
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
            Data siswa
          </h1>
          <p className="mt-1 text-xs text-[#727886]">
            Semua data siswa dan wali, tersusun dalam satu tempat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/dashboard/students/import"
            className="inline-flex items-center gap-2 rounded-lg border border-[#e0e3e9] bg-white px-3.5 py-2.5 text-xs font-medium text-[#505563] transition hover:bg-[#f5f8fb]"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#235F9C]" />
            Impor Excel
          </Link>

          <button
            type="button"
            onClick={openAddStudentModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#235F9C] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#1B4B7C]"
          >
            <Plus className="h-4 w-4" />
            Tambah siswa
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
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
            <span>{feedback.message}</span>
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

      {/* Pending Registrations Info Banner (matches prototype Data siswa banner) */}
      {workspace.stats.pendingCount > 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#dce8f5] bg-[#f4f8fc] px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#235F9C]" />
            <div className="text-xs text-[#304357]">
              <b className="font-semibold">
                {workspace.stats.pendingCount} pendaftaran menunggu persetujuan.
              </b>{" "}
              <span className="text-[#5c6f82]">
                Pilih kelas dan tarif untuk mengaktifkan siswa.
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/admissions"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#cfddee] bg-white px-3 py-2 text-xs font-medium text-[#235F9C] hover:bg-[#f8fbfe]"
            >
              Kotak masuk pendaftaran
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/daftar"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#cfddee] bg-white px-3 py-2 text-xs font-medium text-[#505563] hover:bg-[#f8fbfe]"
            >
              Form pendaftaran publik
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* Needs Review Banner & Dedicated Quick-Fix List (STU-7) */}
      {workspace.stats.needsReviewCount > 0 && (
        <section className="overflow-hidden rounded-xl border border-[#f2dcc0] bg-[#fffaf3]">
          <div className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#b87b30]" />
              <div className="text-xs">
                <b className="font-semibold text-[#7d5018]">
                  {workspace.stats.needsReviewCount} siswa aktif perlu ditinjau
                  (tarif Rp 0 atau kelas belum dipilih)
                </b>
                <p className="mt-0.5 text-[#8c6430]">
                  Lengkapi kelompok kelas dan biaya bulanan agar siswa keluar
                  dari daftar perlu ditinjau.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowNeedsReviewDrawer((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#e6c9a3] bg-white px-3 py-2 text-xs font-medium text-[#7d5018] hover:bg-[#fff6ea]"
              >
                {showNeedsReviewDrawer
                  ? "Sembunyikan daftar perlu ditinjau"
                  : "Lihat daftar perlu ditinjau"}
              </button>
              <button
                type="button"
                onClick={() =>
                  navigateFilters({
                    needsReview: !currentFilters.needsReview,
                    page: 1,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#b87b30] px-3 py-2 text-xs font-medium text-white hover:bg-[#9c6625]"
              >
                {currentFilters.needsReview
                  ? "Tampilkan semua siswa"
                  : "Filter perlu ditinjau"}
              </button>
            </div>
          </div>

          {showNeedsReviewDrawer && (
            <div className="border-t border-[#f2dcc0] bg-white">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#f0f1f4] bg-[#fbfcfd] text-[10px] font-semibold tracking-wider text-[#9196a1]">
                      <th className="px-5 py-3">NAMA SISWA</th>
                      <th className="px-5 py-3">PROGRAM</th>
                      <th className="px-5 py-3">KELOMPOK KELAS</th>
                      <th className="px-5 py-3">TARIF / BULAN</th>
                      <th className="px-5 py-3">BULAN MULAI</th>
                      <th className="px-5 py-3 text-right">AKSI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f2f6]">
                    {workspace.needsReviewRows.map((item) => (
                      <tr
                        key={item.enrollmentId}
                        className="hover:bg-[#fcfdfe]"
                      >
                        <td className="px-5 py-3.5">
                          <b className="block font-semibold text-[#20232c]">
                            {item.fullName}
                          </b>
                          <small className="text-[11px] text-[#727886]">
                            {item.phone}
                          </small>
                        </td>
                        <td className="px-5 py-3.5 text-[#505563]">
                          {item.programName}
                        </td>
                        <td className="px-5 py-3.5">
                          {item.classGroupName ? (
                            <span className="font-medium text-[#20232c]">
                              {item.classGroupName}
                            </span>
                          ) : (
                            <span className="inline-flex rounded-md bg-[#fff5e9] px-2 py-0.5 text-[11px] font-medium text-[#b87b30]">
                              Belum dipilih
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          {item.monthlyFee > 0 ? (
                            <span className="font-medium text-[#20232c]">
                              {formatRupiahDisplay(item.monthlyFee)}
                            </span>
                          ) : (
                            <span className="inline-flex rounded-md bg-[#fff5e9] px-2 py-0.5 text-[11px] font-medium text-[#b87b30]">
                              Perlu diisi
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-[#505563]">
                          {formatMonthLabel(item.startMonth)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setReviewFixRow(item)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#235F9C] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1B4B7C]"
                          >
                            Lengkapi kelas &amp; tarif
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Main Student List Panel */}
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
              aria-label="Cari nama atau WhatsApp siswa"
              placeholder="Cari nama siswa atau WhatsApp…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full border-0 bg-transparent py-2 text-xs text-[#20232c] outline-none"
            />
          </form>

          <select
            aria-label="Filter kelas"
            value={currentFilters.classGroupId}
            onChange={(e) =>
              navigateFilters({ classGroupId: e.target.value, page: 1 })
            }
            className="rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
          >
            <option value="">Semua kelas</option>
            {workspace.classGroups.map((cg) => (
              <option key={cg.id} value={cg.id}>
                {cg.name} · {cg.mentorName ?? "Belum ditentukan"}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter program"
            value={currentFilters.programId}
            onChange={(e) =>
              navigateFilters({ programId: e.target.value, page: 1 })
            }
            className="rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
          >
            <option value="">Semua program</option>
            {workspace.programs.map((pr) => (
              <option key={pr.id} value={pr.id}>
                {pr.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter status siswa"
            value={currentFilters.status}
            onChange={(e) =>
              navigateFilters({ status: e.target.value, page: 1 })
            }
            className="rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
          >
            {INBOX_STATUS_FILTERS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#dfe2e9] bg-[#fbfcfd] px-3 py-2 text-xs font-medium text-[#505563] select-none">
            <input
              type="checkbox"
              checked={currentFilters.needsReview}
              onChange={(e) =>
                navigateFilters({ needsReview: e.target.checked, page: 1 })
              }
              className="h-3.5 w-3.5 rounded accent-[#235F9C]"
            />
            Perlu ditinjau
          </label>

          {hasAnyActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                navigateFilters({
                  q: "",
                  status: "all",
                  classGroupId: "",
                  programId: "",
                  needsReview: false,
                  page: 1,
                });
              }}
              className="text-xs font-medium text-[#235F9C] hover:text-[#1B4B7C]"
            >
              Reset filter
            </button>
          )}

          <span className="ml-auto text-[11px] text-[#727886]">
            {workspace.pagination.totalFiltered} data
          </span>
        </div>

        {/* Table */}
        {workspace.rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center text-[#727886]">
            <Users className="mb-2.5 h-8 w-8 text-[#9195a1]" />
            <h3 className="text-sm font-semibold text-[#20232c]">
              Siswa tidak ditemukan
            </h3>
            <p className="mt-1 max-w-md text-xs">
              {workspace.stats.totalEnrollments > 0
                ? "Ubah kata kunci pencarian atau pilih Semua status / Semua kelas."
                : "Data yang ditambahkan atau diimpor akan tersimpan di dashboard Anda."}
            </p>
            {!hasAnyActiveFilter && (
              <button
                type="button"
                onClick={openAddStudentModal}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C]"
              >
                <Plus className="h-4 w-4" />
                Tambah siswa
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#f0f1f4] bg-[#fbfcfd] text-[10px] font-semibold tracking-wider text-[#9196a1]">
                  <th className="px-6 py-3">NAMA SISWA</th>
                  <th className="px-6 py-3">KELAS &amp; MENTOR</th>
                  <th className="px-6 py-3">WALI &amp; KONTAK</th>
                  <th className="px-6 py-3">TARIF / BULAN</th>
                  <th className="px-6 py-3">PENDAFTARAN &amp; DURASI</th>
                  <th className="px-6 py-3">STATUS</th>
                  <th className="px-6 py-3 text-right">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f2f6]">
                {workspace.rows.map((row, idx) => (
                  <tr key={row.enrollmentId} className="hover:bg-[#fcfdfe]">
                    {/* NAMA SISWA */}
                    <td className="px-6 py-4">
                      <div className="flex items-start gap-3">
                        <span
                          className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                            avatarTones[idx % avatarTones.length]
                          }`}
                        >
                          {initials(row.fullName)}
                        </span>
                        <div>
                          <b className="block font-semibold text-[#20232c]">
                            {row.fullName}
                          </b>
                          <small className="mt-0.5 block text-[11px] text-[#727886]">
                            {row.grade || "Kelas sekolah belum diisi"}
                          </small>
                          <small className="mt-0.5 block text-[11px] text-[#727886]">
                            {row.registrationReferenceCode
                              ? `Form ${row.registrationReferenceCode} · ${row.programName}`
                              : row.programName}
                          </small>
                        </div>
                      </div>
                    </td>

                    {/* KELAS & MENTOR */}
                    <td className="px-6 py-4">
                      <b className="block font-semibold text-[#20232c]">
                        {row.classGroupName || "Belum dipilih"}
                      </b>
                      <small className="mt-0.5 block text-[11px] text-[#727886]">
                        {row.classGroupId
                          ? (row.mentorName ?? "Belum ditentukan")
                          : row.programName}
                      </small>
                    </td>

                    {/* WALI & KONTAK */}
                    <td className="px-6 py-4">
                      <b className="block font-semibold text-[#20232c]">
                        {row.guardianName && row.guardianName !== "-"
                          ? row.guardianName
                          : "Belum diisi"}
                      </b>
                      <small className="mt-0.5 block text-[11px] text-[#727886]">
                        {row.phone || "Kontak belum diisi"}
                      </small>
                    </td>

                    {/* TARIF / BULAN */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      {row.monthlyFee > 0 ? (
                        <span className="font-semibold text-[#20232c]">
                          {formatRupiahDisplay(row.monthlyFee)}
                        </span>
                      ) : row.status === "active" ||
                        row.status === "pending" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-[#fff5e9] px-2.5 py-1 text-[11px] font-medium text-[#b87b30]">
                          <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          Perlu diisi
                        </span>
                      ) : (
                        <span className="text-[#727886]">Rp 0</span>
                      )}
                    </td>

                    {/* PENDAFTARAN & DURASI */}
                    <td className="px-6 py-4">
                      <small className="block text-[11px] text-[#727886]">
                        Daftar:{" "}
                        {row.registeredOn
                          ? formatDisplayDate(row.registeredOn)
                          : "Tanggal belum tercatat"}
                      </small>
                      <small className="mt-0.5 block text-[11px] text-[#727886]">
                        {row.courseStartedOn
                          ? `Mulai kelas: ${formatDisplayDate(row.courseStartedOn)}`
                          : `Bulan mulai: ${formatMonthLabel(row.startMonth)}`}
                      </small>
                      <b className="mt-0.5 block font-semibold text-[#20232c]">
                        {row.durationText}
                      </b>
                      {row.finishedOn && (
                        <small className="mt-0.5 block text-[11px] text-[#727886]">
                          {row.status === "graduated"
                            ? "Lulus"
                            : "Selesai / berhenti"}
                          : {formatDisplayDate(row.finishedOn)}
                        </small>
                      )}
                    </td>

                    {/* STATUS */}
                    <td className="px-6 py-4">
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={row.status} />
                        {row.needsReview && (
                          <span className="inline-flex rounded bg-[#fff5e9] px-2 py-0.5 text-[10px] font-semibold text-[#b87b30]">
                            Perlu ditinjau
                          </span>
                        )}
                      </div>
                    </td>

                    {/* AKSI */}
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        {row.needsReview && (
                          <button
                            type="button"
                            onClick={() => setReviewFixRow(row)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#fff5e9] px-2.5 py-1.5 text-[11px] font-semibold text-[#b87b30] hover:bg-[#fcedd8]"
                          >
                            Lengkapi tarif
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditStudentModal(row)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#235F9C] hover:text-[#1B4B7C]"
                        >
                          {row.status === "pending"
                            ? "Tinjau & aktifkan"
                            : "Edit"}
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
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
          <div className="flex items-center justify-between border-t border-[#f0f1f4] px-6 py-3.5 text-xs text-[#727886]">
            <span>
              Halaman {workspace.pagination.page} dari{" "}
              {workspace.pagination.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={workspace.pagination.page <= 1}
                onClick={() =>
                  navigateFilters({ page: workspace.pagination.page - 1 })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#e0e3e9] bg-white px-3 py-1.5 font-medium text-[#505563] disabled:opacity-40"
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
                className="inline-flex items-center gap-1 rounded-lg border border-[#e0e3e9] bg-white px-3 py-1.5 font-medium text-[#505563] disabled:opacity-40"
              >
                Berikutnya
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      <p className="text-[11px] leading-relaxed text-[#727886]">
        Pendaftaran yang pernah diubah menjadi Nonaktif tetap tersedia pada
        filter Nonaktif. Siswa Menunggu belum ditagih. Setiap perubahan status
        tercatat otomatis pada riwayat perubahan status dan audit{" "}
        {isFounder ? "log." : "sistem."}
      </p>

      {/* Add / Edit Student Modal (SPEC 2.2 & 2.3) */}
      {formModalOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !savePending && setFormModalOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={editingRow ? "Edit data siswa" : "Tambah siswa"}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#e9ebf0] bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="block text-[10px] font-semibold tracking-[1.5px] text-[#9395a1]">
                  CRYGLE ACADEMY
                </span>
                <h2 className="mt-1 text-lg font-semibold text-[#20232c]">
                  {editingRow ? "Edit data siswa" : "Tambah siswa"}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={() => setFormModalOpen(false)}
                className="rounded-lg p-1.5 text-[#727886] hover:bg-[#f4f6f9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {saveState.error && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3.5 py-2.5 text-xs text-[#b44954]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{saveState.error}</span>
              </div>
            )}

            <form
              key={editingRow?.enrollmentId ?? "new-student"}
              action={saveFormAction}
              className="mt-4 space-y-4"
            >
              <input
                type="hidden"
                name="enrollmentId"
                value={editingRow?.enrollmentId ?? ""}
              />

              <p className="text-xs leading-relaxed text-[#727886]">
                Data siswa, wali, kelas, dan biaya bulanan tersimpan terstruktur
                dengan riwayat status yang tidak dapat diubah.
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="mb-1.5 block font-medium text-[#3b404d]">
                    Nama lengkap siswa <span className="text-[#b73943]">*</span>
                  </span>
                  <input
                    name="fullName"
                    defaultValue={editingRow?.fullName ?? ""}
                    required
                    maxLength={200}
                    className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1.5 block font-medium text-[#3b404d]">
                    Kelas sekolah
                  </span>
                  <input
                    name="grade"
                    defaultValue={editingRow?.grade ?? ""}
                    placeholder="Contoh: 9C / 10 DKV"
                    maxLength={100}
                    className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1.5 block font-medium text-[#3b404d]">
                    Nama wali / orang tua{" "}
                    <span className="text-[#b73943]">*</span>
                  </span>
                  <input
                    name="guardianName"
                    defaultValue={
                      editingRow?.guardianName && editingRow.guardianName !== "-"
                        ? editingRow.guardianName
                        : ""
                    }
                    required
                    maxLength={200}
                    className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1.5 block font-medium text-[#3b404d]">
                    WhatsApp wali <span className="text-[#b73943]">*</span>
                  </span>
                  <input
                    name="phone"
                    type="tel"
                    defaultValue={editingRow?.phone ?? ""}
                    placeholder="62812…"
                    required
                    className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1.5 block font-medium text-[#3b404d]">
                    Program <span className="text-[#b73943]">*</span>
                  </span>
                  <select
                    name="programId"
                    value={selectedProgramId}
                    onChange={(e) => setSelectedProgramId(e.target.value)}
                    required
                    className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                  >
                    <option value="">Pilih program</option>
                    {workspace.programs.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="block text-xs">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="font-medium text-[#3b404d]">
                      Kelas kursus{" "}
                      {(statusDraft === "active" ||
                        statusDraft === "graduated") && (
                        <span className="text-[#b73943]">*</span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCreateGroupOpen(true)}
                      className="text-[11px] font-medium text-[#235F9C] hover:underline"
                    >
                      + Buat kelas baru
                    </button>
                  </div>
                  <select
                    name="classGroupId"
                    value={selectedGroupId}
                    onChange={(e) => handleGroupSelectChange(e.target.value)}
                    className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                  >
                    <option value="">Pilih kelas</option>
                    {workspace.classGroups.map((cg) => (
                      <option key={cg.id} value={cg.id}>
                        {cg.name} · {cg.mentorName ?? "Belum ditentukan"}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="block text-xs">
                  <span className="mb-1.5 block font-medium text-[#3b404d]">
                    Biaya bulanan (Rp){" "}
                    {statusDraft === "active" && (
                      <span className="text-[#b73943]">*</span>
                    )}
                  </span>
                  <input
                    name="monthlyFee"
                    type="number"
                    min="0"
                    max="1000000000"
                    step="1"
                    defaultValue={editingRow?.monthlyFee ?? 0}
                    required
                    className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1.5 block font-medium text-[#3b404d]">
                    Bulan mulai / tagihan pertama{" "}
                    <span className="text-[#b73943]">*</span>
                  </span>
                  <input
                    name="startMonth"
                    type="month"
                    defaultValue={
                      editingRow?.startMonth ?? workspace.today.slice(0, 7)
                    }
                    required
                    className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1.5 block font-medium text-[#3b404d]">
                    Status keikutsertaan{" "}
                    <span className="text-[#b73943]">*</span>
                  </span>
                  <select
                    name="status"
                    value={statusDraft}
                    onChange={(e) =>
                      handleStatusSelectChange(
                        e.target.value as EnrollmentStatus
                      )
                    }
                    className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                  >
                    {allowedFormStatuses.map((st) => (
                      <option key={st} value={st}>
                        {ENROLLMENT_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs">
                  <span className="mb-1.5 block font-medium text-[#3b404d]">
                    Tanggal pendaftaran
                  </span>
                  <input
                    name="registeredOn"
                    type="date"
                    defaultValue={
                      editingRow
                        ? (editingRow.registeredOn ?? "")
                        : workspace.today
                    }
                    className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1.5 block font-medium text-[#3b404d]">
                    Tanggal mulai mengikuti kelas
                  </span>
                  <input
                    name="courseStartedOn"
                    type="date"
                    defaultValue={editingRow?.courseStartedOn ?? ""}
                    className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                  />
                </label>

                {isTerminalEnrollmentStatus(statusDraft) && (
                  <label className="block text-xs">
                    <span className="mb-1.5 block font-medium text-[#3b404d]">
                      {statusDraft === "graduated"
                        ? "Tanggal lulus / selesai"
                        : "Tanggal selesai / berhenti"}{" "}
                      {statusDraft === "graduated" && (
                        <span className="text-[#b73943]">*</span>
                      )}
                    </span>
                    <input
                      name="finishedOn"
                      type="date"
                      value={finishedOnDraft}
                      onChange={(e) => setFinishedOnDraft(e.target.value)}
                      required={
                        statusDraft === "graduated" &&
                        !(
                          editingRow?.source === "import" &&
                          editingRow.status === "graduated"
                        )
                      }
                      className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                    />
                  </label>
                )}
              </div>

              {editingRow?.registrationId && (
                <div className="rounded-lg border border-[#dce8f5] bg-[#f4f8fc] px-3.5 py-2.5 text-xs text-[#304357]">
                  Pendaftaran publik: <b>{editingRow.programName}</b> ·{" "}
                  {editingRow.registrationReason || "Tujuan belum diisi"}
                </div>
              )}

              <p className="text-[11px] leading-relaxed text-[#727886]">
                Isi tanggal pendaftaran dan mulai kelas sesuai data sebenarnya
                (urutan: pendaftaran ≤ mulai kelas ≤ selesai). Data lama yang
                tanggal pastinya belum diketahui boleh dikosongkan; durasi akan
                memakai bulan mulai.
              </p>

              {/* Status History (SPEC 2.3) */}
              {editingRow && (
                <div className="rounded-xl border border-[#e9ebf0] bg-[#fbfcfd] p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#20232c]">
                    <History className="h-4 w-4 text-[#235F9C]" />
                    Riwayat perubahan status
                  </div>
                  {editingRow.statusHistory.length === 0 ? (
                    <p className="mt-2 text-xs text-[#727886]">
                      Belum ada riwayat perubahan status.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {editingRow.statusHistory.map((h) => (
                        <div
                          key={h.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#eef0f4] bg-white px-3 py-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[#727886]">
                              {h.fromStatus
                                ? ENROLLMENT_STATUS_LABELS[h.fromStatus]
                                : "Awal tercatat"}
                            </span>
                            <span className="text-[#9195a1]">→</span>
                            <StatusBadge status={h.toStatus} />
                            {h.finishedOn && (
                              <span className="text-[11px] text-[#727886]">
                                · Tanggal selesai:{" "}
                                {formatDisplayDate(h.finishedOn)}
                              </span>
                            )}
                          </div>
                          <small className="text-[11px] text-[#727886]">
                            {formatWibDateTime(h.changedAt)}
                          </small>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 border-t border-[#f0f1f4] pt-4">
                <button
                  type="button"
                  onClick={() => setFormModalOpen(false)}
                  className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 text-xs font-medium text-[#505563] hover:bg-[#f5f8fb]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savePending}
                  className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-60"
                >
                  {savePending
                    ? "Menyimpan…"
                    : editingRow
                      ? "Simpan perubahan"
                      : "Simpan siswa"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Quick Fix Needs Review Modal (STU-7) */}
      {reviewFixRow && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !fixPending && setReviewFixRow(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Lengkapi kelas dan tarif siswa"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#e9ebf0] bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="block text-[10px] font-semibold tracking-[1.5px] text-[#9395a1]">
                  PERLU DITINJAU
                </span>
                <h2 className="mt-1 text-lg font-semibold text-[#20232c]">
                  Lengkapi kelas &amp; biaya bulanan
                </h2>
              </div>
              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={() => setReviewFixRow(null)}
                className="rounded-lg p-1.5 text-[#727886] hover:bg-[#f4f6f9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 rounded-lg border border-[#f0f1f4] bg-[#fbfcfd] px-3.5 py-2.5 text-xs">
              <b className="block font-semibold text-[#20232c]">
                {reviewFixRow.fullName}
              </b>
              <span className="text-[#727886]">
                {reviewFixRow.programName} · Bulan mulai{" "}
                {formatMonthLabel(reviewFixRow.startMonth)}
              </span>
            </div>

            {fixState.error && (
              <div
                role="alert"
                className="mt-3 flex items-center gap-2 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3.5 py-2.5 text-xs text-[#b44954]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{fixState.error}</span>
              </div>
            )}

            <form action={fixFormAction} className="mt-4 space-y-4">
              <input
                type="hidden"
                name="enrollmentId"
                value={reviewFixRow.enrollmentId}
              />

              <div className="text-xs">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-medium text-[#3b404d]">
                    Kelompok kelas <span className="text-[#b73943]">*</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreateGroupOpen(true)}
                    className="text-[11px] font-medium text-[#235F9C] hover:underline"
                  >
                    + Buat kelas baru
                  </button>
                </div>
                <select
                  name="classGroupId"
                  defaultValue={reviewFixRow.classGroupId ?? ""}
                  required
                  className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                >
                  <option value="">Pilih kelompok kelas</option>
                  {workspace.classGroups.map((cg) => (
                    <option key={cg.id} value={cg.id}>
                      {cg.name} · {cg.mentorName ?? "Belum ditentukan"}
                    </option>
                  ))}
                </select>
              </div>

              <label className="block text-xs">
                <span className="mb-1.5 block font-medium text-[#3b404d]">
                  Biaya bulanan (Rp) <span className="text-[#b73943]">*</span>
                </span>
                <input
                  name="monthlyFee"
                  type="number"
                  min="1"
                  max="1000000000"
                  step="1"
                  defaultValue={
                    reviewFixRow.monthlyFee > 0 ? reviewFixRow.monthlyFee : ""
                  }
                  placeholder="Contoh: 450000"
                  required
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                />
              </label>

              <div className="flex items-center justify-end gap-2.5 border-t border-[#f0f1f4] pt-4">
                <button
                  type="button"
                  onClick={() => setReviewFixRow(null)}
                  className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 text-xs font-medium text-[#505563] hover:bg-[#f5f8fb]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={fixPending}
                  className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-60"
                >
                  {fixPending ? "Menyimpan…" : "Simpan kelas & tarif"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Minimal Create Class Group Modal */}
      {createGroupOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !groupPending && setCreateGroupOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Tambah kelompok kelas"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#e9ebf0] bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="block text-[10px] font-semibold tracking-[1.5px] text-[#9395a1]">
                  KELOMPOK KELAS
                </span>
                <h2 className="mt-1 text-lg font-semibold text-[#20232c]">
                  Tambah kelompok kelas
                </h2>
              </div>
              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={() => setCreateGroupOpen(false)}
                className="rounded-lg p-1.5 text-[#727886] hover:bg-[#f4f6f9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {groupState.error && (
              <div
                role="alert"
                className="mt-3 flex items-center gap-2 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3.5 py-2.5 text-xs text-[#b44954]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{groupState.error}</span>
              </div>
            )}

            <form action={groupFormAction} className="mt-4 space-y-4">
              <label className="block text-xs">
                <span className="mb-1.5 block font-medium text-[#3b404d]">
                  Nama kelompok kelas <span className="text-[#b73943]">*</span>
                </span>
                <input
                  name="name"
                  required
                  maxLength={150}
                  placeholder="Contoh: UI/UX Weekend A"
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                />
              </label>

              <label className="block text-xs">
                <span className="mb-1.5 block font-medium text-[#3b404d]">
                  Program <span className="text-[#b73943]">*</span>
                </span>
                <select
                  name="programId"
                  defaultValue={selectedProgramId || workspace.programs[0]?.id}
                  required
                  className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                >
                  {workspace.programs.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="mb-1.5 block font-medium text-[#3b404d]">
                  Mentor pengajar <span className="text-[#b73943]">*</span>
                </span>
                <select
                  name="mentorId"
                  required
                  className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                >
                  <option value="">Pilih mentor</option>
                  {workspace.mentors.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="mb-1.5 block font-medium text-[#3b404d]">
                  Tautan grup WhatsApp (opsional)
                </span>
                <input
                  name="whatsappGroupUrl"
                  type="url"
                  placeholder="https://chat.whatsapp.com/…"
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                />
              </label>

              <div className="flex items-center justify-end gap-2.5 border-t border-[#f0f1f4] pt-4">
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
                  {groupPending ? "Menyimpan…" : "Simpan kelompok kelas"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
