import { unstable_cache } from "next/cache";
import { createPublicClient } from "../supabase/public";
import {
  PUBLIC_ARTICLES_PAGE_SIZE,
  getFeaturedArticles,
  getPublicCategories,
  getPublicCategoryBySlug,
  getPublishedArticleBySlug,
  getPublishedArticlesPage,
  getRelatedArticles,
} from "./service";

export const BLOG_ARTICLES_TAG = "blog-articles";
export const BLOG_CATEGORIES_TAG = "blog-categories";
export const BLOG_REVALIDATE_SECONDS = 300;

export function getArticleSlugTag(slug: string): string {
  return `blog-article:${slug.trim().toLowerCase()}`;
}

export async function getCachedPublicCategories() {
  return unstable_cache(
    async () => getPublicCategories(createPublicClient()),
    ["blog-public-categories"],
    {
      revalidate: BLOG_REVALIDATE_SECONDS,
      tags: [BLOG_CATEGORIES_TAG],
    },
  )();
}

export async function getCachedFeaturedArticles(limit = 3) {
  return unstable_cache(
    async () => {
      const now = new Date();
      return getFeaturedArticles(
        createPublicClient(),
        limit,
        now,
        process.env.NEXT_PUBLIC_SUPABASE_URL,
      );
    },
    ["blog-featured-articles", String(limit)],
    {
      revalidate: BLOG_REVALIDATE_SECONDS,
      tags: [BLOG_ARTICLES_TAG],
    },
  )();
}

export async function getCachedPublishedArticlesPage(page: number) {
  return unstable_cache(
    async () => {
      const now = new Date();
      return getPublishedArticlesPage(createPublicClient(), {
        page,
        pageSize: PUBLIC_ARTICLES_PAGE_SIZE,
        now,
        supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
      });
    },
    ["blog-articles-page", String(page)],
    {
      revalidate: BLOG_REVALIDATE_SECONDS,
      tags: [BLOG_ARTICLES_TAG],
    },
  )();
}

export async function getCachedCategoryArticlesPage(
  categorySlug: string,
  page: number,
) {
  const cleanSlug = categorySlug.trim().toLowerCase();
  return unstable_cache(
    async () => {
      const client = createPublicClient();
      const category = await getPublicCategoryBySlug(client, cleanSlug);
      if (!category) return null;

      const now = new Date();
      const articles = await getPublishedArticlesPage(client, {
        page,
        pageSize: PUBLIC_ARTICLES_PAGE_SIZE,
        categoryId: category.id,
        now,
        supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
      });
      return { category, articles };
    },
    ["blog-category-articles", cleanSlug, String(page)],
    {
      revalidate: BLOG_REVALIDATE_SECONDS,
      tags: [BLOG_ARTICLES_TAG, BLOG_CATEGORIES_TAG],
    },
  )();
}

export async function getCachedPublishedArticleBySlug(slug: string) {
  const cleanSlug = slug.trim().toLowerCase();
  return unstable_cache(
    async () => {
      const now = new Date();
      return getPublishedArticleBySlug(
        createPublicClient(),
        cleanSlug,
        now,
        process.env.NEXT_PUBLIC_SUPABASE_URL,
      );
    },
    ["blog-article-by-slug", cleanSlug],
    {
      revalidate: BLOG_REVALIDATE_SECONDS,
      tags: [BLOG_ARTICLES_TAG, getArticleSlugTag(cleanSlug)],
    },
  )();
}

export async function getCachedRelatedArticles(
  articleId: string,
  categoryId: string,
  tagIds: string[],
) {
  const sortedTagKey = [...tagIds].sort().join(",");
  return unstable_cache(
    async () => {
      const now = new Date();
      return getRelatedArticles(createPublicClient(), {
        articleId,
        categoryId,
        tagIds,
        limit: 3,
        now,
        supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
      });
    },
    ["blog-related-articles", articleId, categoryId, sortedTagKey],
    {
      revalidate: BLOG_REVALIDATE_SECONDS,
      tags: [BLOG_ARTICLES_TAG],
    },
  )();
}

export async function getCachedSitemapData() {
  return unstable_cache(
    async () => {
      const now = new Date();
      const nowIso = now.toISOString();
      const client = createPublicClient();
      const [categories, articlesRes] = await Promise.all([
        getPublicCategories(client),
        client
          .from("articles")
          .select("slug, status, published_at, updated_at")
          .eq("status", "published")
          .not("published_at", "is", null)
          .lte("published_at", nowIso)
          .order("published_at", { ascending: false }),
      ]);

      const articles = (articlesRes.data ?? []) as Array<{
        slug: string;
        status: string;
        published_at: string | null;
        updated_at: string | null;
      }>;

      return { categories, articles };
    },
    ["blog-sitemap-data"],
    {
      revalidate: BLOG_REVALIDATE_SECONDS,
      tags: [BLOG_ARTICLES_TAG, BLOG_CATEGORIES_TAG],
    },
  )();
}

export async function getCachedRssArticles(limit = 20) {
  return unstable_cache(
    async () => {
      const now = new Date();
      const nowIso = now.toISOString();
      const client = createPublicClient();
      const { data } = await client
        .from("articles")
        .select(
          "title, slug, excerpt, status, published_at, category:categories(name)",
        )
        .eq("status", "published")
        .not("published_at", "is", null)
        .lte("published_at", nowIso)
        .order("published_at", { ascending: false })
        .limit(limit);

      return (
        (data ?? []) as Array<{
          title: string;
          slug: string;
          excerpt: string | null;
          status: string;
          published_at: string | null;
          category: { name: string } | Array<{ name: string }> | null;
        }>
      ).map((row) => {
        const cat = Array.isArray(row.category)
          ? row.category[0]
          : row.category;
        return {
          title: row.title,
          slug: row.slug,
          excerpt: row.excerpt,
          status: row.status,
          published_at: row.published_at,
          categoryName: cat?.name ?? "Blog",
        };
      });
    },
    ["blog-rss-articles", String(limit)],
    {
      revalidate: BLOG_REVALIDATE_SECONDS,
      tags: [BLOG_ARTICLES_TAG],
    },
  )();
}
