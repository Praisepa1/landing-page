"use server";

import { revalidatePath, revalidateTag, updateTag } from "next/cache";
import { requireAdminApi } from "../../../lib/auth/require-admin";
import {
  BLOG_ARTICLES_TAG,
  BLOG_CATEGORIES_TAG,
} from "../../../lib/blog/cached";
import {
  createCategoryCore,
  createSupabaseTaxonomyStore,
  createTagCore,
  deleteCategoryCore,
  deleteTagCore,
  updateCategoryCore,
  updateTagCore,
  type TaxonomyMutationResult,
  type TaxonomyServiceDeps,
} from "../../../lib/taxonomy/service";

async function buildTaxonomyDeps(): Promise<TaxonomyServiceDeps> {
  const auth = await requireAdminApi();
  if (!auth.ok) {
    return {
      requireAdmin: async () => ({
        ok: false,
        status: auth.status,
        error: auth.error,
      }),
      store: createSupabaseTaxonomyStore(auth.supabase),
    };
  }
  return {
    requireAdmin: async () => ({ ok: true, userId: auth.user.id }),
    store: createSupabaseTaxonomyStore(auth.supabase),
  };
}

function revalidatePublicBlogTaxonomy(immediate = false) {
  if (immediate) {
    updateTag(BLOG_CATEGORIES_TAG);
    updateTag(BLOG_ARTICLES_TAG);
  } else {
    revalidateTag(BLOG_CATEGORIES_TAG, "max");
    revalidateTag(BLOG_ARTICLES_TAG, "max");
  }
  revalidatePath("/blog", "layout");
  revalidatePath("/sitemap.xml");
  revalidatePath("/rss.xml");
}

export async function createCategoryAction(
  rawInput: unknown,
): Promise<TaxonomyMutationResult<{ id: string }>> {
  const deps = await buildTaxonomyDeps();
  const res = await createCategoryCore(deps, rawInput);
  if (res.ok) {
    revalidatePath("/admin/taxonomy");
    revalidatePath("/admin/articles/new");
    revalidatePublicBlogTaxonomy(false);
  }
  return res;
}

export async function updateCategoryAction(
  categoryId: string,
  rawInput: unknown,
): Promise<TaxonomyMutationResult<{ id: string }>> {
  const deps = await buildTaxonomyDeps();
  const res = await updateCategoryCore(deps, categoryId, rawInput);
  if (res.ok) {
    revalidatePath("/admin/taxonomy");
    revalidatePath("/admin");
    revalidatePublicBlogTaxonomy(true);
  }
  return res;
}

export async function deleteCategoryAction(
  categoryId: string,
): Promise<TaxonomyMutationResult<{ id: string }>> {
  const deps = await buildTaxonomyDeps();
  const res = await deleteCategoryCore(deps, categoryId);
  if (res.ok) {
    revalidatePath("/admin/taxonomy");
    revalidatePath("/admin/articles/new");
    revalidatePublicBlogTaxonomy(true);
  }
  return res;
}

export async function createTagAction(
  rawInput: unknown,
): Promise<TaxonomyMutationResult<{ id: string }>> {
  const deps = await buildTaxonomyDeps();
  const res = await createTagCore(deps, rawInput);
  if (res.ok) {
    revalidatePath("/admin/taxonomy");
    revalidatePath("/admin/articles/new");
    revalidatePublicBlogTaxonomy(false);
  }
  return res;
}

export async function updateTagAction(
  tagId: string,
  rawInput: unknown,
): Promise<TaxonomyMutationResult<{ id: string }>> {
  const deps = await buildTaxonomyDeps();
  const res = await updateTagCore(deps, tagId, rawInput);
  if (res.ok) {
    revalidatePath("/admin/taxonomy");
    revalidatePublicBlogTaxonomy(false);
  }
  return res;
}

export async function deleteTagAction(
  tagId: string,
): Promise<TaxonomyMutationResult<{ id: string }>> {
  const deps = await buildTaxonomyDeps();
  const res = await deleteTagCore(deps, tagId);
  if (res.ok) {
    revalidatePath("/admin/taxonomy");
    revalidatePublicBlogTaxonomy(true);
  }
  return res;
}
