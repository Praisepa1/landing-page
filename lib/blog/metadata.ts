/**
 * Pure metadata builders for public /blog pages.
 * Keeps no Next.js runtime imports so `node --test` can execute directly.
 */

import { isAllowedBlogMediaUrl } from "../validations/urls.ts";

export const SITE_NAME = "Atrick Tech Academy";
export const DEFAULT_SITE_URL = "https://www.atrick-tech-academy.com";
export const DEFAULT_OG_IMAGE_PATH = "/images/Flyer1.png";
export const DEFAULT_OG_IMAGE_ALT =
  "Atrick Tech Academy — AI Engineering Masterclass & Tech Blog";

export function resolveSiteOrigin(
  siteUrl: string | undefined = process.env.NEXT_PUBLIC_SITE_URL,
): string {
  const raw = siteUrl?.trim();
  if (!raw) return DEFAULT_SITE_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return DEFAULT_SITE_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

export function buildAbsoluteUrl(
  pathOrUrl: string,
  siteUrl: string | undefined = process.env.NEXT_PUBLIC_SITE_URL,
): string {
  const origin = resolveSiteOrigin(siteUrl);
  const trimmed = pathOrUrl.trim();
  if (!trimmed) return origin;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  const normalizedPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${origin}${normalizedPath}`;
}

export interface BlogOpenGraphBase {
  title: string;
  description: string;
  url: string;
  siteName: string;
  images: Array<{ url: string; alt: string }>;
}

export interface BlogWebsiteOpenGraph extends BlogOpenGraphBase {
  type: "website";
}

export interface BlogArticleOpenGraph extends BlogOpenGraphBase {
  type: "article";
  publishedTime?: string;
  modifiedTime?: string;
  section?: string;
  tags?: string[];
}

export interface BlogMetadataShape {
  title: string;
  description: string;
  alternates: {
    canonical: string;
  };
  robots?: {
    index: boolean;
    follow: boolean;
  };
  openGraph: BlogWebsiteOpenGraph | BlogArticleOpenGraph;
  twitter: {
    card: "summary_large_image";
    title: string;
    description: string;
    images: string[];
  };
}

export function buildBlogIndexMetadata(options: {
  page: number;
  siteUrl?: string;
}): BlogMetadataShape {
  const pageSuffix = options.page > 1 ? ` — Page ${options.page}` : "";
  const title = `Blog${pageSuffix} | ${SITE_NAME}`;
  const description =
    "Practical insights on AI engineering, tech careers, education, and hardware from Atrick Tech Academy.";
  const path = options.page > 1 ? `/blog?page=${options.page}` : "/blog";
  const canonical = buildAbsoluteUrl(path, options.siteUrl);
  const defaultImage = buildAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, options.siteUrl);

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      siteName: SITE_NAME,
      images: [{ url: defaultImage, alt: DEFAULT_OG_IMAGE_ALT }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [defaultImage],
    },
  };
}

export function buildCategoryMetadata(options: {
  category: { name: string; slug: string; description: string | null };
  page: number;
  siteUrl?: string;
}): BlogMetadataShape {
  const pageSuffix = options.page > 1 ? ` — Page ${options.page}` : "";
  const title = `${options.category.name}${pageSuffix} | Blog | ${SITE_NAME}`;
  const description =
    options.category.description?.trim() ||
    `Articles on ${options.category.name} from ${SITE_NAME}.`;
  const path =
    options.page > 1
      ? `/blog/category/${options.category.slug}?page=${options.page}`
      : `/blog/category/${options.category.slug}`;
  const canonical = buildAbsoluteUrl(path, options.siteUrl);
  const defaultImage = buildAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, options.siteUrl);

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      siteName: SITE_NAME,
      images: [{ url: defaultImage, alt: DEFAULT_OG_IMAGE_ALT }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [defaultImage],
    },
  };
}

export function buildArticleMetadata(options: {
  article: {
    title: string;
    slug: string;
    excerpt: string | null;
    seo_title: string | null;
    seo_description: string | null;
    canonical_url: string | null;
    cover_image_url: string | null;
    cover_image_alt: string | null;
    published_at: string;
    updated_at: string;
  };
  categoryName: string;
  tagNames: string[];
  siteUrl?: string;
  supabaseUrl?: string;
}): BlogMetadataShape {
  const title = options.article.seo_title?.trim() || options.article.title;
  const description =
    options.article.seo_description?.trim() ||
    options.article.excerpt?.trim() ||
    `Read "${options.article.title}" on the ${SITE_NAME} blog.`;
  const pageUrl = buildAbsoluteUrl(
    `/blog/${options.article.slug}`,
    options.siteUrl,
  );
  const canonical = options.article.canonical_url?.trim() || pageUrl;

  const rawCover = options.article.cover_image_url?.trim();
  const validCover =
    rawCover && isAllowedBlogMediaUrl(rawCover, options.supabaseUrl)
      ? rawCover
      : null;

  const imageUrl =
    validCover || buildAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, options.siteUrl);
  const imageAlt = validCover
    ? options.article.cover_image_alt?.trim() || options.article.title
    : DEFAULT_OG_IMAGE_ALT;

  return {
    title: `${title} | ${SITE_NAME}`,
    description,
    alternates: { canonical },
    openGraph: {
      type: "article",
      title,
      description,
      url: pageUrl,
      siteName: SITE_NAME,
      publishedTime: options.article.published_at,
      modifiedTime: options.article.updated_at,
      section: options.categoryName,
      tags: options.tagNames,
      images: [{ url: imageUrl, alt: imageAlt }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}

export function buildStaticPageMetadata(options: {
  title: string;
  description: string;
  path: string;
  siteUrl?: string;
  noIndex?: boolean;
}): BlogMetadataShape {
  const canonical = buildAbsoluteUrl(options.path, options.siteUrl);
  const defaultImage = buildAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, options.siteUrl);

  return {
    title: `${options.title} | ${SITE_NAME}`,
    description: options.description,
    alternates: { canonical },
    ...(options.noIndex ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      type: "website",
      title: options.title,
      description: options.description,
      url: canonical,
      siteName: SITE_NAME,
      images: [{ url: defaultImage, alt: DEFAULT_OG_IMAGE_ALT }],
    },
    twitter: {
      card: "summary_large_image",
      title: options.title,
      description: options.description,
      images: [defaultImage],
    },
  };
}

export function buildSearchMetadata(options: {
  query: string;
  siteUrl?: string;
}): BlogMetadataShape {
  const trimmed = options.query.trim();
  const title = trimmed
    ? `Search: "${trimmed}" | Blog | ${SITE_NAME}`
    : `Search Blog | ${SITE_NAME}`;
  const description = `Search published articles on ${SITE_NAME}.`;
  const canonical = buildAbsoluteUrl("/blog/search", options.siteUrl);
  const defaultImage = buildAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, options.siteUrl);

  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: false, follow: true },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      siteName: SITE_NAME,
      images: [{ url: defaultImage, alt: DEFAULT_OG_IMAGE_ALT }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [defaultImage],
    },
  };
}
