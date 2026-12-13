import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  parseArticleInput,
  parseAdminArticlesQuery,
  uuidSchema,
  type AdminStatusFilter,
  type ValidatedArticleInput,
} from "../validations/article.ts";
import {
  hasPublishableContent,
  validateTipTapContent,
  type TipTapDocument,
} from "../validations/tiptap.ts";

export const ADMIN_ARTICLES_PAGE_SIZE = 15;

export function getCurrentTimestampMs(): number {
  return Date.now();
}

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description: string | null;
}

export interface TagRecord {
  id: string;
  name: string;
  slug: string;
}

export type ValidatedArticleRow = Omit<ValidatedArticleInput, "tag_ids">;

export interface ArticleRecord {
  id: string;
  author_id: string;
  category_id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content_json: TipTapDocument;
  cover_image_url: string | null;
  cover_image_alt: string | null;
  featured: boolean;
  status: "draft" | "published";
  seo_title: string | null;
  seo_description: string | null;
  canonical_url: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminArticleListItem {
  id: string;
  title: string;
  slug: string;
  status: "draft" | "published";
  featured: boolean;
  published_at: string | null;
  updated_at: string;
  category: { id: string; name: string; slug: string } | null;
}

export type AuthCheckResult =
  | { ok: true; userId: string }
  | { ok: false; status: 401 | 403; error: string };

export interface ArticleMutationResult<T = undefined> {
  ok: boolean;
  status: number;
  error?: string;
  fieldErrors?: Record<string, string>;
  data?: T;
}

export interface ArticleStoreError {
  code?: string;
  message: string;
}

export interface ArticleStore {
  getById(id: string): Promise<{ data: ArticleRecord | null; error: ArticleStoreError | null }>;
  create(
    row: ValidatedArticleRow & { author_id: string },
  ): Promise<{ data: { id: string } | null; error: ArticleStoreError | null }>;
  update(
    id: string,
    row: ValidatedArticleRow,
  ): Promise<{ data: { id: string } | null; error: ArticleStoreError | null }>;
  updateStatus(
    id: string,
    patch: { status: "draft" | "published"; published_at?: string | null },
  ): Promise<{ data: { id: string } | null; error: ArticleStoreError | null }>;
  deleteById(
    id: string,
  ): Promise<{ data: { id: string } | null; error: ArticleStoreError | null }>;
  getTagIds?(
    articleId: string,
  ): Promise<{ data: string[]; error: ArticleStoreError | null }>;
  addTags?(
    articleId: string,
    tagIds: string[],
  ): Promise<{ error: ArticleStoreError | null }>;
  removeTags?(
    articleId: string,
    tagIds: string[],
  ): Promise<{ error: ArticleStoreError | null }>;
}

export interface ArticleServiceDeps {
  requireAdmin: () => Promise<AuthCheckResult>;
  store: ArticleStore;
  supabaseUrl?: string;
  now?: () => Date;
}

function mapStoreError(err: ArticleStoreError): ArticleMutationResult<never> {
  if (err.code === "23505") {
    return {
      ok: false,
      status: 409,
      error: "An article with this slug already exists.",
      fieldErrors: { slug: "An article with this slug already exists." },
    };
  }
  if (err.code === "23503") {
    return {
      ok: false,
      status: 400,
      error: "Selected category does not exist.",
      fieldErrors: { category_id: "Selected category does not exist." },
    };
  }
  return {
    ok: false,
    status: 500,
    error: err.message || "Unexpected database error.",
  };
}

/**
 * Sync article_tags safely: insert new links FIRST, then remove deselected links.
 * If inserting new links fails, existing tags on the article remain intact.
 */
export async function syncArticleTags(
  store: ArticleStore,
  articleId: string,
  desiredTagIds: string[],
): Promise<ArticleStoreError | null> {
  if (!store.getTagIds || !store.addTags || !store.removeTags) {
    return null;
  }

  const { data: currentTagIds, error: readErr } =
    await store.getTagIds(articleId);
  if (readErr) return readErr;

  const currentSet = new Set(currentTagIds);
  const desiredSet = new Set(desiredTagIds);

  const toInsert = desiredTagIds.filter((id) => !currentSet.has(id));
  const toDelete = currentTagIds.filter((id) => !desiredSet.has(id));

  if (toInsert.length > 0) {
    const { error: insertErr } = await store.addTags(articleId, toInsert);
    if (insertErr) return insertErr;
  }

  if (toDelete.length > 0) {
    const { error: deleteErr } = await store.removeTags(articleId, toDelete);
    if (deleteErr) return deleteErr;
  }

  return null;
}

export async function createArticleCore(
  deps: ArticleServiceDeps,
  rawInput: unknown,
): Promise<ArticleMutationResult<{ id: string }>> {
  const auth = await deps.requireAdmin();
  if (!auth.ok) {
    return { ok: false, status: auth.status, error: auth.error };
  }

  const parsed = parseArticleInput(rawInput, { supabaseUrl: deps.supabaseUrl });
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const { tag_ids, ...articleFields } = parsed.data;
  const nowIso = (deps.now?.() ?? new Date()).toISOString();

  if (articleFields.status === "published") {
    if (!hasPublishableContent(articleFields.content_json)) {
      return {
        ok: false,
        status: 400,
        error: "Add article text or an image before publishing.",
        fieldErrors: {
          content_json: "Add article text or an image before publishing.",
        },
      };
    }
    articleFields.published_at = articleFields.published_at ?? nowIso;
  }

  const { data, error } = await deps.store.create({
    ...articleFields,
    author_id: auth.userId,
  });

  if (error) return mapStoreError(error);
  if (!data) {
    return { ok: false, status: 500, error: "Failed to create article." };
  }

  if (tag_ids.length > 0) {
    const tagErr = await syncArticleTags(deps.store, data.id, tag_ids);
    if (tagErr) {
      await deps.store.deleteById(data.id);
      return {
        ok: false,
        status: tagErr.code === "23503" ? 400 : 500,
        error:
          tagErr.code === "23503"
            ? "One or more selected tags do not exist."
            : tagErr.message,
      };
    }
  }

  return { ok: true, status: 201, data };
}

export async function updateArticleCore(
  deps: ArticleServiceDeps,
  rawId: unknown,
  rawInput: unknown,
): Promise<ArticleMutationResult<{ id: string }>> {
  const auth = await deps.requireAdmin();
  if (!auth.ok) {
    return { ok: false, status: auth.status, error: auth.error };
  }

  const idParsed = uuidSchema.safeParse(rawId);
  if (!idParsed.success) {
    return { ok: false, status: 400, error: "Invalid article ID." };
  }

  const parsed = parseArticleInput(rawInput, { supabaseUrl: deps.supabaseUrl });
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const { data: existing, error: fetchError } = await deps.store.getById(
    idParsed.data,
  );
  if (fetchError) return mapStoreError(fetchError);
  if (!existing) {
    return { ok: false, status: 404, error: "Article not found." };
  }

  const { tag_ids, ...articleFields } = parsed.data;
  if (
    existing.status === "published" &&
    articleFields.status === "published" &&
    articleFields.slug !== existing.slug
  ) {
    return {
      ok: false,
      status: 400,
      error: "Slug is locked while an article is published. Unpublish first to change it.",
      fieldErrors: {
        slug: "Slug is locked while published. Unpublish first to change it.",
      },
    };
  }

  const nowIso = (deps.now?.() ?? new Date()).toISOString();
  if (articleFields.status === "published") {
    if (!hasPublishableContent(articleFields.content_json)) {
      return {
        ok: false,
        status: 400,
        error: "Add article text or an image before publishing.",
        fieldErrors: {
          content_json: "Add article text or an image before publishing.",
        },
      };
    }
    articleFields.published_at =
      articleFields.published_at ?? existing.published_at ?? nowIso;
  }

  const { data, error } = await deps.store.update(
    idParsed.data,
    articleFields,
  );
  if (error) return mapStoreError(error);
  if (!data) {
    return { ok: false, status: 404, error: "Article not found." };
  }

  const tagErr = await syncArticleTags(deps.store, idParsed.data, tag_ids);
  if (tagErr) {
    return {
      ok: false,
      status: tagErr.code === "23503" ? 400 : 500,
      error:
        tagErr.code === "23503"
          ? "One or more selected tags do not exist."
          : tagErr.message,
    };
  }

  return { ok: true, status: 200, data };
}

export async function publishArticleCore(
  deps: ArticleServiceDeps,
  rawId: unknown,
  rawScheduledAt?: unknown,
): Promise<ArticleMutationResult<{ id: string }>> {
  const auth = await deps.requireAdmin();
  if (!auth.ok) {
    return { ok: false, status: auth.status, error: auth.error };
  }

  const idParsed = uuidSchema.safeParse(rawId);
  if (!idParsed.success) {
    return { ok: false, status: 400, error: "Invalid article ID." };
  }

  let scheduledAt: string | null = null;
  if (typeof rawScheduledAt === "string" && rawScheduledAt.trim().length > 0) {
    const dtParsed = z.iso
      .datetime({ offset: true, message: "Invalid publish date." })
      .safeParse(rawScheduledAt.trim());
    if (!dtParsed.success) {
      return {
        ok: false,
        status: 400,
        error: "Invalid scheduled publish date.",
      };
    }
    scheduledAt = dtParsed.data;
  }

  const { data: existing, error: fetchError } = await deps.store.getById(
    idParsed.data,
  );
  if (fetchError) return mapStoreError(fetchError);
  if (!existing) {
    return { ok: false, status: 404, error: "Article not found." };
  }

  const contentCheck = validateTipTapContent(existing.content_json, {
    supabaseUrl: deps.supabaseUrl,
  });
  if (!contentCheck.success || !hasPublishableContent(contentCheck.data)) {
    return {
      ok: false,
      status: 400,
      error: "Add article text or an image before publishing.",
    };
  }

  const nowIso = (deps.now?.() ?? new Date()).toISOString();
  const nextPublishedAt = scheduledAt ?? existing.published_at ?? nowIso;

  const { data, error } = await deps.store.updateStatus(idParsed.data, {
    status: "published",
    published_at: nextPublishedAt,
  });
  if (error) return mapStoreError(error);
  if (!data) {
    return { ok: false, status: 404, error: "Article not found." };
  }

  return { ok: true, status: 200, data };
}

export async function unpublishArticleCore(
  deps: ArticleServiceDeps,
  rawId: unknown,
): Promise<ArticleMutationResult<{ id: string }>> {
  const auth = await deps.requireAdmin();
  if (!auth.ok) {
    return { ok: false, status: auth.status, error: auth.error };
  }

  const idParsed = uuidSchema.safeParse(rawId);
  if (!idParsed.success) {
    return { ok: false, status: 400, error: "Invalid article ID." };
  }

  const { data, error } = await deps.store.updateStatus(idParsed.data, {
    status: "draft",
  });
  if (error) return mapStoreError(error);
  if (!data) {
    return { ok: false, status: 404, error: "Article not found." };
  }

  return { ok: true, status: 200, data };
}

export async function deleteArticleCore(
  deps: ArticleServiceDeps,
  rawId: unknown,
): Promise<ArticleMutationResult<{ id: string }>> {
  const auth = await deps.requireAdmin();
  if (!auth.ok) {
    return { ok: false, status: auth.status, error: auth.error };
  }

  const idParsed = uuidSchema.safeParse(rawId);
  if (!idParsed.success) {
    return { ok: false, status: 400, error: "Invalid article ID." };
  }

  const { data, error } = await deps.store.deleteById(idParsed.data);
  if (error) return mapStoreError(error);
  if (!data) {
    return { ok: false, status: 404, error: "Article not found." };
  }

  return { ok: true, status: 200, data };
}

export function createSupabaseArticleStore(
  supabase: SupabaseClient,
): ArticleStore {
  return {
    async getById(id) {
      const { data, error } = await supabase
        .from("articles")
        .select(
          "id, author_id, category_id, title, slug, excerpt, content_json, cover_image_url, cover_image_alt, featured, status, seo_title, seo_description, canonical_url, published_at, created_at, updated_at",
        )
        .eq("id", id)
        .maybeSingle();
      return {
        data: (data as ArticleRecord | null) ?? null,
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
    async create(row) {
      const { data, error } = await supabase
        .from("articles")
        .insert(row)
        .select("id")
        .single();
      return {
        data: (data as { id: string } | null) ?? null,
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
    async update(id, row) {
      const { data, error } = await supabase
        .from("articles")
        .update(row)
        .eq("id", id)
        .select("id")
        .maybeSingle();
      return {
        data: (data as { id: string } | null) ?? null,
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
    async updateStatus(id, patch) {
      const { data, error } = await supabase
        .from("articles")
        .update(patch)
        .eq("id", id)
        .select("id")
        .maybeSingle();
      return {
        data: (data as { id: string } | null) ?? null,
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
    async deleteById(id) {
      const { data, error } = await supabase
        .from("articles")
        .delete()
        .eq("id", id)
        .select("id")
        .maybeSingle();
      return {
        data: (data as { id: string } | null) ?? null,
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
    async getTagIds(articleId) {
      const { data, error } = await supabase
        .from("article_tags")
        .select("tag_id")
        .eq("article_id", articleId);
      return {
        data: ((data ?? []) as { tag_id: string }[]).map((r) => r.tag_id),
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
    async addTags(articleId, tagIds) {
      if (tagIds.length === 0) return { error: null };
      const rows = tagIds.map((tag_id) => ({ article_id: articleId, tag_id }));
      const { error } = await supabase.from("article_tags").insert(rows);
      return {
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
    async removeTags(articleId, tagIds) {
      if (tagIds.length === 0) return { error: null };
      const { error } = await supabase
        .from("article_tags")
        .delete()
        .eq("article_id", articleId)
        .in("tag_id", tagIds);
      return {
        error: error ? { code: error.code, message: error.message } : null,
      };
    },
  };
}

export async function listTags(supabase: SupabaseClient): Promise<TagRecord[]> {
  const { data, error } = await supabase
    .from("tags")
    .select("id, name, slug")
    .order("name", { ascending: true });

  if (error || !data) return [];
  return data as TagRecord[];
}

export async function getAdminArticleTagIds(
  supabase: SupabaseClient,
  articleId: string,
): Promise<string[]> {
  const idCheck = uuidSchema.safeParse(articleId);
  if (!idCheck.success) return [];

  const { data, error } = await supabase
    .from("article_tags")
    .select("tag_id")
    .eq("article_id", idCheck.data);

  if (error || !data) return [];
  return (data as { tag_id: string }[]).map((r) => r.tag_id);
}

export async function listCategories(
  supabase: SupabaseClient,
): Promise<CategoryRecord[]> {
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, slug, description")
    .order("name", { ascending: true });

  if (error || !data) return [];
  return data as CategoryRecord[];
}

export async function listAdminArticles(
  supabase: SupabaseClient,
  rawQuery: { status?: unknown; page?: unknown },
): Promise<{
  items: AdminArticleListItem[];
  totalCount: number;
  page: number;
  totalPages: number;
  status: AdminStatusFilter;
}> {
  const { status, page } = parseAdminArticlesQuery(rawQuery);
  const from = (page - 1) * ADMIN_ARTICLES_PAGE_SIZE;
  const to = from + ADMIN_ARTICLES_PAGE_SIZE - 1;
  const nowIso = new Date().toISOString();

  let query = supabase
    .from("articles")
    .select(
      "id, title, slug, status, featured, published_at, updated_at, category:categories(id, name, slug)",
      { count: "exact" },
    );

  if (status === "draft") {
    query = query.eq("status", "draft");
  } else if (status === "published") {
    query = query.eq("status", "published").lte("published_at", nowIso);
  } else if (status === "scheduled") {
    query = query.eq("status", "published").gt("published_at", nowIso);
  }

  const { data, count, error } = await query
    .order("updated_at", { ascending: false })
    .range(from, to);

  if (error || !data) {
    return { items: [], totalCount: 0, page, totalPages: 1, status };
  }

  const totalCount = count ?? 0;
  const totalPages = Math.max(
    1,
    Math.ceil(totalCount / ADMIN_ARTICLES_PAGE_SIZE),
  );

  const items = (data as unknown[]).map((row) => {
    const record = row as {
      id: string;
      title: string;
      slug: string;
      status: "draft" | "published";
      featured: boolean;
      published_at: string | null;
      updated_at: string;
      category:
        | { id: string; name: string; slug: string }
        | { id: string; name: string; slug: string }[]
        | null;
    };
    const cat = Array.isArray(record.category)
      ? (record.category[0] ?? null)
      : record.category;
    return {
      id: record.id,
      title: record.title,
      slug: record.slug,
      status: record.status,
      featured: record.featured,
      published_at: record.published_at,
      updated_at: record.updated_at,
      category: cat,
    };
  });

  return { items, totalCount, page, totalPages, status };
}

export async function getAdminArticleById(
  supabase: SupabaseClient,
  id: string,
): Promise<ArticleRecord | null> {
  const idCheck = uuidSchema.safeParse(id);
  if (!idCheck.success) return null;

  const store = createSupabaseArticleStore(supabase);
  const { data } = await store.getById(idCheck.data);
  return data;
}
