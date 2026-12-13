import { getCachedRssArticles } from "../../lib/blog/cached";
import { RSS_MAX_ITEMS, buildRssXml } from "../../lib/blog/rss";

export const revalidate = 300;

export async function GET() {
  const articles = await getCachedRssArticles(RSS_MAX_ITEMS);
  const xml = buildRssXml({
    articles,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  });

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
