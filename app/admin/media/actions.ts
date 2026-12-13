"use server";

import { revalidatePath } from "next/cache";
import { requireAdminApi } from "../../../lib/auth/require-admin";
import {
  createSupabaseMediaServiceStore,
  deleteMediaCore,
  updateMediaAltCore,
  type MediaReferenceArticle,
  type MediaServiceDeps,
} from "../../../lib/media/service";

async function buildMediaDeps(): Promise<
  | { ok: true; deps: MediaServiceDeps }
  | { ok: false; status: 401 | 403; error: string }
> {
  const auth = await requireAdminApi();
  if (!auth.ok) {
    return { ok: false, status: auth.status, error: auth.error };
  }

  return {
    ok: true,
    deps: {
      requireAdmin: async () => ({ ok: true, userId: auth.user.id }),
      store: createSupabaseMediaServiceStore(auth.supabase),
      storage: {
        async remove(storagePath) {
          const { error } = await auth.supabase.storage
            .from("blog-media")
            .remove([storagePath]);
          return { error: error ? error.message : null };
        },
      },
      logger: console,
    },
  };
}

export async function updateMediaAltAction(
  mediaId: string,
  altText: string,
): Promise<{ ok: boolean; error?: string }> {
  const setup = await buildMediaDeps();
  if (!setup.ok) {
    return { ok: false, error: setup.error };
  }

  const res = await updateMediaAltCore(setup.deps, mediaId, altText);
  if (res.ok) {
    revalidatePath("/admin/media");
  }
  return { ok: res.ok, error: res.error };
}

export async function deleteMediaAction(mediaId: string): Promise<{
  ok: boolean;
  error?: string;
  referencingArticles?: MediaReferenceArticle[];
}> {
  const setup = await buildMediaDeps();
  if (!setup.ok) {
    return { ok: false, error: setup.error };
  }

  const res = await deleteMediaCore(setup.deps, mediaId);
  if (res.ok) {
    revalidatePath("/admin/media");
  }
  return {
    ok: res.ok,
    error: res.error,
    referencingArticles: res.referencingArticles,
  };
}
