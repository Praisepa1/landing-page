import type { SupabaseClient } from "@supabase/supabase-js";
import { SLUG_REGEX } from "../validations/article.ts";
import { isAllowedBlogMediaUrl } from "../validations/urls.ts";

export const PUBLIC_ARTICLES_PAGE_SIZE = 9;
export const PUBLIC_SITE_BYLINE = "Atrick Tech Academy";
export const SEARCH_QUERY_MAX_CHARS = 200;

export interface PublicCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
}

export interface PublicTag {
  id: string;
  name: string;
  slug: string;
}

export interface PublicArticleSummary {
  id: string;
  category_id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  cover_image_url: string | null;
  cover_image_alt: string | null;
  featured: boolean;
  published_at: string;
  updated_at: string;
  category: PublicCategory;
  readingTimeMinutes: number;
}

export interface PublicArticleDetail {
  id: string;
  category_id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content_json: unknown;
  cover_image_url: string | null;
  cover_image_alt: string | null;
  featured: boolean;
  seo_title: string | null;
  seo_description: string | null;
  canonical_url: string | null;
  published_at: string;
  updated_at: string;
  category: PublicCategory;
  tags: PublicTag[];
  readingTimeMinutes: number;
}

export interface PaginatedPublicArticles {
  items: PublicArticleSummary[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export function isPubliclyVisibleArticle(
  row: { status?: unknown; published_at?: unknown },
  now: Date = new Date(),
): boolean {
  if (row.status !== "published") return false;
  if (typeof row.published_at !== "string" || !row.published_at.trim()) {
    return false;
  }
  const publishedMs = Date.parse(row.published_at);
  if (Number.isNaN(publishedMs)) return false;
  return publishedMs <= now.getTime();
}

/**
 * Strict positive integer page parser for public pagination.
 * Returns null for invalid values ("0", "-2", "abc", "1.5") so callers trigger notFound().
 */
export function parsePublicPageParam(rawPage: unknown): number | null {
  if (rawPage === undefined || rawPage === null) return 1;
  const value = Array.isArray(rawPage) ? rawPage[0] : rawPage;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed === "") return 1;
  if (!/^[1-9]\d*$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num < 1) return null;
  return num;
}

export function isPageOutOfRange(page: number, totalPages: number): boolean {
  return page > Math.max(1, totalPages);
}

export function sanitizeSearchQuery(rawQuery: unknown): string {
  const value = Array.isArray(rawQuery) ? rawQuery[0] : rawQuery;
  if (typeof value !== "string") return "";
  return value.trim().slice(0, SEARCH_QUERY_MAX_CHARS);
}

function collectTextWords(node: unknown, words: string[]): void {
  if (!node || typeof node !== "object") return;
  const record = node as { text?: unknown; content?: unknown };
  if (typeof record.text === "string") {
    const tokens = record.text
      .trim()
      .split(/\s+/)
      .filter((t) => t.length > 0);
    words.push(...tokens);
  }
  if (Array.isArray(record.content)) {
    for (const child of record.content) {
      collectTextWords(child, words);
    }
  }
}

export function estimateReadingTimeMinutes(contentJson: unknown): number {
  const words: string[] = [];
  collectTextWords(contentJson, words);
  return Math.max(1, Math.ceil(words.length / 200));
}

function normalizeCategory(
  raw:
    | PublicCategory
    | PublicCategory[]
    | null
    | undefined,
): PublicCategory {
  const item = Array.isArray(raw) ? raw[0] : raw;
  return (
    item ?? {
      id: "",
      name: "General",
      slug: "ai-and-technology",
      description: null,
    }
  );
}

function safeCoverUrl(
  url: string | null | undefined,
  supabaseUrl?: string,
): string | null {
  if (!url) return null;
  return isAllowedBlogMediaUrl(url, supabaseUrl) ? url : null;
}

interface RawPublicArticleRow {
  id: string;
  category_id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content_json: unknown;
  cover_image_url: string | null;
  cover_image_alt: string | null;
  featured: boolean;
  status: string;
  seo_title?: string | null;
  seo_description?: string | null;
  canonical_url?: string | null;
  published_at: string | null;
  updated_at: string;
  category: PublicCategory | PublicCategory[] | null;
}

function toSummary(
  row: RawPublicArticleRow,
  supabaseUrl?: string,
): PublicArticleSummary {
  return {
    id: row.id,
    category_id: row.category_id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    cover_image_url: safeCoverUrl(row.cover_image_url, supabaseUrl),
    cover_image_alt: row.cover_image_alt,
    featured: row.featured,
    published_at: row.published_at as string,
    updated_at: row.updated_at,
    category: normalizeCategory(row.category),
    readingTimeMinutes: estimateReadingTimeMinutes(row.content_json),
  };
}

export function mergeRelatedArticles(
  sameCategory: PublicArticleSummary[],
  tagRanked: Array<{ article: PublicArticleSummary; sharedTagCount: number }>,
  limit = 3,
): PublicArticleSummary[] {
  const result: PublicArticleSummary[] = [];
  const seen = new Set<string>();

  for (const item of sameCategory) {
    if (result.length >= limit) break;
    if (!seen.has(item.id)) {
      seen.add(item.id);
      result.push(item);
    }
  }

  if (result.length < limit && tagRanked.length > 0) {
    const sorted = [...tagRanked].sort((a, b) => {
      if (b.sharedTagCount !== a.sharedTagCount) {
        return b.sharedTagCount - a.sharedTagCount;
      }
      return Date.parse(b.article.published_at) - Date.parse(a.article.published_at);
    });

    for (const entry of sorted) {
      if (result.length >= limit) break;
      if (!seen.has(entry.article.id)) {
        seen.add(entry.article.id);
        result.push(entry.article);
      }
    }
  }

  return result;
}

const PUBLIC_SUMMARY_SELECT =
  "id, category_id, title, slug, excerpt, content_json, cover_image_url, cover_image_alt, featured, status, published_at, updated_at, category:categories(id, name, slug, description)";

export async function getPublicCategories(
  supabase: SupabaseClient,
): Promise<PublicCategory[]> {
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, slug, description")
    .order("name", { ascending: true });

  if (error || !data) return [];
  return data as PublicCategory[];
}

export async function getPublicCategoryBySlug(
  supabase: SupabaseClient,
  slug: string,
): Promise<PublicCategory | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!SLUG_REGEX.test(cleanSlug)) return null;

  const { data, error } = await supabase
    .from("categories")
    .select("id, name, slug, description")
    .eq("slug", cleanSlug)
    .maybeSingle();

  if (error || !data) return null;
  return data as PublicCategory;
}

