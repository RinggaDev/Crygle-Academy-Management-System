import { requirePagePermission } from "@/lib/auth";
import type { UserRole } from "@/lib/permissions";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface ManagedUserRow {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export async function listUsers(): Promise<ManagedUserRow[]> {
  await requirePagePermission("users:manage");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, is_enabled, created_at, updated_at")
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat daftar pengguna: ${error.message}`);
  }

  return (data ?? []) as ManagedUserRow[];
}
