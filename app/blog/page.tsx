import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleCard } from "../../components/blog/ArticleCard";
import { BlogSearchForm } from "../../components/blog/BlogSearchForm";
import { CategoryNav } from "../../components/blog/CategoryNav";
import { JsonLdScript } from "../../components/blog/JsonLdScript";
import { NewsletterForm } from "../../components/blog/NewsletterForm";
import { Pagination } from "../../components/blog/Pagination";
import {
  getCachedFeaturedArticles,
  getCachedPublicCategories,
  getCachedPublishedArticlesPage,
} from "../../lib/blog/cached";
import { buildOrganizationJsonLd } from "../../lib/blog/jsonld";
import { buildBlogIndexMetadata } from "../../lib/blog/metadata";
import { isPageOutOfRange, parsePublicPageParam } from "../../lib/blog/service";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}): Promise<Metadata> {
  const resolved = await searchParams;
  const page = parsePublicPageParam(resolved.page) ?? 1;
  return buildBlogIndexMetadata({
    page,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  });
}

export default async function BlogIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const resolved = await searchParams;
  const page = parsePublicPageParam(resolved.page);
  if (page === null) {
    notFound();
  }

  const [categories, paginated, featured] = await Promise.all([
    getCachedPublicCategories(),
    getCachedPublishedArticlesPage(page),
    page === 1 ? getCachedFeaturedArticles(3) : Promise.resolve([]),
  ]);

  if (isPageOutOfRange(page, paginated.totalPages)) {
    notFound();
  }

  const organizationJsonLd = buildOrganizationJsonLd(
    process.env.NEXT_PUBLIC_SITE_URL,
  );

  return (
    <div>
      <JsonLdScript data={organizationJsonLd} />
      <section className="bg-[#0B0F1A] py-14 text-white sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="inline-flex items-center rounded-full bg-[#E9FBEE]/10 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#22C55E] uppercase">
            Atrick Tech Academy Journal
          </p>
          <h1 className="mt-4 max-w-3xl font-[family-name:var(--font-poppins)] text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
            Insights on AI Engineering, Careers &amp; Hardware
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">
            Tutorials, practical systems guides, and career advice built for
            engineers and learners transitioning into modern software and AI.
          </p>
          <div className="mt-7">
            <BlogSearchForm variant="dark" />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <CategoryNav categories={categories} />

        {page === 1 && featured.length > 0 ? (
          <section aria-labelledby="featured-heading" className="mt-10">
            <div className="flex items-baseline justify-between gap-4">
              <h2
                id="featured-heading"
                className="font-[family-name:var(--font-poppins)] text-2xl font-bold tracking-tight text-[#12141C]"
              >
                Featured Articles
              </h2>
            </div>
            <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {featured.map((article, idx) => (
                <ArticleCard
                  key={article.id}
                  article={article}
                  headingLevel="h3"
                  priority={idx === 0}
                />
              ))}
            </div>
          </section>
        ) : null}

        <section aria-labelledby="latest-heading" className="mt-12">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h2
              id="latest-heading"
              className="font-[family-name:var(--font-poppins)] text-2xl font-bold tracking-tight text-[#12141C]"
            >
              {page > 1 ? `Latest Articles — Page ${page}` : "Latest Articles"}
            </h2>
            {paginated.totalCount > 0 ? (
              <p className="text-sm text-[#5B5F6B]">
                {paginated.totalCount}{" "}
                {paginated.totalCount === 1 ? "article" : "articles"} published
              </p>
            ) : null}
          </div>

          {paginated.items.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-[#E7E8ED] bg-white p-10 text-center">
              <p className="font-[family-name:var(--font-poppins)] text-lg font-semibold text-[#12141C]">
                No articles published yet
              </p>
              <p className="mt-2 text-sm text-[#5B5F6B]">
                New guides on AI and Technology, Career and Education, and
                Gadgets and Hardware will appear here once published.
              </p>
            </div>
          ) : (
            <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {paginated.items.map((article, idx) => (
                <ArticleCard
                  key={article.id}
                  article={article}
                  headingLevel="h3"
                  priority={page === 1 && featured.length === 0 && idx === 0}
                />
              ))}
            </div>
          )}

          <Pagination
            basePath="/blog"
            currentPage={paginated.page}
            totalPages={paginated.totalPages}
          />
        </section>

        <div className="mt-16">
          <NewsletterForm source="blog" />
        </div>
      </div>
    </div>
  );
}
