import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { SLUG_REGEX, uuidSchema } from "../validations/article.ts";

export interface CategoryWithCount {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  articleCount: number;
}

export interface TagWithCount {
  id: string;
  name: string;
  slug: string;
  articleCount: number;
}

export interface TaxonomyStoreError {
  code?: string;
  message: string;
}

export interface TaxonomyMutationResult<T = undefined> {
  ok: boolean;
  status: number;
  error?: string;
  fieldErrors?: Record<string, string>;
  data?: T;
}

function emptyToNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export const categoryInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(80, "Category name must be 80 characters or fewer."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      SLUG_REGEX,
      "Slug must use lowercase letters, numbers, and hyphens only.",
    )
    .max(80, "Slug must be 80 characters or fewer."),
  description: z.preprocess(
    emptyToNull,
    z
      .string()
      .max(300, "Description must be 300 characters or fewer.")
      .nullable(),
  ),
});

export const tagInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Tag name is required.")
    .max(60, "Tag name must be 60 characters or fewer."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      SLUG_REGEX,
      "Slug must use lowercase letters, numbers, and hyphens only.",
    )
    .max(60, "Slug must be 60 characters or fewer."),
});

export interface TaxonomyStore {
  createCategory(input: {
    name: string;
    slug: string;
    description: string | null;
  }): Promise<{ data: { id: string } | null; error: TaxonomyStoreError | null }>;
  updateCategory(
    id: string,
    input: { name: string; slug: string; description: string | null },
  ): Promise<{ data: { id: string } | null; error: TaxonomyStoreError | null }>;
  countArticlesInCategory(
    categoryId: string,
  ): Promise<{ count: number; error: TaxonomyStoreError | null }>;
  deleteCategory(
    id: string,
  ): Promise<{ data: { id: string } | null; error: TaxonomyStoreError | null }>;
  createTag(input: {
    name: string;
    slug: string;
  }): Promise<{ data: { id: string } | null; error: TaxonomyStoreError | null }>;
  updateTag(
    id: string,
    input: { name: string; slug: string },
  ): Promise<{ data: { id: string } | null; error: TaxonomyStoreError | null }>;
  deleteTag(
    id: string,
  ): Promise<{ data: { id: string } | null; error: TaxonomyStoreError | null }>;
}

export interface TaxonomyServiceDeps {
  requireAdmin: () => Promise<
    | { ok: true; userId: string }
    | { ok: false; status: 401 | 403; error: string }
  >;
  store: TaxonomyStore;
}

function mapTaxonomyError(
  err: TaxonomyStoreError,
  entityLabel: "category" | "tag",
): TaxonomyMutationResult<never> {
  if (err.code === "23505") {
    return {
      ok: false,
      status: 409,
      error: `A ${entityLabel} with this name or slug already exists.`,
      fieldErrors: {
        slug: `A ${entityLabel} with this name or slug already exists.`,
      },
    };
  }
  if (err.code === "23503") {
    return {
      ok: false,
      status: 409,
      error: `Cannot delete ${entityLabel} while articles reference it.`,
    };
  }
  return {
    ok: false,
    status: 500,
    error: err.message || "Unexpected database error.",
  };
}

export async function createCategoryCore(
  deps: TaxonomyServiceDeps,
  rawInput: unknown,
): Promise<TaxonomyMutationResult<{ id: string }>> {
  const auth = await deps.requireAdmin();
  if (!auth.ok) return { ok: false, status: auth.status, error: auth.error };

  const parsed = categoryInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Invalid category input.",
    };
  }

  const { data, error } = await deps.store.createCategory(parsed.data);
  if (error) return mapTaxonomyError(error, "category");
  if (!data) {
    return { ok: false, status: 500, error: "Failed to create category." };
  }
  return { ok: true, status: 201, data };
}

export async function updateCategoryCore(
  deps: TaxonomyServiceDeps,
  rawId: unknown,
  rawInput: unknown,
): Promise<TaxonomyMutationResult<{ id: string }>> {
  const auth = await deps.requireAdmin();
  if (!auth.ok) return { ok: false, status: auth.status, error: auth.error };

  const idParsed = uuidSchema.safeParse(rawId);
  if (!idParsed.success) {
    return { ok: false, status: 400, error: "Invalid category ID." };
  }

  const parsed = categoryInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Invalid category input.",
    };
  }

  const { data, error } = await deps.store.updateCategory(
    idParsed.data,
    parsed.data,
  );
  if (error) return mapTaxonomyError(error, "category");
  if (!data) return { ok: false, status: 404, error: "Category not found." };
  return { ok: true, status: 200, data };
}

export async function deleteCategoryCore(
  deps: TaxonomyServiceDeps,
  rawId: unknown,
): Promise<TaxonomyMutationResult<{ id: string }>> {
  const auth = await deps.requireAdmin();
  if (!auth.ok) return { ok: false, status: auth.status, error: auth.error };

  const idParsed = uuidSchema.safeParse(rawId);
  if (!idParsed.success) {
    return { ok: false, status: 400, error: "Invalid category ID." };
  }

  const { count, error: countError } = await deps.store.countArticlesInCategory(
    idParsed.data,
  );
  if (countError) return mapTaxonomyError(countError, "category");
  if (count > 0) {
    return {
      ok: false,
      status: 409,
      error: `Cannot delete category while ${count} article(s) reference it. Reassign those articles first.`,
    };
  }

  const { data, error } = await deps.store.deleteCategory(idParsed.data);
  if (error) return mapTaxonomyError(error, "category");
  if (!data) return { ok: false, status: 404, error: "Category not found." };
  return { ok: true, status: 200, data };
}

