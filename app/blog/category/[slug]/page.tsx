import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleCard } from "../../../../components/blog/ArticleCard";
import { CategoryNav } from "../../../../components/blog/CategoryNav";
import { JsonLdScript } from "../../../../components/blog/JsonLdScript";
import { NewsletterForm } from "../../../../components/blog/NewsletterForm";
import { Pagination } from "../../../../components/blog/Pagination";
import {
  getCachedCategoryArticlesPage,
  getCachedPublicCategories,
} from "../../../../lib/blog/cached";
import { buildBreadcrumbJsonLd } from "../../../../lib/blog/jsonld";
import { buildCategoryMetadata } from "../../../../lib/blog/metadata";
import { isPageOutOfRange, parsePublicPageParam } from "../../../../lib/blog/service";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}): Promise<Metadata> {
  const [{ slug }, resolvedSearch] = await Promise.all([
    params,
    searchParams,
  ]);
  const page = parsePublicPageParam(resolvedSearch.page) ?? 1;
  const result = await getCachedCategoryArticlesPage(slug, page);

  if (!result) {
    return { title: "Category Not Found | Atrick Tech Academy" };
  }

  return buildCategoryMetadata({
    category: result.category,
    page,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  });
}

export default async function BlogCategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const [{ slug }, resolvedSearch] = await Promise.all([
    params,
    searchParams,
  ]);
  const page = parsePublicPageParam(resolvedSearch.page);
  if (page === null) {
    notFound();
  }

  const [categories, categoryPage] = await Promise.all([
    getCachedPublicCategories(),
    getCachedCategoryArticlesPage(slug, page),
  ]);

  if (!categoryPage || isPageOutOfRange(page, categoryPage.articles.totalPages)) {
    notFound();
  }

  const { category, articles } = categoryPage;
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(
    [
      { name: "Home", path: "/" },
      { name: "Blog", path: "/blog" },
      { name: category.name, path: `/blog/category/${category.slug}` },
    ],
    process.env.NEXT_PUBLIC_SITE_URL,
  );

  return (
    <div>
      <JsonLdScript data={breadcrumbJsonLd} />
      <section className="border-b border-[#E7E8ED] bg-white py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <nav aria-label="Breadcrumb" className="text-xs font-medium text-[#5B5F6B]">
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
                {category.name}
              </li>
            </ol>
          </nav>

          <h1 className="mt-4 font-[family-name:var(--font-poppins)] text-3xl font-extrabold tracking-tight text-[#12141C] sm:text-4xl">
            {category.name}
          </h1>
          {category.description ? (
            <p className="mt-3 max-w-2xl text-base leading-7 text-[#5B5F6B]">
              {category.description}
            </p>
          ) : null}
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <CategoryNav categories={categories} activeSlug={category.slug} />

        <section aria-labelledby="category-articles-heading" className="mt-8">
          <h2 id="category-articles-heading" className="sr-only">
            Articles in {category.name}
          </h2>

          {articles.items.length === 0 ? (
            <div className="rounded-2xl border border-[#E7E8ED] bg-white p-10 text-center">
              <p className="font-[family-name:var(--font-poppins)] text-lg font-semibold text-[#12141C]">
                No articles in {category.name} yet
              </p>
              <p className="mt-2 text-sm text-[#5B5F6B]">
                Explore other topics or subscribe below for upcoming releases.
              </p>
              <Link
                href="/blog"
                className="mt-5 inline-flex min-h-[40px] items-center rounded-full bg-[#0B0F1A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#16A34A]"
              >
                Browse All Articles
              </Link>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {articles.items.map((article, idx) => (
                <ArticleCard
                  key={article.id}
                  article={article}
                  headingLevel="h3"
                  priority={idx === 0}
                />
              ))}
            </div>
          )}

          <Pagination
            basePath={`/blog/category/${category.slug}`}
            currentPage={articles.page}
            totalPages={articles.totalPages}
          />
        </section>

        <div className="mt-16">
          <NewsletterForm source="blog" />
        </div>
      </div>
    </div>
  );
}
