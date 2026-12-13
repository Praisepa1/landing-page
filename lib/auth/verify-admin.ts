import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Pure server-side admin verification logic.
 * Free of Next.js imports and path aliases so `node --test` can run directly.
 */

export interface AdminVerifierUser {
  id: string;
  email?: string | null;
}

export interface AdminProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
}

export interface AdminVerifierDeps {
  getUser: () => Promise<{
    data: { user: AdminVerifierUser | null };
    error: { message: string } | null;
  }>;
  getProfileById: (userId: string) => PromiseLike<{
    data: unknown;
    error: { message: string } | null;
  }>;
}

export type AdminVerificationResult =
  | { ok: true; user: AdminVerifierUser; profile: AdminProfile }
  | {
      ok: false;
      reason: "unauthenticated" | "forbidden";
      status: 401 | 403;
      error: string;
    };

function isAdminProfile(value: unknown): value is AdminProfile {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.email === "string" &&
    (typeof record.full_name === "string" || record.full_name === null) &&
    typeof record.role === "string"
  );
}

export async function verifyAdminAccess(
  deps: AdminVerifierDeps,
): Promise<AdminVerificationResult> {
  const { data: authData, error: authError } = await deps.getUser();

  if (authError || !authData.user) {
    return {
      ok: false,
      reason: "unauthenticated",
      status: 401,
      error: "Authentication required.",
    };
  }

  const { data: profileData, error: profileError } = await deps.getProfileById(
    authData.user.id,
  );

  if (profileError || !isAdminProfile(profileData)) {
    return {
      ok: false,
      reason: "forbidden",
      status: 403,
      error: "Admin access required.",
    };
  }

  if (profileData.role !== "admin") {
    return {
      ok: false,
      reason: "forbidden",
      status: 403,
      error: "Admin access required.",
    };
  }

  return {
    ok: true,
    user: authData.user,
    profile: profileData,
  };
}

export async function verifySupabaseAdmin(
  client: SupabaseClient,
): Promise<AdminVerificationResult> {
  return verifyAdminAccess({
    getUser: () => client.auth.getUser(),
    getProfileById: (userId) =>
      client
        .from("profiles")
        .select("id, email, full_name, role")
        .eq("id", userId)
        .maybeSingle(),
  });
}