export async function getFeaturedArticles(
  supabase: SupabaseClient,
  limit = 3,
  now: Date = new Date(),
  supabaseUrl?: string,
): Promise<PublicArticleSummary[]> {
  const nowIso = now.toISOString();
  const { data, error } = await supabase
    .from("articles")
    .select(PUBLIC_SUMMARY_SELECT)
    .eq("status", "published")
    .eq("featured", true)
    .not("published_at", "is", null)
    .lte("published_at", nowIso)
    .order("published_at", { ascending: false })
    .limit(limit);

  if (error || !data) return [];
  return (data as RawPublicArticleRow[])
    .filter((row) => isPubliclyVisibleArticle(row, now))
    .map((row) => toSummary(row, supabaseUrl));
}

export async function getPublishedArticlesPage(
  supabase: SupabaseClient,
  options?: {
    page?: number;
    pageSize?: number;
    categoryId?: string;
    now?: Date;
    supabaseUrl?: string;
  },
): Promise<PaginatedPublicArticles> {
  const page = Math.max(1, options?.page ?? 1);
  const pageSize = Math.max(1, options?.pageSize ?? PUBLIC_ARTICLES_PAGE_SIZE);
  const now = options?.now ?? new Date();
  const nowIso = now.toISOString();
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("articles")
    .select(PUBLIC_SUMMARY_SELECT, { count: "exact" })
    .eq("status", "published")
    .not("published_at", "is", null)
    .lte("published_at", nowIso);

  if (options?.categoryId) {
    query = query.eq("category_id", options.categoryId);
  }

  const { data, count, error } = await query
    .order("published_at", { ascending: false })
    .range(from, to);

  if (error || !data) {
    return { items: [], totalCount: 0, page, pageSize, totalPages: 1 };
  }

  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const items = (data as RawPublicArticleRow[])
    .filter((row) => isPubliclyVisibleArticle(row, now))
    .map((row) => toSummary(row, options?.supabaseUrl));

  return { items, totalCount, page, pageSize, totalPages };
}

export async function getPublishedArticleBySlug(
  supabase: SupabaseClient,
  slug: string,
  now: Date = new Date(),
  supabaseUrl?: string,
): Promise<PublicArticleDetail | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!SLUG_REGEX.test(cleanSlug)) return null;

  const nowIso = now.toISOString();
  const { data, error } = await supabase
    .from("articles")
    .select(
      "id, category_id, title, slug, excerpt, content_json, cover_image_url, cover_image_alt, featured, status, seo_title, seo_description, canonical_url, published_at, updated_at, category:categories(id, name, slug, description)",
    )
    .eq("slug", cleanSlug)
    .eq("status", "published")
    .not("published_at", "is", null)
    .lte("published_at", nowIso)
    .maybeSingle();

  if (error || !data) return null;
  const row = data as RawPublicArticleRow;
  if (!isPubliclyVisibleArticle(row, now)) return null;

  const { data: tagRows } = await supabase
    .from("article_tags")
    .select("tag:tags(id, name, slug)")
    .eq("article_id", row.id);

  const tags: PublicTag[] = [];
  if (Array.isArray(tagRows)) {
    for (const item of tagRows as Array<{
      tag: PublicTag | PublicTag[] | null;
    }>) {
      const t = Array.isArray(item.tag) ? item.tag[0] : item.tag;
      if (t && t.id && t.name) {
        tags.push(t);
      }
    }
  }
  tags.sort((a, b) => a.name.localeCompare(b.name));

  return {
    id: row.id,
    category_id: row.category_id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    content_json: row.content_json,
    cover_image_url: safeCoverUrl(row.cover_image_url, supabaseUrl),
    cover_image_alt: row.cover_image_alt,
    featured: row.featured,
    seo_title: row.seo_title ?? null,
    seo_description: row.seo_description ?? null,
    canonical_url: row.canonical_url ?? null,
    published_at: row.published_at as string,
    updated_at: row.updated_at,
    category: normalizeCategory(row.category),
    tags,
    readingTimeMinutes: estimateReadingTimeMinutes(row.content_json),
  };
}

