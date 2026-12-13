import { z } from "zod";
import {
  MAX_MULTIPART_BYTES,
  MAX_UPLOAD_BYTES,
  generateSafeStoragePath,
  validateImageUploadBuffer,
  type AllowedImageMime,
} from "./validate-image.ts";

export interface MediaRecord {
  id: string;
  uploaded_by: string;
  bucket: string;
  storage_path: string;
  public_url: string | null;
  mime_type: AllowedImageMime;
  size_bytes: number;
  alt_text: string | null;
  created_at: string;
}

export const altTextSchema = z
  .string()
  .trim()
  .max(300, "Alt text must be 300 characters or fewer.");

export class PayloadTooLargeError extends Error {
  constructor(message = "Upload exceeds the 4 MB maximum size.") {
    super(message);
    this.name = "PayloadTooLargeError";
  }
}

export async function readLimitedStream(
  stream: ReadableStream<Uint8Array> | null,
  maxBytes: number = MAX_MULTIPART_BYTES,
): Promise<Uint8Array> {
  if (!stream) {
    return new Uint8Array(0);
  }

  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new PayloadTooLargeError(
          "Request body exceeds the 4 MB upload limit.",
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

export function isContentLengthTooLarge(
  contentLengthHeader: string | null,
  maxBytes: number = MAX_MULTIPART_BYTES,
): boolean {
  if (!contentLengthHeader) return false;
  const parsed = Number(contentLengthHeader);
  return Number.isFinite(parsed) && parsed > maxBytes;
}

export interface UploadStorageAdapter {
  upload(
    storagePath: string,
    bytes: Uint8Array,
    contentType: AllowedImageMime,
  ): Promise<{ publicUrl: string | null; error: string | null }>;
  remove(storagePath: string): Promise<{ error: string | null }>;
}

export interface UploadMediaRepo {
  insertMedia(row: {
    uploaded_by: string;
    bucket: string;
    storage_path: string;
    public_url: string;
    mime_type: AllowedImageMime;
    size_bytes: number;
    alt_text: string | null;
  }): Promise<{ data: MediaRecord | null; error: string | null }>;
}

export interface UploadMediaDeps {
  requireAdmin: () => Promise<
    | { ok: true; userId: string }
    | { ok: false; status: 401 | 403; error: string }
  >;
  checkRateLimit?: (userId: string) => {
    allowed: boolean;
    retryAfterSeconds: number;
  };
  storage: UploadStorageAdapter;
  repo: UploadMediaRepo;
  logger?: { error: (message: string, detail?: unknown) => void };
  now?: () => Date;
}

export type UploadMediaResult =
  | { ok: true; status: 201; media: MediaRecord }
  | {
      ok: false;
      status: 400 | 401 | 403 | 413 | 429 | 500;
      error: string;
      retryAfterSeconds?: number;
    };

export async function uploadMediaCore(
  deps: UploadMediaDeps,
  input: {
    formData: FormData;
  },
): Promise<UploadMediaResult> {
  const auth = await deps.requireAdmin();
  if (!auth.ok) {
    return { ok: false, status: auth.status, error: auth.error };
  }

  if (deps.checkRateLimit) {
    const rate = deps.checkRateLimit(auth.userId);
    if (!rate.allowed) {
      return {
        ok: false,
        status: 429,
        error: "Too many uploads. Please wait a minute and try again.",
        retryAfterSeconds: rate.retryAfterSeconds,
      };
    }
  }

  const fileEntries = input.formData.getAll("file");
  if (fileEntries.length === 0) {
    return { ok: false, status: 400, error: "Image file is required." };
  }
  if (fileEntries.length > 1) {
    return {
      ok: false,
      status: 400,
      error: "Exactly one file must be uploaded per request.",
    };
  }

  const entry = fileEntries[0];
  if (
    !entry ||
    typeof entry === "string" ||
    typeof entry.arrayBuffer !== "function"
  ) {
    return { ok: false, status: 400, error: "Invalid file upload field." };
  }

  if (entry.size <= 0) {
    return { ok: false, status: 400, error: "Uploaded file is empty." };
  }
  if (entry.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      status: 413,
      error: "Image exceeds the 4 MB upload limit.",
    };
  }

  const rawAlt = input.formData.get("alt_text");
  let altText: string | null = null;
  if (typeof rawAlt === "string" && rawAlt.trim().length > 0) {
    const altParsed = altTextSchema.safeParse(rawAlt);
    if (!altParsed.success) {
      return {
        ok: false,
        status: 400,
        error: altParsed.error.issues[0]?.message ?? "Invalid alt text.",
      };
    }
    altText = altParsed.data;
  }

  const bytes = new Uint8Array(await entry.arrayBuffer());
  const validation = validateImageUploadBuffer({
    filename: entry.name ?? "",
    declaredMime: entry.type ?? "",
    declaredSize: entry.size,
    bytes,
  });

  if (!validation.ok) {
    return { ok: false, status: validation.status, error: validation.error };
  }

  const storagePath = generateSafeStoragePath(
    validation.extension,
    deps.now?.() ?? new Date(),
  );

  const uploadRes = await deps.storage.upload(
    storagePath,
    bytes,
    validation.mime,
  );
  if (uploadRes.error || !uploadRes.publicUrl) {
    deps.logger?.error("[media.upload] Storage upload failed", uploadRes.error);
    return {
      ok: false,
      status: 500,
      error: uploadRes.error ?? "Could not store uploaded image.",
    };
  }

  const insertRes = await deps.repo.insertMedia({
    uploaded_by: auth.userId,
    bucket: "blog-media",
    storage_path: storagePath,
    public_url: uploadRes.publicUrl,
    mime_type: validation.mime,
    size_bytes: bytes.byteLength,
    alt_text: altText,
  });

  if (insertRes.error || !insertRes.data) {
    deps.logger?.error(
      "[media.upload] Media DB insert failed; rolling back storage object",
      { storagePath, error: insertRes.error },
    );
    const rollback = await deps.storage.remove(storagePath);
    if (rollback.error) {
      deps.logger?.error(
        "[media.upload] Storage rollback failed after DB insert error",
        { storagePath, error: rollback.error },
      );
    }
    return {
      ok: false,
      status: 500,
      error: insertRes.error ?? "Failed to record uploaded media.",
    };
  }

  return { ok: true, status: 201, media: insertRes.data };
}
