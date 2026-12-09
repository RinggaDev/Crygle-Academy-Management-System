import { NextResponse } from "next/server";
import { AuthorizationError, requireActionPermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loadMonthlyExportPayload } from "@/features/finance/export-data";
import { buildMonthlyReportPdfBytes } from "@/features/finance/exports";

export const dynamic = "force-dynamic";
const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ month: string }> }
) {
  try {
    await requireActionPermission("exports:run");
    const { month } = await context.params;
    if (!MONTH_REGEX.test(month)) {
      return NextResponse.json(
        { error: "Format bulan tidak valid (YYYY-MM)." },
        { status: 400 }
      );
    }

    const payload = await loadMonthlyExportPayload(month);
    const pdfBytes = await buildMonthlyReportPdfBytes(payload);
    const fileName = `laporan-keuangan-${month}.pdf`;
    const storagePath = `monthly/${month}/${fileName}`;

    const supabase = await createSupabaseServerClient();
    await supabase.storage
      .from("reports")
      .upload(storagePath, Buffer.from(pdfBytes), {
        contentType: "application/pdf",
        upsert: true,
      });

    await supabase.rpc("record_month_export_with_audit", {
      p_month: `${month}-01`,
      p_kind: "pdf",
      p_storage_path: storagePath,
    });

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      const status = err.code === "UNAUTHENTICATED" ? 401 : 403;
      return NextResponse.json({ error: err.message }, { status });
    }
    return NextResponse.json(
      { error: "Gagal membuat laporan PDF bulanan." },
      { status: 500 }
    );
  }
}
