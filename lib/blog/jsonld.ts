import { isAllowedBlogMediaUrl } from "../validations/urls.ts";
import {
  DEFAULT_OG_IMAGE_PATH,
  SITE_NAME,
  buildAbsoluteUrl,
  resolveSiteOrigin,
} from "./metadata.ts";
import { isPubliclyVisibleArticle } from "./service.ts";

/**
 * Escapes `<` as `\u003c` so user-authored titles or descriptions can never
 * break out of `<script type="application/ld+json">` tags.
 */
export function safeJsonLdSerialize(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function buildOrganizationJsonLd(siteUrl?: string) {
  const origin = resolveSiteOrigin(siteUrl);
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: origin,
    logo: buildAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, siteUrl),
  };
}

export interface BreadcrumbItemInput {
  name: string;
  path: string;
}

export function buildBreadcrumbJsonLd(
  items: BreadcrumbItemInput[],
  siteUrl?: string,
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: buildAbsoluteUrl(item.path, siteUrl),
    })),
  };
}

export function buildArticleJsonLd(options: {
  article: {
    title: string;
    slug: string;
    excerpt: string | null;
    seo_title: string | null;
    seo_description: string | null;
    canonical_url: string | null;
    cover_image_url: string | null;
    status?: string;
    published_at: string | null;
    updated_at: string;
  };
  categoryName: string;
  siteUrl?: string;
  supabaseUrl?: string;
  now?: Date;
}) {
  if (
    options.article.status !== undefined &&
    !isPubliclyVisibleArticle(options.article, options.now)
  ) {
    return null;
  }

  const origin = resolveSiteOrigin(options.siteUrl);
  const defaultImage = buildAbsoluteUrl(DEFAULT_OG_IMAGE_PATH, options.siteUrl);
  const rawCover = options.article.cover_image_url?.trim();
  const imageUrl =
    rawCover && isAllowedBlogMediaUrl(rawCover, options.supabaseUrl)
      ? rawCover
      : defaultImage;

  const pageUrl = buildAbsoluteUrl(
    `/blog/${options.article.slug}`,
    options.siteUrl,
  );
  const mainUrl = options.article.canonical_url?.trim() || pageUrl;

  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: options.article.seo_title?.trim() || options.article.title,
    description:
      options.article.seo_description?.trim() ||
      options.article.excerpt?.trim() ||
      undefined,
    image: [imageUrl],
    datePublished: options.article.published_at ?? undefined,
    dateModified: options.article.updated_at,
    articleSection: options.categoryName,
    author: {
      "@type": "Organization",
      name: SITE_NAME,
      url: origin,
    },
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: origin,
      logo: {
        "@type": "ImageObject",
        url: defaultImage,
      },
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": mainUrl,
    },
  };
}
