import { NextResponse } from "next/server";
import { createRateLimiter } from "../../../lib/media/rate-limit";
import {
  createSupabaseNewsletterStore,
  handleNewsletterSubscribe,
} from "../../../lib/newsletter/service";
import { createAdminClient } from "../../../lib/supabase/admin";

const ipRateLimiter = createRateLimiter({
  maxRequests: 5,
  windowMs: 10 * 60_000,
});

const emailRateLimiter = createRateLimiter({
  maxRequests: 3,
  windowMs: 10 * 60_000,
});

export async function POST(request: Request) {
  const adminClient = createAdminClient();
  const result = await handleNewsletterSubscribe(
    {
      store: createSupabaseNewsletterStore(adminClient),
      ipRateLimiter,
      emailRateLimiter,
      logger: console,
    },
    {
      headers: request.headers,
      body: request.body,
    },
  );

  return NextResponse.json(result.body, {
    status: result.status,
    headers: result.headers,
  });
}
