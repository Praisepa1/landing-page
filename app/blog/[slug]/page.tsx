import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArticleCard,
  formatPublicDate,
} from "../../../components/blog/ArticleCard";
import { JsonLdScript } from "../../../components/blog/JsonLdScript";
import { NewsletterForm } from "../../../components/blog/NewsletterForm";
import { TipTapRenderer } from "../../../components/blog/TipTapRenderer";
import {
  getCachedPublishedArticleBySlug,
  getCachedRelatedArticles,
} from "../../../lib/blog/cached";
import {
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
} from "../../../lib/blog/jsonld";
import { buildArticleMetadata } from "../../../lib/blog/metadata";
import { PUBLIC_SITE_BYLINE } from "../../../lib/blog/service";

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await getCachedPublishedArticleBySlug(slug);

  if (!article) {
    return { title: "Article Not Found | Atrick Tech Academy" };
  }

  return buildArticleMetadata({
    article,
    categoryName: article.category.name,
    tagNames: article.tags.map((tag) => tag.name),
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  });
}

export default async function BlogArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await getCachedPublishedArticleBySlug(slug);
  if (!article) {
    notFound();
  }

  const related = await getCachedRelatedArticles(
    article.id,
    article.category_id,
    article.tags.map((tag) => tag.id),
  );

  const publishedLabel = formatPublicDate(article.published_at);
  const showUpdatedDate =
    Date.parse(article.updated_at) - Date.parse(article.published_at) > 60_000;
  const updatedLabel = showUpdatedDate
    ? formatPublicDate(article.updated_at)
    : "";

  const articleJsonLd = buildArticleJsonLd({
    article,
    categoryName: article.category.name,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  });
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(
    [
      { name: "Home", path: "/" },
      { name: "Blog", path: "/blog" },
      {
        name: article.category.name,
        path: `/blog/category/${article.category.slug}`,
      },
      { name: article.title, path: `/blog/${article.slug}` },
    ],
    process.env.NEXT_PUBLIC_SITE_URL,
  );

  return (
    <div className="bg-white">
      <JsonLdScript data={articleJsonLd} />
      <JsonLdScript data={breadcrumbJsonLd} />
      <article className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-12">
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
            <li>
              <Link
                href={`/blog/category/${article.category.slug}`}
                className="hover:text-[#16A34A]"
              >
                {article.category.name}
              </Link>
            </li>
          </ol>
        </nav>

        <header className="mt-6">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <Link
              href={`/blog/category/${article.category.slug}`}
              className="rounded-full bg-[#E9FBEE] px-3 py-1 font-semibold text-[#166534] hover:bg-[#22C55E]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A34A]"
            >
              {article.category.name}
            </Link>
            <span className="font-medium text-[#5B5F6B]">
              {article.readingTimeMinutes} min read
            </span>
          </div>

          <h1 className="mt-4 font-[family-name:var(--font-poppins)] text-3xl font-extrabold tracking-tight text-[#12141C] sm:text-4xl lg:text-[2.5rem] lg:leading-[1.18]">
            {article.title}
          </h1>

          {article.excerpt ? (
            <p className="mt-4 text-lg leading-8 text-[#5B5F6B]">
              {article.excerpt}
            </p>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-[#E7E8ED] py-4 text-sm text-[#5B5F6B]">
            <span className="font-semibold text-[#12141C]">
              By {PUBLIC_SITE_BYLINE}
            </span>
            {publishedLabel ? (
              <span>
                Published{" "}
                <time dateTime={article.published_at}>{publishedLabel}</time>
              </span>
            ) : null}
            {updatedLabel ? (
              <span>
                Updated{" "}
                <time dateTime={article.updated_at}>{updatedLabel}</time>
              </span>
            ) : null}
          </div>
        </header>

        {article.cover_image_url ? (
          <figure className="mt-8 overflow-hidden rounded-2xl border border-[#E7E8ED] bg-[#F7F8FB]">
            <Image
              src={article.cover_image_url}
              alt={article.cover_image_alt?.trim() || article.title}
              width={1200}
              height={630}
              priority
              sizes="(max-width: 1024px) 100vw, 896px"
              className="h-auto w-full object-cover"
            />
          </figure>
        ) : null}

        <div className="mt-8">
          <TipTapRenderer
            content={article.content_json}
            supabaseUrl={process.env.NEXT_PUBLIC_SUPABASE_URL}
            siteUrl={process.env.NEXT_PUBLIC_SITE_URL}
          />
        </div>

        {article.tags.length > 0 ? (
          <footer className="mt-10 border-t border-[#E7E8ED] pt-6">
            <h2 className="text-xs font-semibold tracking-wider text-[#5B5F6B] uppercase">
              Topics
            </h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {article.tags.map((tag) => (
                <li
                  key={tag.id}
                  className="rounded-full border border-[#E7E8ED] bg-[#F7F8FB] px-3 py-1 text-xs font-medium text-[#12141C]"
                >
                  #{tag.name}
                </li>
              ))}
            </ul>
          </footer>
        ) : null}
      </article>

      {related.length > 0 ? (
        <section
          aria-labelledby="related-articles-heading"
          className="border-t border-[#E7E8ED] bg-[#F7F8FB] py-14"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2
              id="related-articles-heading"
              className="font-[family-name:var(--font-poppins)] text-2xl font-bold tracking-tight text-[#12141C]"
            >
              Related Articles
            </h2>
            <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {related.map((item) => (
                <ArticleCard
                  key={item.id}
                  article={item}
                  headingLevel="h3"
                />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <NewsletterForm source="article" />
      </div>
    </div>
  );
}
