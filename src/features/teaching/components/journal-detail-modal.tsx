"use client";

import { X } from "lucide-react";
import { ATTENDANCE_LABELS, JOURNAL_STATE_LABELS } from "../constants";
import type { TeachingJournalEntry } from "../queries";
import { buildJournalBroadcastMessage } from "../rules";

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function formatDateId(ymd: string): string {
  const dt = new Date(`${ymd}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return ymd;
  return `${dt.getUTCDate()} ${MONTH_NAMES[dt.getUTCMonth()] ?? ""} ${dt.getUTCFullYear()}`;
}

export function JournalDetailModal({
  journal,
  onClose,
}: {
  journal: TeachingJournalEntry;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Detail jurnal pembelajaran"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#eef1f6] pb-4">
          <div>
            <span className="text-[10px] font-semibold tracking-wider text-[#235F9C] uppercase">
              Jurnal pembelajaran
            </span>
            <h2 className="mt-0.5 text-lg font-semibold text-[#20232c]">
              {journal.classGroupName}
            </h2>
            <p className="mt-0.5 text-xs text-[#727886]">
              {formatDateId(journal.sessionDate)} · {journal.startTime}–
              {journal.endTime} WIB · {journal.mentorName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail"
            className="rounded-lg p-1 text-[#727886] hover:bg-[#f4f6fa]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-2">
          <span
            className={`inline-flex items-center rounded-md px-2.5 py-1 text-[11px] font-medium ${
              journal.state === "submitted"
                ? "bg-[#eaf8f1] text-[#218461]"
                : "bg-[#fff5e9] text-[#b87b30]"
            }`}
          >
            {JOURNAL_STATE_LABELS[journal.state]}
          </span>
          {journal.teachingHours && (
            <span className="rounded-md bg-[#eef3f9] px-2.5 py-1 text-[11px] font-medium text-[#235F9C]">
              {journal.teachingHours}
            </span>
          )}
        </div>

        <dl className="mt-4 grid gap-3 rounded-xl border border-[#e9ebf0] bg-[#fafbfd] p-4 text-xs sm:grid-cols-2">
          {[
            ["Materi", journal.material],
            ["Sub materi", journal.submaterial],
            ["Indikator sukses", journal.indicator],
            ["Jumlah JP", journal.teachingHours],
            ["Kendala", journal.obstacle],
            ["Penanganan", journal.solution],
            ["Catatan untuk wali", journal.note],
          ].map(([label, val]) => (
            <div key={label} className={label === "Indikator sukses" ? "sm:col-span-2" : ""}>
              <dt className="text-[11px] font-medium text-[#727886]">{label}</dt>
              <dd className="mt-0.5 whitespace-pre-wrap text-[#20232c]">
                {val || "—"}
              </dd>
            </div>
          ))}
        </dl>

        <div className="mt-5">
          <h3 className="text-xs font-semibold text-[#20232c]">
            Daftar hadir ({journal.roster.length} peserta)
          </h3>
          <div className="mt-2 divide-y divide-[#eef1f6] rounded-xl border border-[#e9ebf0]">
            {journal.roster.map((st) => {
              const status = journal.attendance[st.enrollmentId];
              return (
                <div
                  key={st.enrollmentId}
                  className="flex items-center justify-between px-3.5 py-2 text-xs"
                >
                  <span className="text-[#20232c]">{st.studentName}</span>
                  <span className="font-medium text-[#304357]">
                    {status ? ATTENDANCE_LABELS[status] : "Belum diisi"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {journal.revisions.length > 0 && (
          <div className="mt-5 space-y-2">
            <h3 className="text-xs font-semibold text-[#20232c]">
              Riwayat perubahan ({journal.revisions.length})
            </h3>
            {journal.revisions.map((rev) => {
              const prevPreview = buildJournalBroadcastMessage({
                classGroupName: journal.classGroupName,
                sessionDate: journal.sessionDate,
                startTime: journal.startTime,
                endTime: journal.endTime,
                mentorName: journal.mentorName,
                material: rev.snapshot.material ?? "",
                submaterial: rev.snapshot.submaterial ?? "",
                indicator: rev.snapshot.indicator ?? "",
                obstacle: rev.snapshot.obstacle,
                solution: rev.snapshot.solution,
                note: rev.snapshot.note,
                roster: journal.roster,
                attendance: rev.snapshot.attendance ?? {},
              });
              return (
                <details
                  key={rev.id}
                  className="rounded-xl border border-[#e9ebf0] bg-[#fafbfd] p-3 text-xs"
                >
                  <summary className="cursor-pointer font-medium text-[#20232c]">
                    {rev.reason}{" "}
                    <span className="font-normal text-[#727886]">
                      ·{" "}
                      {new Date(rev.changedAt).toLocaleString("id-ID", {
                        timeZone: "Asia/Jakarta",
                      })}{" "}
                      WIB
                    </span>
                  </summary>
                  <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-lg border border-[#e9ebf0] bg-white p-3 text-[11px] text-[#304357]">
                    {prevPreview}
                  </pre>
                </details>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
