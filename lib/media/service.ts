import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { altTextSchema, type MediaRecord } from "./upload.ts";

export interface MediaReferenceArticle {
  id: string;
  title: string;
  slug: string;
}

export interface MediaServiceStore {
  getById(id: string): Promise<{ data: MediaRecord | null; error: string | null }>;
  findReferencingArticles(
    publicUrl: string,
  ): Promise<{ data: MediaReferenceArticle[]; error: string | null }>;
  updateAltText(
    id: string,
    altText: string | null,
  ): Promise<{ data: MediaRecord | null; error: string | null }>;
  deleteById(id: string): Promise<{ data: { id: string } | null; error: string | null }>;
}

export interface MediaServiceDeps {
  requireAdmin: () => Promise<
    | { ok: true; userId: string }
    | { ok: false; status: 401 | 403; error: string }
  >;
  store: MediaServiceStore;
  storage: {
    remove(storagePath: string): Promise<{ error: string | null }>;
  };
  logger?: { error: (message: string, detail?: unknown) => void };
}

export function contentJsonContainsImageUrl(
  node: unknown,
  targetUrl: string,
): boolean {
  if (!node || typeof node !== "object") return false;
  const obj = node as {
    type?: unknown;
    attrs?: { src?: unknown };
    content?: unknown;
  };

  if (obj.type === "image" && obj.attrs?.src === targetUrl) {
    return true;
  }

  if (Array.isArray(obj.content)) {
    for (const child of obj.content) {
      if (contentJsonContainsImageUrl(child, targetUrl)) {
        return true;
      }
    }
  }

  return false;
}

const uuidSchema = z.uuid("Invalid media identifier.");

export async function updateMediaAltCore(
  deps: MediaServiceDeps,
  rawId: unknown,
  rawAltText: unknown,
): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  media?: MediaRecord;
}> {
  const auth = await deps.requireAdmin();
  if (!auth.ok) {
    return { ok: false, status: auth.status, error: auth.error };
  }

  const idParsed = uuidSchema.safeParse(rawId);
  if (!idParsed.success) {
    return { ok: false, status: 400, error: "Invalid media identifier." };
  }

  let nextAlt: string | null = null;
  if (typeof rawAltText === "string" && rawAltText.trim().length > 0) {
    const altParsed = altTextSchema.safeParse(rawAltText);
    if (!altParsed.success) {
      return {
        ok: false,
        status: 400,
        error: altParsed.error.issues[0]?.message ?? "Invalid alt text.",
      };
    }
    nextAlt = altParsed.data;
  }

  const { data, error } = await deps.store.updateAltText(idParsed.data, nextAlt);
  if (error) {
    return { ok: false, status: 500, error };
  }
  if (!data) {
    return { ok: false, status: 404, error: "Media item not found." };
  }

  return { ok: true, status: 200, media: data };
}

export async function deleteMediaCore(
  deps: MediaServiceDeps,
  rawId: unknown,
): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  referencingArticles?: MediaReferenceArticle[];
}> {
  const auth = await deps.requireAdmin();
  if (!auth.ok) {
    return { ok: false, status: auth.status, error: auth.error };
  }

  const idParsed = uuidSchema.safeParse(rawId);
  if (!idParsed.success) {
    return { ok: false, status: 400, error: "Invalid media identifier." };
  }

  const { data: media, error: lookupError } = await deps.store.getById(
    idParsed.data,
  );
  if (lookupError) {
    return { ok: false, status: 500, error: lookupError };
  }
  if (!media) {
    return { ok: false, status: 404, error: "Media item not found." };
  }

  if (media.public_url) {
    const { data: refs, error: refError } =
      await deps.store.findReferencingArticles(media.public_url);
    if (refError) {
      return { ok: false, status: 500, error: refError };
    }
    if (refs.length > 0) {
      const titles = refs.map((r) => `"${r.title}"`).join(", ");
      return {
        ok: false,
        status: 409,
        error: `Cannot delete media because it is used in ${refs.length} article(s): ${titles}.`,
        referencingArticles: refs,
      };
    }
  }

  // Delete order: remove storage object first, then the database row.
  const storageRes = await deps.storage.remove(media.storage_path);
  if (storageRes.error) {
    deps.logger?.error("[media.delete] Storage object removal failed", {
      mediaId: media.id,
      storagePath: media.storage_path,
      error: storageRes.error,
    });
    return {
      ok: false,
      status: 500,
      error: "Failed to remove storage file. Media row was preserved.",
    };
  }

  const { data: deleted, error: deleteError } = await deps.store.deleteById(
    media.id,
  );
  if (deleteError || !deleted) {
    deps.logger?.error(
      "[media.delete] Database row delete failed after storage object removal",
      {
        mediaId: media.id,
        storagePath: media.storage_path,
        error: deleteError,
      },
    );
    return {
      ok: false,
      status: 500,
      error:
        deleteError ??
        "Storage file was deleted, but removing the database record failed.",
    };
  }

  return { ok: true, status: 200 };
}

export function createSupabaseMediaServiceStore(
  supabase: SupabaseClient,
): MediaServiceStore {
  return {
    async getById(id) {
      const { data, error } = await supabase
        .from("media")
        .select(
          "id, uploaded_by, bucket, storage_path, public_url, mime_type, size_bytes, alt_text, created_at",
        )
        .eq("id", id)
        .maybeSingle();
      return {
        data: (data as MediaRecord | null) ?? null,
        error: error ? error.message : null,
      };
    },
    async findReferencingArticles(publicUrl) {
      const { data, error } = await supabase
        .from("articles")
        .select("id, title, slug, cover_image_url, content_json");

      if (error || !data) {
        return { data: [], error: error ? error.message : null };
      }

      const matches: MediaReferenceArticle[] = [];
      for (const row of data as {
        id: string;
        title: string;
        slug: string;
        cover_image_url: string | null;
        content_json: unknown;
      }[]) {
        if (
          row.cover_image_url === publicUrl ||
          contentJsonContainsImageUrl(row.content_json, publicUrl)
        ) {
          matches.push({ id: row.id, title: row.title, slug: row.slug });
        }
      }

      return { data: matches, error: null };
    },
    async updateAltText(id, altText) {
      const { data, error } = await supabase
        .from("media")
        .update({ alt_text: altText })
        .eq("id", id)
        .select(
          "id, uploaded_by, bucket, storage_path, public_url, mime_type, size_bytes, alt_text, created_at",
        )
        .maybeSingle();
      return {
        data: (data as MediaRecord | null) ?? null,
        error: error ? error.message : null,
      };
    },
    async deleteById(id) {
      const { data, error } = await supabase
        .from("media")
        .delete()
        .eq("id", id)
        .select("id")
        .maybeSingle();
      return {
        data: (data as { id: string } | null) ?? null,
        error: error ? error.message : null,
      };
    },
  };
}

export async function listAdminMedia(
  supabase: SupabaseClient,
  limit = 60,
): Promise<MediaRecord[]> {
  const { data, error } = await supabase
    .from("media")
    .select(
      "id, uploaded_by, bucket, storage_path, public_url, mime_type, size_bytes, alt_text, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error || !data) return [];
  return data as MediaRecord[];
}
