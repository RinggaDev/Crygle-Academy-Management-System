"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BookOpen,
  Building2,
  CheckCircle2,
  Plus,
  Power,
} from "lucide-react";
import {
  createProgramAction,
  toggleProgramActiveAction,
  updateAppSettingsAction,
  type SettingsActionResult,
} from "../actions";
import type { SettingsWorkspaceData } from "../queries";

const initialResult: SettingsActionResult = { ok: false, error: null };

export function SettingsWorkspace({
  workspace,
}: {
  workspace: SettingsWorkspaceData;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"programs" | "course">("programs");
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [togglePending, startToggleTransition] = useTransition();

  const [createProgramState, createProgramFormAction, createProgramPending] =
    useActionState(async (prev: SettingsActionResult, formData: FormData) => {
      const res = await createProgramAction(prev, formData);
      if (res.ok) {
        setNotice(res.message ?? "Program berhasil ditambahkan.");
        setActionError(null);
        router.refresh();
      }
      return res;
    }, initialResult);

  const [settingsState, settingsFormAction, settingsPending] = useActionState(
    async (prev: SettingsActionResult, formData: FormData) => {
      const res = await updateAppSettingsAction(prev, formData);
      if (res.ok) {
        setNotice(res.message ?? "Pengaturan kursus disimpan.");
        setActionError(null);
        router.refresh();
      }
      return res;
    },
    initialResult
  );

  function handleToggleProgram(programId: string, nextActive: boolean) {
    setNotice(null);
    setActionError(null);
    startToggleTransition(async () => {
      const res = await toggleProgramActiveAction(programId, nextActive);
      if (!res.ok) {
        setActionError(res.error ?? "Gagal mengubah status program.");
        return;
      }
      setNotice(res.message ?? "Status program diperbarui.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#20232c]">
          Pengaturan
        </h1>
        <p className="mt-0.5 text-xs text-[#727886]">
          Kelola daftar program kursus dan identitas kursus untuk dokumen invoice serta laporan (khusus Founder).
        </p>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#bde6d6] bg-[#eefaf4] px-4 py-3 text-xs font-medium text-[#1f6d50]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[#edc8cc] bg-[#fff4f4] px-4 py-3 text-xs font-medium text-[#b44954]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#e9ebf0] bg-white p-1.5 text-xs">
        <button
          type="button"
          onClick={() => {
            setActiveTab("programs");
            setNotice(null);
            setActionError(null);
          }}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 font-medium transition ${
            activeTab === "programs"
              ? "bg-[#f0f5fa] text-[#235F9C]"
              : "text-[#6c717e] hover:bg-[#f7f8fa]"
          }`}
        >
          <BookOpen className="h-4 w-4" />
          Program
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab("course");
            setNotice(null);
            setActionError(null);
          }}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 font-medium transition ${
            activeTab === "course"
              ? "bg-[#f0f5fa] text-[#235F9C]"
              : "text-[#6c717e] hover:bg-[#f7f8fa]"
          }`}
        >
          <Building2 className="h-4 w-4" />
          Identitas kursus
        </button>
      </div>

      {activeTab === "programs" && (
        <div className="grid gap-5 lg:grid-cols-3">
          <section className="rounded-xl border border-[#e9ebf0] bg-white p-5 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#20232c]">
                  Daftar program kursus
                </h2>
                <p className="text-xs text-[#727886]">
                  Program tidak pernah dihapus untuk menjaga riwayat siswa. Nonaktifkan agar tidak muncul di pilihan formulir baru.
                </p>
              </div>
              <span className="rounded-md bg-[#f4f6f9] px-2.5 py-1 text-[11px] font-medium text-[#5e6879]">
                {workspace.programs.length} program
              </span>
            </div>

            <div className="divide-y divide-[#eef1f6] rounded-xl border border-[#e9ebf0]">
              {workspace.programs.map((program) => (
                <div
                  key={program.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-semibold text-[#20232c]">
                      {program.name}
                    </span>
                    <span
                      className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        program.isActive
                          ? "bg-[#eaf8f1] text-[#218461]"
                          : "bg-[#f4f5f7] text-[#727886]"
                      }`}
                    >
                      {program.isActive ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={togglePending}
                    onClick={() =>
                      handleToggleProgram(program.id, !program.isActive)
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                      program.isActive
                        ? "border-[#e6d5d7] bg-[#fff8f8] text-[#b44954] hover:bg-[#ffefef]"
                        : "border-[#cde9dc] bg-[#f3fbf7] text-[#218461] hover:bg-[#e6f7ef]"
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {program.isActive ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                </div>
              ))}
              {workspace.programs.length === 0 && (
                <p className="px-4 py-6 text-center text-xs text-[#727886]">
                  Belum ada program terdaftar.
                </p>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-[#e9ebf0] bg-white p-5">
            <h2 className="text-sm font-semibold text-[#20232c]">
              Tambah program baru
            </h2>
            <p className="mt-0.5 text-xs text-[#727886]">
              Program baru otomatis berstatus Aktif dan tercatat di audit log.
            </p>

            <form action={createProgramFormAction} className="mt-4 space-y-3">
              {createProgramState.error && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2 text-xs text-[#b44954]"
                >
                  {createProgramState.error}
                </div>
              )}

              <label className="block text-xs">
                <span className="mb-1.5 block font-medium text-[#3b404d]">
                  Nama program <span className="text-[#b73943]">*</span>
                </span>
                <input
                  name="name"
                  type="text"
                  required
                  maxLength={100}
                  placeholder="Contoh: Motion Graphics"
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                />
              </label>

              <button
                type="submit"
                disabled={createProgramPending}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                {createProgramPending ? "Menyimpan..." : "Tambah program"}
              </button>
            </form>
          </section>
        </div>
      )}

      {activeTab === "course" && (
        <section className="rounded-xl border border-[#e9ebf0] bg-white p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[#20232c]">
              Identitas kursus
            </h2>
            <p className="text-xs text-[#727886]">
              Informasi ini digunakan pada invoice PDF pembayaran dan laporan bulanan.
            </p>
          </div>

          <form action={settingsFormAction} className="space-y-4">
            {settingsState.error && (
              <div
                role="alert"
                className="rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2 text-xs text-[#b44954]"
              >
                {settingsState.error}
              </div>
            )}

            <label className="block text-xs">
              <span className="mb-1.5 block font-medium text-[#3b404d]">
                Nama kursus <span className="text-[#b73943]">*</span>
              </span>
              <input
                name="courseName"
                type="text"
                required
                maxLength={150}
                defaultValue={workspace.appSettings.courseName}
                className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="mb-1.5 block font-medium text-[#3b404d]">
                  Alamat / keterangan
                </span>
                <textarea
                  name="address"
                  rows={3}
                  maxLength={500}
                  defaultValue={workspace.appSettings.address}
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                />
              </label>

              <label className="block text-xs">
                <span className="mb-1.5 block font-medium text-[#3b404d]">
                  Informasi rekening pembayaran
                </span>
                <textarea
                  name="bank"
                  rows={3}
                  maxLength={500}
                  defaultValue={workspace.appSettings.bank}
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="mb-1.5 block font-medium text-[#3b404d]">
                  Nomor kontak kursus
                </span>
                <input
                  name="phone"
                  type="text"
                  maxLength={50}
                  defaultValue={workspace.appSettings.phone}
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                />
              </label>

              <label className="block text-xs">
                <span className="mb-1.5 block font-medium text-[#3b404d]">
                  Email kursus
                </span>
                <input
                  name="email"
                  type="email"
                  maxLength={150}
                  defaultValue={workspace.appSettings.email}
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                />
              </label>

              <label className="block text-xs">
                <span className="mb-1.5 block font-medium text-[#3b404d]">
                  Nama penanggung jawab invoice
                </span>
                <input
                  name="founderName"
                  type="text"
                  maxLength={150}
                  defaultValue={workspace.appSettings.founderName}
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                />
              </label>

              <label className="block text-xs">
                <span className="mb-1.5 block font-medium text-[#3b404d]">
                  Jabatan penanggung jawab
                </span>
                <input
                  name="founderRole"
                  type="text"
                  maxLength={150}
                  defaultValue={workspace.appSettings.founderRole}
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs text-[#20232c] outline-none focus:border-[#235F9C]"
                />
              </label>
            </div>

            <div className="flex justify-end border-t border-[#e9ebf0] pt-4">
              <button
                type="submit"
                disabled={settingsPending}
                className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-60"
              >
                {settingsPending ? "Menyimpan..." : "Simpan pengaturan"}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
