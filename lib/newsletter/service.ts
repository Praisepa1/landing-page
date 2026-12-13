import type { SupabaseClient } from "@supabase/supabase-js";
import type { RateLimitResult } from "../media/rate-limit.ts";
import {
  PayloadTooLargeError,
  isContentLengthTooLarge,
  readLimitedStream,
} from "../media/upload.ts";
import {
  NEWSLETTER_MAX_BODY_BYTES,
  NEWSLETTER_SUCCESS_MESSAGE,
  newsletterInputSchema,
} from "../validations/newsletter.ts";

export interface NewsletterStoreError {
  code?: string;
  message: string;
}

export interface NewsletterStore {
  insertSubscriber(input: {
    email: string;
    source: "blog" | "article";
  }): Promise<{ error: NewsletterStoreError | null }>;
}

export interface NewsletterRateLimiter {
  check(key: string): RateLimitResult;
}

export interface NewsletterServiceDeps {
  store: NewsletterStore;
  ipRateLimiter: NewsletterRateLimiter;
  emailRateLimiter?: NewsletterRateLimiter;
  logger?: { error: (...args: unknown[]) => void };
}

export interface NewsletterHttpResult {
  status: number;
  headers?: Record<string, string>;
  body:
    | { ok: true; message: string }
    | { ok: false; error: string };
}

export function extractClientIpKey(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export function createSupabaseNewsletterStore(
  adminClient: SupabaseClient,
): NewsletterStore {
  return {
    async insertSubscriber({ email, source }) {
      const { error } = await adminClient
        .from("newsletter_subscribers")
        .insert({
          email,
          status: "active",
          source,
        });

      return {
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
  };
}

export async function handleNewsletterSubscribe(
  deps: NewsletterServiceDeps,
  request: {
    headers: Headers;
    body: ReadableStream<Uint8Array> | null;
  },
): Promise<NewsletterHttpResult> {
  const ipKey = extractClientIpKey(request.headers);
  const ipRate = deps.ipRateLimiter.check(ipKey);
  if (!ipRate.allowed) {
    return {
      status: 429,
      headers: { "Retry-After": String(ipRate.retryAfterSeconds) },
      body: {
        ok: false,
        error: "Too many subscription attempts. Please wait a moment and try again.",
      },
    };
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return {
      status: 400,
      body: { ok: false, error: "Content-Type must be application/json." },
    };
  }

  if (
    isContentLengthTooLarge(
      request.headers.get("content-length"),
      NEWSLETTER_MAX_BODY_BYTES,
    )
  ) {
    return {
      status: 413,
      body: { ok: false, error: "Request body is too large." },
    };
  }

  let rawBytes: Uint8Array;
  try {
    rawBytes = await readLimitedStream(request.body, NEWSLETTER_MAX_BODY_BYTES);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      return {
        status: 413,
        body: { ok: false, error: "Request body is too large." },
      };
    }
    return {
      status: 400,
      body: { ok: false, error: "Unable to read request body." },
    };
  }

  let jsonPayload: unknown;
  try {
    const text = new TextDecoder().decode(rawBytes);
    jsonPayload = JSON.parse(text);
  } catch {
    return {
      status: 400,
      body: { ok: false, error: "Request body must be valid JSON." },
    };
  }

  const parsed = newsletterInputSchema.safeParse(jsonPayload);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      status: 400,
      body: {
        ok: false,
        error: firstIssue?.message ?? "Please enter a valid email address.",
      },
    };
  }

  // Silent honeypot success: bots receive an identical response without touching DB.
  if (parsed.data.website.trim().length > 0) {
    return {
      status: 200,
      body: { ok: true, message: NEWSLETTER_SUCCESS_MESSAGE },
    };
  }

  if (deps.emailRateLimiter) {
    const emailRate = deps.emailRateLimiter.check(parsed.data.email);
    if (!emailRate.allowed) {
      return {
        status: 429,
        headers: { "Retry-After": String(emailRate.retryAfterSeconds) },
        body: {
          ok: false,
          error: "Too many subscription attempts. Please wait a moment and try again.",
        },
      };
    }
  }

  const { error } = await deps.store.insertSubscriber({
    email: parsed.data.email,
    source: parsed.data.source,
  });

  // Duplicate email (23505) returns the exact same HTTP 200 & JSON as a brand-new signup.
  if (!error || error.code === "23505") {
    return {
      status: 200,
      body: { ok: true, message: NEWSLETTER_SUCCESS_MESSAGE },
    };
  }

  deps.logger?.error("Newsletter insert failed", { code: error.code });
  return {
    status: 500,
    body: {
      ok: false,
      error: "Could not complete subscription right now. Please try again later.",
    },
  };
}
