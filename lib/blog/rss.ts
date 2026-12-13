import {
  SLUG_REGEX,
  isReservedArticleSlug,
} from "../validations/article.ts";
import { SITE_NAME, resolveSiteOrigin } from "./metadata.ts";
import { isPubliclyVisibleArticle } from "./service.ts";

export const RSS_MAX_ITEMS = 20;

export interface RssArticleInput {
  title: string;
  slug: string;
  excerpt: string | null;
  status: string;
  published_at: string | null;
  categoryName: string;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function formatRfc822Date(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(0).toUTCString();
  }
  return parsed.toUTCString();
}

export function buildRssXml(options: {
  articles: RssArticleInput[];
  siteUrl?: string;
  now?: Date;
}): string {
  const origin = resolveSiteOrigin(options.siteUrl);
  const now = options.now ?? new Date();

  const publishedItems = options.articles
    .filter((article) => {
      if (!isPubliclyVisibleArticle(article, now)) return false;
      const cleanSlug = article.slug.trim().toLowerCase();
      return SLUG_REGEX.test(cleanSlug) && !isReservedArticleSlug(cleanSlug);
    })
    .sort(
      (a, b) =>
        Date.parse(b.published_at as string) -
        Date.parse(a.published_at as string),
    )
    .slice(0, RSS_MAX_ITEMS);

  const latestPubDate = publishedItems[0]?.published_at
    ? formatRfc822Date(publishedItems[0].published_at)
    : now.toUTCString();

  const feedUrl = `${origin}/rss.xml`;
  const blogUrl = `${origin}/blog`;

  const itemsXml = publishedItems
    .map((article) => {
      const cleanSlug = article.slug.trim().toLowerCase();
      const itemUrl = `${origin}/blog/${cleanSlug}`;
      const pubDate = formatRfc822Date(article.published_at as string);
      const description = article.excerpt?.trim() ?? "";

      return [
        "    <item>",
        `      <title>${escapeXml(article.title)}</title>`,
        `      <link>${escapeXml(itemUrl)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(itemUrl)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <category>${escapeXml(article.categoryName)}</category>`,
        `      <description>${escapeXml(description)}</description>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${escapeXml(`${SITE_NAME} Blog`)}</title>`,
    `    <link>${escapeXml(blogUrl)}</link>`,
    `    <description>${escapeXml(
      "Practical insights on AI engineering, tech careers, education, and hardware from Atrick Tech Academy.",
    )}</description>`,
    "    <language>en-us</language>",
    `    <lastBuildDate>${escapeXml(latestPubDate)}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />`,
    itemsXml,
    "  </channel>",
    "</rss>",
  ]
    .filter((line) => line !== "")
    .join("\n");
}