export async function createTagCore(
  deps: TaxonomyServiceDeps,
  rawInput: unknown,
): Promise<TaxonomyMutationResult<{ id: string }>> {
  const auth = await deps.requireAdmin();
  if (!auth.ok) return { ok: false, status: auth.status, error: auth.error };

  const parsed = tagInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Invalid tag input.",
    };
  }

  const { data, error } = await deps.store.createTag(parsed.data);
  if (error) return mapTaxonomyError(error, "tag");
  if (!data) {
    return { ok: false, status: 500, error: "Failed to create tag." };
  }
  return { ok: true, status: 201, data };
}

export async function updateTagCore(
  deps: TaxonomyServiceDeps,
  rawId: unknown,
  rawInput: unknown,
): Promise<TaxonomyMutationResult<{ id: string }>> {
  const auth = await deps.requireAdmin();
  if (!auth.ok) return { ok: false, status: auth.status, error: auth.error };

  const idParsed = uuidSchema.safeParse(rawId);
  if (!idParsed.success) {
    return { ok: false, status: 400, error: "Invalid tag ID." };
  }

  const parsed = tagInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Invalid tag input.",
    };
  }

  const { data, error } = await deps.store.updateTag(idParsed.data, parsed.data);
  if (error) return mapTaxonomyError(error, "tag");
  if (!data) return { ok: false, status: 404, error: "Tag not found." };
  return { ok: true, status: 200, data };
}

export async function deleteTagCore(
  deps: TaxonomyServiceDeps,
  rawId: unknown,
): Promise<TaxonomyMutationResult<{ id: string }>> {
  const auth = await deps.requireAdmin();
  if (!auth.ok) return { ok: false, status: auth.status, error: auth.error };

  const idParsed = uuidSchema.safeParse(rawId);
  if (!idParsed.success) {
    return { ok: false, status: 400, error: "Invalid tag ID." };
  }

  const { data, error } = await deps.store.deleteTag(idParsed.data);
  if (error) return mapTaxonomyError(error, "tag");
  if (!data) return { ok: false, status: 404, error: "Tag not found." };
  return { ok: true, status: 200, data };
}

export function createSupabaseTaxonomyStore(
  supabase: SupabaseClient,
): TaxonomyStore {
  return {
    async createCategory(input) {
      const { data, error } = await supabase
        .from("categories")
        .insert(input)
        .select("id")
        .single();
      return {
        data: (data as { id: string } | null) ?? null,
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
    async updateCategory(id, input) {
      const { data, error } = await supabase
        .from("categories")
        .update(input)
        .eq("id", id)
        .select("id")
        .maybeSingle();
      return {
        data: (data as { id: string } | null) ?? null,
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
    async countArticlesInCategory(categoryId) {
      const { count, error } = await supabase
        .from("articles")
        .select("id", { count: "exact", head: true })
        .eq("category_id", categoryId);
      return {
        count: count ?? 0,
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
    async deleteCategory(id) {
      const { data, error } = await supabase
        .from("categories")
        .delete()
        .eq("id", id)
        .select("id")
        .maybeSingle();
      return {
        data: (data as { id: string } | null) ?? null,
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
    async createTag(input) {
      const { data, error } = await supabase
        .from("tags")
        .insert(input)
        .select("id")
        .single();
      return {
        data: (data as { id: string } | null) ?? null,
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
    async updateTag(id, input) {
      const { data, error } = await supabase
        .from("tags")
        .update(input)
        .eq("id", id)
        .select("id")
        .maybeSingle();
      return {
        data: (data as { id: string } | null) ?? null,
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
    async deleteTag(id) {
      const { data, error } = await supabase
        .from("tags")
        .delete()
        .eq("id", id)
        .select("id")
        .maybeSingle();
      return {
        data: (data as { id: string } | null) ?? null,
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
  };
}

export async function listCategoriesWithCounts(
  supabase: SupabaseClient,
): Promise<CategoryWithCount[]> {
  const [{ data: categories }, { data: articles }] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, slug, description")
      .order("name", { ascending: true }),
    supabase.from("articles").select("category_id"),
  ]);

  if (!categories) return [];

  const counts = new Map<string, number>();
  for (const row of (articles ?? []) as { category_id: string }[]) {
    counts.set(row.category_id, (counts.get(row.category_id) ?? 0) + 1);
  }

  return (
    categories as {
      id: string;
      name: string;
      slug: string;
      description: string | null;
    }[]
  ).map((cat) => ({
    ...cat,
    articleCount: counts.get(cat.id) ?? 0,
  }));
}

export async function listTagsWithCounts(
  supabase: SupabaseClient,
): Promise<TagWithCount[]> {
  const [{ data: tags }, { data: links }] = await Promise.all([
    supabase
      .from("tags")
      .select("id, name, slug")
      .order("name", { ascending: true }),
    supabase.from("article_tags").select("tag_id"),
  ]);

  if (!tags) return [];

  const counts = new Map<string, number>();
  for (const row of (links ?? []) as { tag_id: string }[]) {
    counts.set(row.tag_id, (counts.get(row.tag_id) ?? 0) + 1);
  }

  return (tags as { id: string; name: string; slug: string }[]).map((tag) => ({
    ...tag,
    articleCount: counts.get(tag.id) ?? 0,
  }));
}