export async function getRelatedArticles(
  supabase: SupabaseClient,
  options: {
    articleId: string;
    categoryId: string;
    tagIds: string[];
    limit?: number;
    now?: Date;
    supabaseUrl?: string;
  },
): Promise<PublicArticleSummary[]> {
  const limit = options.limit ?? 3;
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();

  const { data: sameCategoryData } = await supabase
    .from("articles")
    .select(PUBLIC_SUMMARY_SELECT)
    .eq("status", "published")
    .eq("category_id", options.categoryId)
    .neq("id", options.articleId)
    .not("published_at", "is", null)
    .lte("published_at", nowIso)
    .order("published_at", { ascending: false })
    .limit(limit);

  const sameCategory = ((sameCategoryData ?? []) as RawPublicArticleRow[])
    .filter((row) => isPubliclyVisibleArticle(row, now))
    .map((row) => toSummary(row, options.supabaseUrl));

  if (sameCategory.length >= limit || options.tagIds.length === 0) {
    return sameCategory.slice(0, limit);
  }

  const { data: sharedLinks } = await supabase
    .from("article_tags")
    .select("article_id, tag_id")
    .in("tag_id", options.tagIds)
    .neq("article_id", options.articleId);

  const tagCountByArticle = new Map<string, number>();
  const existingIds = new Set(sameCategory.map((a) => a.id));

  for (const link of (sharedLinks ?? []) as Array<{
    article_id: string;
    tag_id: string;
  }>) {
    if (!existingIds.has(link.article_id)) {
      tagCountByArticle.set(
        link.article_id,
        (tagCountByArticle.get(link.article_id) ?? 0) + 1,
      );
    }
  }

  const candidateIds = Array.from(tagCountByArticle.keys());
  if (candidateIds.length === 0) {
    return sameCategory;
  }

  const { data: tagArticleData } = await supabase
    .from("articles")
    .select(PUBLIC_SUMMARY_SELECT)
    .in("id", candidateIds)
    .eq("status", "published")
    .not("published_at", "is", null)
    .lte("published_at", nowIso);

  const tagRanked = ((tagArticleData ?? []) as RawPublicArticleRow[])
    .filter((row) => isPubliclyVisibleArticle(row, now))
    .map((row) => ({
      article: toSummary(row, options.supabaseUrl),
      sharedTagCount: tagCountByArticle.get(row.id) ?? 0,
    }));

  return mergeRelatedArticles(sameCategory, tagRanked, limit);
}

export interface SearchArticleResultItem {
  id: string;
  category_id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  cover_image_url: string | null;
  cover_image_alt: string | null;
  featured: boolean;
  published_at: string;
  updated_at: string;
  category_name: string;
  category_slug: string;
  rank: number;
}

export async function searchPublishedArticles(
  supabase: SupabaseClient,
  options: {
    query: string;
    page?: number;
    pageSize?: number;
    supabaseUrl?: string;
  },
): Promise<{
  query: string;
  items: SearchArticleResultItem[];
  totalCount: number;
  page: number;
  totalPages: number;
}> {
  const cleanQuery = sanitizeSearchQuery(options.query);
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.max(1, options.pageSize ?? PUBLIC_ARTICLES_PAGE_SIZE);

  if (!cleanQuery) {
    return {
      query: "",
      items: [],
      totalCount: 0,
      page,
      totalPages: 1,
    };
  }

  const offset = (page - 1) * pageSize;
  const { data, error } = await supabase.rpc("search_articles", {
    query_text: cleanQuery,
    max_results: pageSize,
    offset_count: offset,
  });

  if (error || !Array.isArray(data) || data.length === 0) {
    return {
      query: cleanQuery,
      items: [],
      totalCount: 0,
      page,
      totalPages: 1,
    };
  }

  const rows = data as Array<SearchArticleResultItem & { total_count: number | string }>;
  const totalCount = Number(rows[0]?.total_count ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const items: SearchArticleResultItem[] = rows.map((row) => ({
    id: row.id,
    category_id: row.category_id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    cover_image_url: safeCoverUrl(row.cover_image_url, options.supabaseUrl),
    cover_image_alt: row.cover_image_alt,
    featured: row.featured,
    published_at: row.published_at,
    updated_at: row.updated_at,
    category_name: row.category_name,
    category_slug: row.category_slug,
    rank: row.rank,
  }));

  return {
    query: cleanQuery,
    items,
    totalCount,
    page,
    totalPages,
  };
}
