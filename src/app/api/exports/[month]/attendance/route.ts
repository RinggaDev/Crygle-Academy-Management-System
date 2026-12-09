import { NextResponse } from "next/server";
import { AuthorizationError, requireActionPermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getTeachingMonitorWorkspace } from "@/features/teaching/queries";
import { buildAttendanceRecapCsv } from "@/features/finance/exports";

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

    const teaching = await getTeachingMonitorWorkspace({ month });
    const csv = buildAttendanceRecapCsv(teaching.recap);
    const fileName = `rekap-kehadiran-${month}.csv`;
    const storagePath = `monthly/${month}/${fileName}`;

    const supabase = await createSupabaseServerClient();
    await supabase.storage
      .from("reports")
      .upload(storagePath, Buffer.from(csv, "utf8"), {
        contentType: "text/csv",
        upsert: true,
      });

    await supabase.rpc("record_month_export_with_audit", {
      p_month: `${month}-01`,
      p_kind: "recap_csv",
      p_storage_path: storagePath,
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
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
      { error: "Gagal membuat ekspor rekap kehadiran." },
      { status: 500 }
    );
  }
}
