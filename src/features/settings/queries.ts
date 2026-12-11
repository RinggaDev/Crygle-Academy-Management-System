import { requirePagePermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface ProgramSettingsRow {
  id: string;
  name: string;
  isActive: boolean;
}

export interface AppSettingsRow {
  courseName: string;
  address: string;
  bank: string;
  phone: string;
  email: string;
  founderName: string;
  founderRole: string;
  updatedAt: string | null;
}

export interface SettingsWorkspaceData {
  programs: ProgramSettingsRow[];
  appSettings: AppSettingsRow;
}

export async function getSettingsWorkspace(): Promise<SettingsWorkspaceData> {
  await requirePagePermission("users:manage");

  const supabase = await createSupabaseServerClient();

  const [programsRes, settingsRes] = await Promise.all([
    supabase
      .from("programs")
      .select("id, name, is_active")
      .order("name", { ascending: true }),
    supabase
      .from("app_settings")
      .select(
        "course_name, address, bank, phone, email, founder_name, founder_role, updated_at"
      )
      .eq("id", 1)
      .maybeSingle(),
  ]);

  if (programsRes.error) {
    throw new Error(
      `Gagal memuat daftar program: ${programsRes.error.message}`
    );
  }
  if (settingsRes.error) {
    throw new Error(
      `Gagal memuat pengaturan kursus: ${settingsRes.error.message}`
    );
  }

  const programs: ProgramSettingsRow[] = (programsRes.data ?? []).map((p) => ({
    id: p.id as string,
    name: p.name as string,
    isActive: Boolean(p.is_active),
  }));

  const s = settingsRes.data;
  const appSettings: AppSettingsRow = {
    courseName: (s?.course_name as string | null) ?? "Crygle Academy",
    address: (s?.address as string | null) ?? "",
    bank: (s?.bank as string | null) ?? "",
    phone: (s?.phone as string | null) ?? "",
    email: (s?.email as string | null) ?? "",
    founderName: (s?.founder_name as string | null) ?? "",
    founderRole: (s?.founder_role as string | null) ?? "",
    updatedAt: (s?.updated_at as string | null) ?? null,
  };

  return { programs, appSettings };
}
