import {
  SLUG_REGEX,
  isReservedArticleSlug,
} from "../validations/article.ts";
import { resolveSiteOrigin } from "./metadata.ts";
import { isPubliclyVisibleArticle } from "./service.ts";

/**
 * Flip to `true` once /privacy placeholder copy in app/privacy/page.tsx
 * has been replaced with final policy text.
 */
export const INCLUDE_PRIVACY_IN_SITEMAP = false;

export interface SitemapCategoryInput {
  slug: string;
}

export interface SitemapArticleInput {
  slug: string;
  status: string;
  published_at: string | null;
  updated_at: string | null;
}

export interface SitemapEntry {
  url: string;
  lastModified?: Date;
  changeFrequency?:
    | "always"
    | "hourly"
    | "daily"
    | "weekly"
    | "monthly"
    | "yearly"
    | "never";
  priority?: number;
}

export interface RobotsConfigShape {
  rules: {
    userAgent: string;
    allow: string | string[];
    disallow: string | string[];
  };
  sitemap: string;
}

export function buildSitemapEntries(options: {
  categories: SitemapCategoryInput[];
  articles: SitemapArticleInput[];
  siteUrl?: string;
  now?: Date;
  includePrivacy?: boolean;
}): SitemapEntry[] {
  const origin = resolveSiteOrigin(options.siteUrl);
  const now = options.now ?? new Date();
  const includePrivacy =
    options.includePrivacy ?? INCLUDE_PRIVACY_IN_SITEMAP;

  const entries: SitemapEntry[] = [
    {
      url: `${origin}/`,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${origin}/register/register.html`,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${origin}/blog`,
      changeFrequency: "daily",
      priority: 0.8,
    },
  ];

  if (includePrivacy) {
    entries.push({
      url: `${origin}/privacy`,
      changeFrequency: "yearly",
      priority: 0.3,
    });
  }

  for (const category of options.categories) {
    const cleanSlug = category.slug.trim().toLowerCase();
    if (!SLUG_REGEX.test(cleanSlug)) continue;
    entries.push({
      url: `${origin}/blog/category/${cleanSlug}`,
      changeFrequency: "weekly",
      priority: 0.7,
    });
  }

  for (const article of options.articles) {
    if (!isPubliclyVisibleArticle(article, now)) continue;
    const cleanSlug = article.slug.trim().toLowerCase();
    if (!SLUG_REGEX.test(cleanSlug) || isReservedArticleSlug(cleanSlug)) {
      continue;
    }

    const timestamp = article.updated_at || article.published_at;
    const lastModified = timestamp ? new Date(timestamp) : undefined;
    entries.push({
      url: `${origin}/blog/${cleanSlug}`,
      lastModified:
        lastModified && !Number.isNaN(lastModified.getTime())
          ? lastModified
          : undefined,
      changeFrequency: "weekly",
      priority: 0.7,
    });
  }

  return entries;
}

export function buildRobotsConfig(siteUrl?: string): RobotsConfigShape {
  const origin = resolveSiteOrigin(siteUrl);
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Do NOT disallow /legacy/ — crawlers must be able to read its X-Robots-Tag: noindex header.
      disallow: ["/admin", "/api", "/blog/search"],
    },
    sitemap: `${origin}/sitemap.xml`,
  };
}
