import { can, isUserRole, type PermissionAction, type UserRole } from "./permissions";

export interface UserProfileRecord {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_enabled: boolean;
}

export interface CurrentUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  isEnabled: boolean;
}

export class AuthorizationError extends Error {
  readonly code: "UNAUTHENTICATED" | "DISABLED" | "FORBIDDEN";

  constructor(
    message: string,
    code: "UNAUTHENTICATED" | "DISABLED" | "FORBIDDEN"
  ) {
    super(message);
    this.name = "AuthorizationError";
    this.code = code;
  }
}

export function toActiveUser(profile: UserProfileRecord | null | undefined): CurrentUser | null {
  if (!profile || !profile.is_enabled || !isUserRole(profile.role)) {
    return null;
  }

  return {
    id: profile.id,
    fullName: profile.full_name,
    email: profile.email,
    role: profile.role,
    isEnabled: profile.is_enabled,
  };
}

export function assertAuthorized(
  profile: UserProfileRecord | null | undefined,
  action?: PermissionAction
): CurrentUser {
  if (!profile) {
    throw new AuthorizationError(
      "Sesi tidak valid atau akun dinonaktifkan. Silakan masuk kembali.",
      "UNAUTHENTICATED"
    );
  }

  if (!profile.is_enabled) {
    throw new AuthorizationError(
      "Akun Anda dinonaktifkan. Hubungi Founder untuk mengaktifkan kembali.",
      "DISABLED"
    );
  }

  if (!isUserRole(profile.role)) {
    throw new AuthorizationError("Peran akun tidak valid.", "FORBIDDEN");
  }

  const user: CurrentUser = {
    id: profile.id,
    fullName: profile.full_name,
    email: profile.email,
    role: profile.role,
    isEnabled: true,
  };

  if (action && !can(user.role, action)) {
    throw new AuthorizationError(
      "Anda tidak memiliki izin untuk mengakses fitur ini.",
      "FORBIDDEN"
    );
  }

  return user;
}
