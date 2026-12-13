import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleCard } from "../../../components/blog/ArticleCard";
import { BlogSearchForm } from "../../../components/blog/BlogSearchForm";
import { NewsletterForm } from "../../../components/blog/NewsletterForm";
import { Pagination } from "../../../components/blog/Pagination";
import { buildSearchMetadata } from "../../../lib/blog/metadata";
import {
  PUBLIC_ARTICLES_PAGE_SIZE,
  isPageOutOfRange,
  parsePublicPageParam,
  sanitizeSearchQuery,
  searchPublishedArticles,
} from "../../../lib/blog/service";
import { createPublicClient } from "../../../lib/supabase/public";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}): Promise<Metadata> {
  const resolved = await searchParams;
  const query = sanitizeSearchQuery(resolved.q);
  return buildSearchMetadata({
    query,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  });
}

export default async function BlogSearchPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string | string[];
    page?: string | string[];
  }>;
}) {
  const resolved = await searchParams;
  const query = sanitizeSearchQuery(resolved.q);
  const page = parsePublicPageParam(resolved.page);
  if (page === null) {
    notFound();
  }

  if (!query && page > 1) {
    notFound();
  }

  const results = query
    ? await searchPublishedArticles(createPublicClient(), {
        query,
        page,
        pageSize: PUBLIC_ARTICLES_PAGE_SIZE,
        supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
      })
    : {
        query: "",
        items: [],
        totalCount: 0,
        page: 1,
        totalPages: 1,
      };

  if (query && isPageOutOfRange(page, results.totalPages)) {
    notFound();
  }

  return (
    <div>
      <section className="border-b border-[#E7E8ED] bg-white py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <nav
            aria-label="Breadcrumb"
            className="text-xs font-medium text-[#5B5F6B]"
          >
            <ol className="flex flex-wrap items-center gap-2">
              <li>
                <a href="/" className="hover:text-[#16A34A]">
                  Home
                </a>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                <Link href="/blog" className="hover:text-[#16A34A]">
                  Blog
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="font-semibold text-[#12141C]">
                Search
              </li>
            </ol>
          </nav>

          <h1 className="mt-4 font-[family-name:var(--font-poppins)] text-3xl font-extrabold tracking-tight text-[#12141C] sm:text-4xl">
            Search Articles
          </h1>
          <div className="mt-6">
            <BlogSearchForm initialQuery={query} variant="light" />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div aria-live="polite" className="text-sm text-[#5B5F6B]">
          {query ? (
            <p>
              {results.totalCount}{" "}
              {results.totalCount === 1 ? "result" : "results"} for{" "}
              <span className="font-semibold text-[#12141C]">
                &ldquo;{query}&rdquo;
              </span>
            </p>
          ) : (
            <p>Enter a keyword or phrase above to search published articles.</p>
          )}
        </div>

        <section aria-labelledby="search-results-heading" className="mt-6">
          <h2 id="search-results-heading" className="sr-only">
            Search Results
          </h2>

          {query && results.items.length === 0 ? (
            <div className="rounded-2xl border border-[#E7E8ED] bg-white p-10 text-center">
              <p className="font-[family-name:var(--font-poppins)] text-lg font-semibold text-[#12141C]">
                No matching articles found
              </p>
              <p className="mt-2 text-sm text-[#5B5F6B]">
                Try fewer keywords or browse articles by category.
              </p>
              <Link
                href="/blog"
                className="mt-5 inline-flex min-h-[40px] items-center rounded-full bg-[#0B0F1A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#16A34A]"
              >
                Back to Blog
              </Link>
            </div>
          ) : null}

          {results.items.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {results.items.map((item) => (
                <ArticleCard
                  key={item.id}
                  headingLevel="h3"
                  article={{
                    id: item.id,
                    title: item.title,
                    slug: item.slug,
                    excerpt: item.excerpt,
                    cover_image_url: item.cover_image_url,
                    cover_image_alt: item.cover_image_alt,
                    featured: item.featured,
                    published_at: item.published_at,
                    category: {
                      name: item.category_name,
                      slug: item.category_slug,
                    },
                  }}
                />
              ))}
            </div>
          ) : null}

          {query ? (
            <Pagination
              basePath="/blog/search"
              currentPage={results.page}
              totalPages={results.totalPages}
              extraParams={{ q: query }}
            />
          ) : null}
        </section>

        <div className="mt-16">
          <NewsletterForm source="blog" />
        </div>
      </div>
    </div>
  );
}
