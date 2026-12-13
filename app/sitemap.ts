import type { MetadataRoute } from "next";
import { getCachedSitemapData } from "../lib/blog/cached";
import { buildSitemapEntries } from "../lib/blog/seo";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { categories, articles } = await getCachedSitemapData();

  return buildSitemapEntries({
    categories,
    articles,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  });
}
