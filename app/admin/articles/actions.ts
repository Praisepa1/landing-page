"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath, updateTag } from "next/cache";
import {
  createArticleCore,
  createSupabaseArticleStore,
  deleteArticleCore,
  publishArticleCore,
  unpublishArticleCore,
  updateArticleCore,
  type ArticleMutationResult,
  type ArticleServiceDeps,
} from "../../../lib/articles/service";
import { requireAdminApi } from "../../../lib/auth/require-admin";
import { BLOG_ARTICLES_TAG, getArticleSlugTag } from "../../../lib/blog/cached";
import { createClient } from "../../../lib/supabase/server";
import { uuidSchema } from "../../../lib/validations/article";

interface ArticleRevalidationMeta {
  slug: string;
  categorySlug: string | null;
}

async function getArticleRevalidationMeta(
  supabase: SupabaseClient,
  articleId: string,
): Promise<ArticleRevalidationMeta | null> {
  if (!uuidSchema.safeParse(articleId).success) return null;

  const { data } = await supabase
    .from("articles")
    .select("slug, category:categories(slug)")
    .eq("id", articleId)
    .maybeSingle();

  if (!data) return null;
  const row = data as {
    slug?: unknown;
    category?: { slug?: unknown } | Array<{ slug?: unknown }> | null;
  };
  if (typeof row.slug !== "string" || !row.slug) return null;

  const catObj = Array.isArray(row.category) ? row.category[0] : row.category;
  const categorySlug =
    catObj && typeof catObj.slug === "string" ? catObj.slug : null;

  return { slug: row.slug, categorySlug };
}

function revalidatePublicBlogArticle(
  before: ArticleRevalidationMeta | null,
  after: ArticleRevalidationMeta | null,
) {
  updateTag(BLOG_ARTICLES_TAG);
  revalidatePath("/blog");
  revalidatePath("/sitemap.xml");
  revalidatePath("/rss.xml");

  const slugs = new Set<string>();
  const categorySlugs = new Set<string>();

  if (before?.slug) slugs.add(before.slug);
  if (after?.slug) slugs.add(after.slug);
  if (before?.categorySlug) categorySlugs.add(before.categorySlug);
  if (after?.categorySlug) categorySlugs.add(after.categorySlug);

  for (const slug of slugs) {
    updateTag(getArticleSlugTag(slug));
    revalidatePath(`/blog/${slug}`);
  }
  for (const catSlug of categorySlugs) {
    revalidatePath(`/blog/category/${catSlug}`);
  }
}

async function buildServiceDeps(): Promise<{
  supabase: SupabaseClient;
  deps: ArticleServiceDeps;
}> {
  const supabase = await createClient();
  return {
    supabase,
    deps: {
      requireAdmin: async () => {
        const auth = await requireAdminApi();
        if (!auth.ok) {
          return { ok: false, status: auth.status, error: auth.error };
        }
        return { ok: true, userId: auth.user.id };
      },
      store: createSupabaseArticleStore(supabase),
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    },
  };
}

export async function createArticleAction(
  rawInput: unknown,
): Promise<ArticleMutationResult<{ id: string }>> {
  const { supabase, deps } = await buildServiceDeps();
  const result = await createArticleCore(deps, rawInput);
  if (result.ok) {
    const after = result.data
      ? await getArticleRevalidationMeta(supabase, result.data.id)
      : null;
    revalidatePath("/admin");
    revalidatePublicBlogArticle(null, after);
  }
  return result;
}

export async function updateArticleAction(
  articleId: string,
  rawInput: unknown,
): Promise<ArticleMutationResult<{ id: string }>> {
  const { supabase, deps } = await buildServiceDeps();
  const before = await getArticleRevalidationMeta(supabase, articleId);
  const result = await updateArticleCore(deps, articleId, rawInput);
  if (result.ok) {
    const after = await getArticleRevalidationMeta(supabase, articleId);
    revalidatePath("/admin");
    revalidatePath(`/admin/articles/${articleId}`);
    revalidatePath(`/admin/articles/${articleId}/preview`);
    revalidatePublicBlogArticle(before, after);
  }
  return result;
}

export async function publishArticleAction(
  articleId: string,
  scheduledAt?: string | null,
): Promise<ArticleMutationResult<{ id: string }>> {
  const { supabase, deps } = await buildServiceDeps();
  const before = await getArticleRevalidationMeta(supabase, articleId);
  const result = await publishArticleCore(deps, articleId, scheduledAt);
  if (result.ok) {
    const after = await getArticleRevalidationMeta(supabase, articleId);
    revalidatePath("/admin");
    revalidatePath(`/admin/articles/${articleId}`);
    revalidatePath(`/admin/articles/${articleId}/preview`);
    revalidatePublicBlogArticle(before, after);
  }
  return result;
}

export async function unpublishArticleAction(
  articleId: string,
): Promise<ArticleMutationResult<{ id: string }>> {
  const { supabase, deps } = await buildServiceDeps();
  const before = await getArticleRevalidationMeta(supabase, articleId);
  const result = await unpublishArticleCore(deps, articleId);
  if (result.ok) {
    revalidatePath("/admin");
    revalidatePath(`/admin/articles/${articleId}`);
    revalidatePath(`/admin/articles/${articleId}/preview`);
    revalidatePublicBlogArticle(before, null);
  }
  return result;
}

export async function deleteArticleAction(
  articleId: string,
): Promise<ArticleMutationResult<{ id: string }>> {
  const { supabase, deps } = await buildServiceDeps();
  const before = await getArticleRevalidationMeta(supabase, articleId);
  const result = await deleteArticleCore(deps, articleId);
  if (result.ok) {
    revalidatePath("/admin");
    revalidatePublicBlogArticle(before, null);
  }
  return result;
}
