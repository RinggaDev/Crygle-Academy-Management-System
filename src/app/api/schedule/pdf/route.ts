import { NextResponse } from "next/server";
import { AuthorizationError, requireAuth } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getScheduleWorkspace } from "@/features/schedule/queries";
import {
  generateSchedulePdfBytes,
  type SchedulePdfSection,
} from "@/features/schedule/pdf";

export const dynamic = "force-dynamic";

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

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-");
  const idx = Number(m) - 1;
  if (!y || Number.isNaN(idx) || idx < 0 || idx > 11) return ym;
  return `${MONTH_NAMES[idx]} ${y}`;
}

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const canManage = can(user.role, "schedule:manage");
    const canReadOwn = can(user.role, "teaching:write_own");
    if (!canManage && !canReadOwn) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin untuk mengunduh jadwal." },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    const month = url.searchParams.get("month") ?? "";
    const classGroupId = url.searchParams.get("classGroup") ?? "";
    const mentorId = url.searchParams.get("mentor") ?? "";
    const q = url.searchParams.get("q") ?? "";

    const workspace = await getScheduleWorkspace({
      month,
      classGroupId,
      mentorId,
      q,
    });

    const supabase = await createSupabaseServerClient();
    const [settingsRes, windowsRes] = await Promise.all([
      supabase
        .from("app_settings")
        .select("course_name, address")
        .eq("id", 1)
        .single(),
      canManage
        ? supabase
            .from("payment_windows")
            .select("class_group_id, window_start, window_end")
            .eq("month", `${workspace.selectedMonth}-01`)
        : Promise.resolve({ data: [] as { class_group_id: string; window_start: string; window_end: string }[] }),
    ]);

    const windowMap = new Map<string, string>();
    for (const w of (windowsRes.data ?? []) as {
      class_group_id: string;
      window_start: string;
      window_end: string;
    }[]) {
      windowMap.set(w.class_group_id, `${w.window_start} s/d ${w.window_end}`);
    }

    const sessionsByGroup = new Map<string, typeof workspace.sessions>();
    for (const s of workspace.sessions) {
      const arr = sessionsByGroup.get(s.classGroupId) ?? [];
      arr.push(s);
      sessionsByGroup.set(s.classGroupId, arr);
    }

    const targetGroups = classGroupId
      ? workspace.classGroups.filter((g) => g.id === classGroupId)
      : workspace.classGroups.filter((g) => sessionsByGroup.has(g.id));

    const sections: SchedulePdfSection[] = targetGroups.map((g) => ({
      classGroupId: g.id,
      classGroupName: g.name,
      programName: g.programName ?? "Program",
      mentorName: g.mentorName ?? "Belum ditetapkan",
      paymentWindowLabel: canManage ? (windowMap.get(g.id) ?? null) : null,
      sessions: sessionsByGroup.get(g.id) ?? [],
    }));

    const selectedGroupName = classGroupId
      ? (workspace.classGroups.find((g) => g.id === classGroupId)?.name ??
        "Kelas terpilih")
      : "Semua kelas";

    const bytes = await generateSchedulePdfBytes({
      month: workspace.selectedMonth,
      periodLabel: formatMonthLabel(workspace.selectedMonth),
      selectionLabel: selectedGroupName,
      companyName: settingsRes.data?.course_name ?? "Crygle Academy",
      companyAddress: settingsRes.data?.address ?? "",
      sections,
    });

    const fileName = `jadwal-kelas-${workspace.selectedMonth}.pdf`;
    return new NextResponse(Buffer.from(bytes), {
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
      { error: "Gagal membuat PDF jadwal kelas." },
      { status: 500 }
    );
  }
}
