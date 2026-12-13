import { NextResponse } from "next/server";
import { requireAdminApi } from "../../../../lib/auth/require-admin";
import { createRateLimiter } from "../../../../lib/media/rate-limit";
import {
  PayloadTooLargeError,
  isContentLengthTooLarge,
  readLimitedStream,
  uploadMediaCore,
} from "../../../../lib/media/upload";
import { MAX_MULTIPART_BYTES } from "../../../../lib/media/validate-image";

const uploadRateLimiter = createRateLimiter({
  maxRequests: 20,
  windowMs: 60_000,
});

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status },
    );
  }

  const rate = uploadRateLimiter.check(auth.user.id);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: "Too many uploads. Please wait a minute and try again.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return NextResponse.json(
      { ok: false, error: "Content-Type must be multipart/form-data." },
      { status: 400 },
    );
  }

  if (
    isContentLengthTooLarge(
      request.headers.get("content-length"),
      MAX_MULTIPART_BYTES,
    )
  ) {
    return NextResponse.json(
      { ok: false, error: "Upload exceeds the 4 MB limit." },
      { status: 413 },
    );
  }

  let boundedBytes: Uint8Array;
  try {
    boundedBytes = await readLimitedStream(request.body, MAX_MULTIPART_BYTES);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: 413 },
      );
    }
    return NextResponse.json(
      { ok: false, error: "Could not read upload request body." },
      { status: 400 },
    );
  }

  let formData: FormData;
  try {
    formData = await new Response(Buffer.from(boundedBytes), {
      headers: { "content-type": contentType },
    }).formData();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid multipart form data." },
      { status: 400 },
    );
  }

  const result = await uploadMediaCore(
    {
      requireAdmin: async () => ({ ok: true, userId: auth.user.id }),
      storage: {
        async upload(storagePath, bytes, mime) {
          const { error } = await auth.supabase.storage
            .from("blog-media")
            .upload(storagePath, bytes, {
              contentType: mime,
              upsert: false,
            });
          if (error) {
            return { publicUrl: null, error: error.message };
          }
          const { data: urlData } = auth.supabase.storage
            .from("blog-media")
            .getPublicUrl(storagePath);
          return { publicUrl: urlData.publicUrl, error: null };
        },
        async remove(storagePath) {
          const { error } = await auth.supabase.storage
            .from("blog-media")
            .remove([storagePath]);
          return { error: error ? error.message : null };
        },
      },
      repo: {
        async insertMedia(row) {
          const { data, error } = await auth.supabase
            .from("media")
            .insert(row)
            .select(
              "id, uploaded_by, bucket, storage_path, public_url, mime_type, size_bytes, alt_text, created_at",
            )
            .single();
          return {
            data: data ?? null,
            error: error ? error.message : null,
          };
        },
      },
      logger: console,
    },
    { formData },
  );

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error },
      { status: result.status },
    );
  }

  return NextResponse.json(
    { ok: true, media: result.media },
    { status: 201 },
  );
}
