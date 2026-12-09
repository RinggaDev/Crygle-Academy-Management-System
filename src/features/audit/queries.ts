import { requirePagePermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface AuditLogRow {
  id: number;
  at: string;
  actorId: string | null;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string | null;
  reason: string | null;
  details: Record<string, unknown> | null;
}

export interface AuditLogWorkspaceData {
  rows: AuditLogRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  actionOptions: string[];
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const PAGE_SIZE = 25;

export async function listAuditLogsWorkspace(params: {
  page?: number;
  action?: string;
  dateFrom?: string;
  dateTo?: string;
}): Promise<AuditLogWorkspaceData> {
  await requirePagePermission("audit:read");
  const supabase = await createSupabaseServerClient();

  const page = Math.max(1, params.page ?? 1);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = supabase
    .from("audit_log")
    .select(
      "id, at, actor_id, action, entity_type, entity_id, reason, details",
      { count: "exact" }
    )
    .order("at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to);

  const actionFilter = String(params.action ?? "").trim();
  if (actionFilter) {
    query = query.eq("action", actionFilter);
  }

  const dateFrom = String(params.dateFrom ?? "").trim();
  if (DATE_REGEX.test(dateFrom)) {
    query = query.gte("at", `${dateFrom}T00:00:00+07:00`);
  }

  const dateTo = String(params.dateTo ?? "").trim();
  if (DATE_REGEX.test(dateTo)) {
    query = query.lte("at", `${dateTo}T23:59:59.999+07:00`);
  }

  const [logsRes, profilesRes, actionsRes] = await Promise.all([
    query,
    supabase.from("profiles").select("id, full_name"),
    supabase.from("audit_log").select("action").limit(500),
  ]);

  if (logsRes.error) {
    throw new Error(`Gagal memuat audit log: ${logsRes.error.message}`);
  }

  const actorMap = new Map(
    ((profilesRes.data ?? []) as { id: string; full_name: string }[]).map(
      (p) => [p.id, p.full_name]
    )
  );

  const actionOptions = Array.from(
    new Set(
      ((actionsRes.data ?? []) as { action: string }[])
        .map((a) => a.action)
        .filter(Boolean)
    )
  ).sort();

  const rows: AuditLogRow[] = (
    (logsRes.data ?? []) as {
      id: number;
      at: string;
      actor_id: string | null;
      action: string;
      entity_type: string;
      entity_id: string | null;
      reason: string | null;
      details: Record<string, unknown> | null;
    }[]
  ).map((r) => ({
    id: r.id,
    at: r.at,
    actorId: r.actor_id,
    actorName: r.actor_id
      ? (actorMap.get(r.actor_id) ?? "Pengguna")
      : "Publik / Sistem",
    action: r.action,
    entityType: r.entity_type,
    entityId: r.entity_id,
    reason: r.reason,
    details: r.details,
  }));

  const totalCount = logsRes.count ?? rows.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return {
    rows,
    totalCount,
    page,
    pageSize: PAGE_SIZE,
    totalPages,
    actionOptions,
  };
}
