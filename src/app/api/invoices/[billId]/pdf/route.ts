import { NextResponse } from "next/server";
import { AuthorizationError, requireActionPermission } from "@/lib/auth";
import { getPaidInvoiceModelByBillId } from "@/features/payments/queries";
import { generateInvoicePdfBytes } from "@/features/payments/pdf";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ billId: string }> }
) {
  try {
    await requireActionPermission("payments:record");

    const { billId } = await context.params;
    const result = await getPaidInvoiceModelByBillId(billId);

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    const pdfBytes = await generateInvoicePdfBytes(result.model);
    const safeFilename = `Invoice-${result.model.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, "-")}.pdf`;

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${safeFilename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      const status = err.code === "UNAUTHENTICATED" ? 401 : 403;
      return NextResponse.json({ error: err.message }, { status });
    }
    return NextResponse.json(
      { error: "Gagal membuat PDF invoice." },
      { status: 500 }
    );
  }
}
