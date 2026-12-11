"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Send } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { SelectField } from "@/components/ui/pickers";
import { PROGRAMS, SESSION_MODES } from "@/features/admissions/constants";

interface SubmitResponse {
  ok: boolean;
  error?: string;
  fieldErrors?: Partial<Record<string, string>>;
}

export function PublicRegistrationForm() {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<string, string>>
  >({});
  const [submittedInfo, setSubmittedInfo] = useState<{
    studentName: string;
    program: string;
  } | null>(null);
  const [program, setProgram] = useState("");
  const [mode, setMode] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});

    const form = event.currentTarget;
    const formData = new FormData(form);

    const payload = {
      studentName: String(formData.get("studentName") ?? ""),
      guardianName: String(formData.get("guardianName") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      program: String(formData.get("program") ?? ""),
      grade: String(formData.get("grade") ?? ""),
      mode: String(formData.get("mode") ?? ""),
      email: String(formData.get("email") ?? ""),
      reason: String(formData.get("reason") ?? ""),
      consentGiven: formData.get("consentGiven") === "on",
    };

    try {
      const response = await fetch("/api/daftar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = (await response.json()) as SubmitResponse;

      if (!response.ok || !result.ok) {
        setError(
          result.error ??
            "Pendaftaran belum dapat dikirim. Mohon periksa kembali data Anda."
        );
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }

      form.reset();
      setProgram("");
      setMode("");
      setConsentGiven(false);
      setSubmittedInfo({
        studentName: payload.studentName.trim(),
        program: payload.program,
      });
    } catch {
      setError(
        "Gagal terhubung ke server. Periksa koneksi internet Anda lalu coba lagi."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (submittedInfo) {
    return (
      <section
        role="status"
        className="rounded-2xl border border-[#cde9dc] bg-white p-7 text-center shadow-xs sm:p-9"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#eaf8f1] text-[#239b79]">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-xl font-semibold text-[#20232c]">
          Terima kasih! Pendaftaran berhasil diterima.
        </h2>
        <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#727886] sm:text-[13px]">
          Data pendaftaran untuk{" "}
          <b className="font-semibold text-[#20232c]">
            {submittedInfo.studentName}
          </b>{" "}
          pada program{" "}
          <b className="font-semibold text-[#235F9C]">
            {submittedInfo.program}
          </b>{" "}
          telah tersimpan dengan status <b>Menunggu</b>. Tim Crygle Academy akan
          menghubungi nomor WhatsApp wali setelah peninjauan kelas selesai.
        </p>

        <div className="mt-6">
          <button
            type="button"
            onClick={() => {
              setSubmittedInfo(null);
              setError(null);
              setFieldErrors({});
            }}
            className="inline-flex items-center justify-center rounded-lg border border-[#e0e3e9] bg-white px-4 py-2.5 text-xs font-medium text-[#505563] transition hover:bg-[#f5f8fb]"
          >
            Daftarkan siswa atau program lain
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-[#e9ebf0] bg-white p-6 shadow-xs sm:p-8">
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-4 py-3 text-xs text-[#b44954]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="studentName"
              className="mb-1.5 block text-xs font-medium text-[#626877]"
            >
              Nama lengkap siswa <span className="text-[#b73943]">*</span>
            </label>
            <input
              id="studentName"
              name="studentName"
              type="text"
              required
              maxLength={200}
              placeholder="Contoh: Rafi Pratama"
              aria-invalid={Boolean(fieldErrors.studentName)}
              className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2.5 text-xs text-[#20232c] outline-none transition focus:border-[#235F9C] focus:ring-3 focus:ring-[#f0f5fa]"
            />
            {fieldErrors.studentName && (
              <p className="mt-1 text-[11px] text-[#b44954]">
                {fieldErrors.studentName}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="guardianName"
              className="mb-1.5 block text-xs font-medium text-[#626877]"
            >
              Nama wali / orang tua <span className="text-[#b73943]">*</span>
            </label>
            <input
              id="guardianName"
              name="guardianName"
              type="text"
              required
              maxLength={200}
              placeholder="Contoh: Sinta Pratama"
              aria-invalid={Boolean(fieldErrors.guardianName)}
              className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2.5 text-xs text-[#20232c] outline-none transition focus:border-[#235F9C] focus:ring-3 focus:ring-[#f0f5fa]"
            />
            {fieldErrors.guardianName && (
              <p className="mt-1 text-[11px] text-[#b44954]">
                {fieldErrors.guardianName}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="phone"
              className="mb-1.5 block text-xs font-medium text-[#626877]"
            >
              Nomor WhatsApp wali <span className="text-[#b73943]">*</span>
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              inputMode="tel"
              required
              placeholder="Contoh: 081234567890"
              aria-invalid={Boolean(fieldErrors.phone)}
              className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2.5 text-xs text-[#20232c] outline-none transition focus:border-[#235F9C] focus:ring-3 focus:ring-[#f0f5fa]"
            />
            <small className="mt-1 block text-[11px] text-[#727886]">
              9 sampai 15 digit angka aktif WhatsApp.
            </small>
            {fieldErrors.phone && (
              <p className="mt-1 text-[11px] text-[#b44954]">
                {fieldErrors.phone}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="program"
              className="mb-1.5 block text-xs font-medium text-[#626877]"
            >
              Program pilihan <span className="text-[#b73943]">*</span>
            </label>
            <SelectField
              id="program"
              name="program"
              value={program}
              onValueChange={setProgram}
              required
              placeholder="Pilih program kursus"
              ariaLabel="Program pilihan"
              options={PROGRAMS.map((p) => ({ value: p, label: p }))}
              className="text-xs"
            />
            {fieldErrors.program && (
              <p className="mt-1 text-[11px] text-[#b44954]">
                {fieldErrors.program}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="grade"
              className="mb-1.5 block text-xs font-medium text-[#626877]"
            >
              Kelas / sekolah <span className="text-[#9195a1]">(opsional)</span>
            </label>
            <input
              id="grade"
              name="grade"
              type="text"
              maxLength={100}
              placeholder="Contoh: SMP 8 / SMA 10 / Kuliah"
              className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2.5 text-xs text-[#20232c] outline-none transition focus:border-[#235F9C] focus:ring-3 focus:ring-[#f0f5fa]"
            />
          </div>

          <div>
            <label
              htmlFor="mode"
              className="mb-1.5 block text-xs font-medium text-[#626877]"
            >
              Preferensi belajar{" "}
              <span className="text-[#9195a1]">(opsional)</span>
            </label>
            <SelectField
              id="mode"
              name="mode"
              value={mode}
              onValueChange={setMode}
              placeholder="Belum ditentukan"
              ariaLabel="Preferensi belajar"
              options={[
                { value: "", label: "Belum ditentukan" },
                ...SESSION_MODES.map((m) => ({ value: m.value, label: m.label })),
              ]}
              className="text-xs"
            />
            {fieldErrors.mode && (
              <p className="mt-1 text-[11px] text-[#b44954]">
                {fieldErrors.mode}
              </p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="email"
              className="mb-1.5 block text-xs font-medium text-[#626877]"
            >
              Email wali <span className="text-[#9195a1]">(opsional)</span>
            </label>
            <input
              id="email"
              name="email"
              type="email"
              maxLength={200}
              placeholder="Contoh: wali@contoh.id"
              aria-invalid={Boolean(fieldErrors.email)}
              className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2.5 text-xs text-[#20232c] outline-none transition focus:border-[#235F9C] focus:ring-3 focus:ring-[#f0f5fa]"
            />
            {fieldErrors.email && (
              <p className="mt-1 text-[11px] text-[#b44954]">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="reason"
              className="mb-1.5 block text-xs font-medium text-[#626877]"
            >
              Tujuan belajar / alasan bergabung{" "}
              <span className="text-[#9195a1]">(opsional)</span>
            </label>
            <textarea
              id="reason"
              name="reason"
              rows={3}
              maxLength={1000}
              placeholder="Ceritakan minat siswa atau tujuan mengikuti kelas ini..."
              className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2.5 text-xs text-[#20232c] outline-none transition focus:border-[#235F9C] focus:ring-3 focus:ring-[#f0f5fa]"
            />
          </div>
        </div>

        <div className="rounded-xl border border-[#e9ebf0] bg-[#fbfcfd] p-4">
          <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-[#505563]">
            <input
              type="hidden"
              name="consentGiven"
              value={consentGiven ? "on" : ""}
            />
            <Checkbox
              checked={consentGiven}
              onCheckedChange={(checked) => setConsentGiven(Boolean(checked))}
              aria-label="Persetujuan pendaftaran"
              className="mt-0.5"
            />
            <span>
              Saya menyetujui bahwa data pada formulir ini benar dan dapat
              disimpan oleh <b>Crygle Academy</b> untuk keperluan peninjauan
              pendaftaran siswa baru serta komunikasi administrasi kelas.{" "}
              <span className="text-[#b73943]">*</span>
            </span>
          </label>
          {fieldErrors.consentGiven && (
            <p className="mt-2 text-[11px] text-[#b44954]">
              {fieldErrors.consentGiven}
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-[#e9ebf0] pt-4 sm:flex-row sm:items-center">
          <p className="text-[11px] text-[#727886]">
            Kolom bertanda <span className="text-[#b73943]">*</span> wajib diisi.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#235F9C] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#1B4B7C] disabled:cursor-wait disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" />
            {submitting ? "Mengirim pendaftaran..." : "Kirim pendaftaran"}
          </button>
        </div>
      </form>
    </section>
  );
}
