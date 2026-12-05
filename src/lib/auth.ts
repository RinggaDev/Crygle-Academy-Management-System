import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "./supabase/server";
import {
  assertAuthorized,
  AuthorizationError,
  toActiveUser,
  type CurrentUser,
  type UserProfileRecord,
} from "./auth-guards";
import { can, type PermissionAction } from "./permissions";

export type { CurrentUser };
export { AuthorizationError };

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, is_enabled")
    .eq("id", user.id)
    .maybeSingle<UserProfileRecord>();

  const activeUser = toActiveUser(profile);
  if (!activeUser) {
    await supabase.auth.signOut();
    return null;
  }

  return activeUser;
}

export async function requireAuth(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export async function requirePagePermission(
  action: PermissionAction
): Promise<CurrentUser> {
  const user = await requireAuth();
  if (!can(user.role, action)) {
    redirect("/dashboard?error=forbidden");
  }
  return user;
}

export async function requireActionPermission(
  action: PermissionAction
): Promise<CurrentUser> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new AuthorizationError(
      "Sesi Anda telah berakhir. Silakan masuk kembali.",
      "UNAUTHENTICATED"
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, is_enabled")
    .eq("id", user.id)
    .maybeSingle<UserProfileRecord>();

  if (!profile || !profile.is_enabled) {
    await supabase.auth.signOut();
  }

  return assertAuthorized(profile, action);
}
