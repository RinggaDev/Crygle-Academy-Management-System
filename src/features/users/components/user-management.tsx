"use client";

import { useActionState, useState, useTransition } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Pencil,
  Plus,
  Power,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { SelectField } from "@/components/ui/pickers";
import { ROLE_LABELS } from "@/lib/permissions";
import {
  createUserAction,
  toggleUserEnabledAction,
  updateUserProfileAction,
  type ActionResult,
} from "../actions";
import type { ManagedUserRow } from "../queries";

const emptyResult: ActionResult = { ok: false, error: null };

export function UserManagement({
  users,
  currentUserId,
}: {
  users: ManagedUserRow[];
  currentUserId: string;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUserRow | null>(null);
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [togglePending, startToggleTransition] = useTransition();

  const [createState, createFormAction, createPending] = useActionState(
    async (prev: ActionResult, fd: FormData) => {
      const res = await createUserAction(prev, fd);
      if (res.ok) {
        setCreateOpen(false);
        setFeedback(res);
      }
      return res;
    },
    emptyResult
  );

  const [editState, editFormAction, editPending] = useActionState(
    async (prev: ActionResult, fd: FormData) => {
      const res = await updateUserProfileAction(prev, fd);
      if (res.ok) {
        setEditingUser(null);
        setFeedback(res);
      }
      return res;
    },
    emptyResult
  );

  function handleToggle(user: ManagedUserRow) {
    startToggleTransition(async () => {
      const res = await toggleUserEnabledAction(user.id, !user.is_enabled);
      setFeedback(res);
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="block text-[10px] font-semibold tracking-[1.5px] text-[#9395a1]">
            AKSES &amp; PENGGUNA
          </span>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#20232c]">
            Pengguna &amp; peran
          </h1>
          <p className="mt-1 text-xs text-[#727886]">
            Kelola akun Founder, Admin, dan profil Mentor. Setiap perubahan tercatat di audit log.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFeedback(null);
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-[#235F9C] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#1B4B7C]"
        >
          <Plus className="h-4 w-4" />
          Tambah pengguna
        </button>
      </div>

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

      <section className="overflow-hidden rounded-xl border border-[#e9ebf0] bg-white">
        <div className="flex items-center justify-between border-b border-[#f0f1f4] px-6 py-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#235F9C]" />
            <h2 className="text-sm font-semibold">Daftar akun</h2>
          </div>
          <span className="rounded-md bg-[#f4f6f9] px-2.5 py-1 text-[11px] font-medium text-[#727886]">
            {users.length} pengguna
          </span>
        </div>

        {users.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center text-[#727886]">
            <UserCheck className="mb-2 h-7 w-7 text-[#9195a1]" />
            <p className="text-sm font-medium text-[#20232c]">Belum ada pengguna</p>
            <p className="mt-1 text-xs">Tambahkan pengguna pertama dengan tombol di atas.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#f0f1f4] bg-[#fbfcfd] text-[10px] font-semibold tracking-wider text-[#9196a1]">
                  <th className="px-6 py-3">NAMA &amp; EMAIL</th>
                  <th className="px-6 py-3">PERAN</th>
                  <th className="px-6 py-3">STATUS</th>
                  <th className="px-6 py-3 text-right">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f2f6]">
                {users.map((u) => {
                  const isSelf = u.id === currentUserId;
                  return (
                    <tr key={u.id} className="hover:bg-[#fcfdfe]">
                      <td className="px-6 py-4">
                        <div className="font-semibold text-[#20232c]">
                          {u.full_name}{" "}
                          {isSelf && (
                            <span className="ml-1 text-[10px] font-normal text-[#727886]">
                              (Anda)
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#727886]">
                          {u.email}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex rounded-md border border-[#e7ecf1] bg-[#f8fafc] px-2.5 py-1 text-[11px] font-medium text-[#505563]">
                          {ROLE_LABELS[u.role]}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium ${
                            u.is_enabled
                              ? "bg-[#eaf8f1] text-[#218461]"
                              : "bg-[#fff5e9] text-[#b87b30]"
                          }`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          {u.is_enabled ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setFeedback(null);
                              setEditingUser(u);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#e0e3e9] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#505563] transition hover:bg-[#f5f8fb]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>

                          <button
                            type="button"
                            disabled={togglePending || (isSelf && u.is_enabled)}
                            onClick={() => handleToggle(u)}
                            title={
                              isSelf && u.is_enabled
                                ? "Tidak dapat menonaktifkan akun sendiri"
                                : undefined
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition disabled:cursor-not-allowed disabled:opacity-45 ${
                              u.is_enabled
                                ? "bg-[#fff1f1] text-[#b73943] hover:bg-[#ffe3e3]"
                                : "bg-[#eaf8f1] text-[#218461] hover:bg-[#d8f3e5]"
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                            {u.is_enabled ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create User Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141d27]/40 p-4 backdrop-blur-[2px]">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-user-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 id="create-user-title" className="text-lg font-semibold">
                Tambah pengguna baru
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Tutup modal"
                className="rounded-md p-1 text-[#9296a1] hover:text-[#20232c]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form action={createFormAction} className="space-y-4">
              {createState.error && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2.5 text-xs text-[#b44954]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{createState.error}</span>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#626877]">
                  Nama lengkap
                </label>
                <input
                  name="fullName"
                  type="text"
                  required
                  placeholder="Contoh: Raka Pratama"
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs outline-none focus:border-[#235F9C]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#626877]">
                  Email login
                </label>
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="raka@crygle.local"
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs outline-none focus:border-[#235F9C]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#626877]">
                  Kata sandi awal (min. 8 karakter)
                </label>
                <input
                  name="password"
                  type="password"
                  minLength={8}
                  required
                  placeholder="Minimal 8 karakter"
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs outline-none focus:border-[#235F9C]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#626877]">
                  Peran
                </label>
                <SelectField
                  name="role"
                  defaultValue="mentor"
                  ariaLabel="Peran pengguna baru"
                  options={[
                    { value: "mentor", label: "Mentor" },
                    { value: "admin", label: "Admin" },
                    { value: "founder", label: "Founder" },
                  ]}
                  className="text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#e9ebf0] pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 text-xs font-medium text-[#505563] hover:bg-[#f5f8fb]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={createPending}
                  className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-60"
                >
                  {createPending ? "Menyimpan..." : "Buat pengguna"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Edit User / Mentor Profile Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141d27]/40 p-4 backdrop-blur-[2px]">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-user-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 id="edit-user-title" className="text-lg font-semibold">
                Edit profil pengguna
              </h2>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                aria-label="Tutup modal"
                className="rounded-md p-1 text-[#9296a1] hover:text-[#20232c]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form action={editFormAction} className="space-y-4">
              <input type="hidden" name="targetId" value={editingUser.id} />

              {editState.error && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3 py-2.5 text-xs text-[#b44954]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{editState.error}</span>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#626877]">
                  Nama lengkap
                </label>
                <input
                  name="fullName"
                  type="text"
                  required
                  defaultValue={editingUser.full_name}
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs outline-none focus:border-[#235F9C]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#626877]">
                  Email login
                </label>
                <input
                  name="email"
                  type="email"
                  required
                  defaultValue={editingUser.email}
                  className="w-full rounded-lg border border-[#dfe2e9] px-3 py-2 text-xs outline-none focus:border-[#235F9C]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#626877]">
                  Peran
                </label>
                <SelectField
                  name="role"
                  defaultValue={editingUser.role}
                  ariaLabel="Peran pengguna"
                  options={[
                    { value: "mentor", label: "Mentor" },
                    { value: "admin", label: "Admin" },
                    { value: "founder", label: "Founder" },
                  ]}
                  className="text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#e9ebf0] pt-4">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-lg border border-[#e0e3e9] bg-white px-4 py-2 text-xs font-medium text-[#505563] hover:bg-[#f5f8fb]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={editPending}
                  className="rounded-lg bg-[#235F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#1B4B7C] disabled:opacity-60"
                >
                  {editPending ? "Menyimpan..." : "Simpan perubahan"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
