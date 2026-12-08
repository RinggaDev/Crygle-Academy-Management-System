import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { generateInvoicePdfBytes } from "./pdf";
import { buildInvoiceModel } from "./rules";

describe("Invoice PDF generation with pdf-lib (T5-4, PAY-12)", () => {
  it("T5-4 generates a valid 1-page A4 PDF with academy settings and paid invoice data", async () => {
    const model = buildInvoiceModel({
      billId: "b5000000-0000-4000-8000-000000000001",
      invoiceNumber: "INV-202612-60000000",
      studentName: "Citra Wijaya",
      guardianName: "Hadi Wijaya",
      programName: "UI/UX Design",
      classGroupName: "UI/UX Evening B",
      month: "2026-12-01",
      amount: 450000,
      paidAmount: 450000,
      isOpening: false,
      createdAt: "2026-12-01T02:00:00Z",
      settledAt: "2026-12-07T04:00:00Z",
      paymentDates: ["2026-12-07"],
      paymentMethods: ["Transfer bank"],
      settings: {
        name: "Crygle Academy",
        address: "Jl. Contoh Kreatif No. 10, Jakarta Selatan",
        phone: "081200000000",
        email: "hello@crygle.local",
        founder: "Demo Founder",
        founderRole: "Founder",
      },
    });

    const bytes = await generateInvoicePdfBytes(model);
    expect(bytes.byteLength).toBeGreaterThan(1000);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");

    const parsedDoc = await PDFDocument.load(bytes);
    expect(parsedDoc.getPageCount()).toBe(1);
  });
});
