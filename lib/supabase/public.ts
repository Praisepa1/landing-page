import { createClient } from "@supabase/supabase-js";
import { getSupabasePublishableKey, getSupabaseUrl } from "./env.ts";

/**
 * Cookie-less anonymous Supabase client for public cached routes and RPCs.
 * Never calls cookies() or headers() so Next.js ISR / unstable_cache remains valid.
 */
export function createPublicClient() {
  return createClient(getSupabaseUrl(), getSupabasePublishableKey(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
