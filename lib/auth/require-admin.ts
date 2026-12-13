import { redirect } from "next/navigation";
import { createClient } from "../supabase/server";
import { verifySupabaseAdmin } from "./verify-admin";

export async function getVerifiedAdmin() {
  const supabase = await createClient();
  const result = await verifySupabaseAdmin(supabase);
  return { supabase, ...result };
}

export async function requireAdminPage() {
  const verification = await getVerifiedAdmin();

  if (!verification.ok) {
    if (verification.reason === "forbidden") {
      redirect("/admin/login?error=forbidden");
    }
    redirect("/admin/login");
  }

  return {
    supabase: verification.supabase,
    user: verification.user,
    profile: verification.profile,
  };
}

export async function requireAdminApi() {
  return getVerifiedAdmin();
}
