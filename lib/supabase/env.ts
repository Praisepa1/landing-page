/**
 * Environment and project-ref helpers for Supabase clients and RLS tests.
 * Kept free of framework imports so `node --test` can import directly.
 */

export function getSupabaseUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!url) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL environment variable.");
  }
  return url;
}

export function getSupabasePublishableKey(
  env: Record<string, string | undefined> = process.env,
): string {
  const key =
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY environment variable.",
    );
  }
  return key;
}

export function getSupabaseSecretKey(
  env: Record<string, string | undefined> = process.env,
): string {
  if (typeof window !== "undefined") {
    throw new Error("Supabase secret key must never be accessed in a browser.");
  }

  const key =
    env.SUPABASE_SECRET_KEY?.trim() || env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!key) {
    throw new Error(
      "Missing SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY environment variable.",
    );
  }
  return key;
}

export function extractSupabaseProjectRef(supabaseUrl: string): string | null {
  try {
    const parsed = new URL(supabaseUrl);
    if (parsed.protocol !== "https:") return null;
    const match = parsed.hostname.match(/^([a-z0-9-]+)\.supabase\.co$/i);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export function assertDevSupabaseRef(
  supabaseUrl: string,
  expectedDevRef: string | undefined,
): string {
  const trimmedExpected = expectedDevRef?.trim();
  if (!trimmedExpected) {
    throw new Error(
      "Refusing to run RLS integration tests: DEV_SUPABASE_PROJECT_REF is not set.",
    );
  }

  const actualRef = extractSupabaseProjectRef(supabaseUrl);
  if (!actualRef) {
    throw new Error(
      "Refusing to run RLS integration tests: NEXT_PUBLIC_SUPABASE_URL is not a valid https://<ref>.supabase.co URL.",
    );
  }

  if (actualRef !== trimmedExpected) {
    throw new Error(
      `Refusing to run RLS integration tests: Supabase URL ref "${actualRef}" does not match DEV_SUPABASE_PROJECT_REF "${trimmedExpected}".`,
    );
  }

  return actualRef;
}
