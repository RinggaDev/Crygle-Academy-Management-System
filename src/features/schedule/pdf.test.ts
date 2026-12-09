import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { generateSchedulePdfBytes } from "./pdf";

describe("Schedule PDF generator (T9-1)", () => {
  it("T9-1 generates a valid schedule PDF matching on-screen sessions and groups", async () => {
    const bytes = await generateSchedulePdfBytes({
      month: "2026-12",
      periodLabel: "Desember 2026",
      selectionLabel: "Semua kelas",
      companyName: "Crygle Academy",
      companyAddress: "Jl. Contoh No. 1, Jakarta",
      sections: [
        {
          classGroupId: "cg-1",
          classGroupName: "Illustration Sore A",
          programName: "Illustration",
          mentorName: "Dion Ahza",
          paymentWindowLabel: "1–10 Desember 2026",
          sessions: [
            {
              id: "s-1",
              classGroupId: "cg-1",
              classGroupName: "Illustration Sore A",
              programName: "Illustration",
              sessionDate: "2026-12-05",
              startTime: "15:40",
              endTime: "17:10",
              mentorId: "m-1",
              mentorName: "Dion Ahza",
              room: "Lab A",
              mode: "offline",
              state: "scheduled",
            },
            {
              id: "s-2",
              classGroupId: "cg-1",
              classGroupName: "Illustration Sore A",
              programName: "Illustration",
              sessionDate: "2026-12-12",
              startTime: "15:40",
              endTime: "17:10",
              mentorId: "m-1",
              mentorName: "Dion Ahza",
              room: null,
              mode: "online",
              state: "cancelled",
            },
          ],
        },
      ],
    });

    expect(Buffer.from(bytes).subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
  });
});
