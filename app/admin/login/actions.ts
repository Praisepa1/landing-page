"use server";

import { redirect } from "next/navigation";
import { verifySupabaseAdmin } from "../../../lib/auth/verify-admin";
import { createClient } from "../../../lib/supabase/server";
import { parseLoginInput } from "../../../lib/validations/auth";

export interface LoginActionState {
  error: string | null;
}

export async function loginAdminAction(
  _prevState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const parsed = parseLoginInput({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error };
  }

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (signInError) {
    return { error: "Invalid email or password." };
  }

  const verification = await verifySupabaseAdmin(supabase);
  if (!verification.ok) {
    await supabase.auth.signOut({ scope: "local" });
    return {
      error: "This account does not have admin access.",
    };
  }

  redirect("/admin");
}

export async function logoutAdminAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/admin/login");
}
