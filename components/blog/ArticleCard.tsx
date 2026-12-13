import Image from "next/image";
import Link from "next/link";

export interface ArticleCardData {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  cover_image_url: string | null;
  cover_image_alt: string | null;
  featured: boolean;
  published_at: string;
  category: {
    name: string;
    slug: string;
  };
  readingTimeMinutes?: number;
}

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function formatPublicDate(isoDate: string): string {
  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) return "";
  return dateFormatter.format(new Date(parsed));
}

export function ArticleCard({
  article,
  headingLevel = "h3",
  priority = false,
}: {
  article: ArticleCardData;
  headingLevel?: "h2" | "h3";
  priority?: boolean;
}) {
  const HeadingTag = headingLevel;
  const formattedDate = formatPublicDate(article.published_at);

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#E7E8ED] bg-white shadow-sm transition-shadow hover:shadow-md">
      <Link
        href={`/blog/${article.slug}`}
        className="relative block aspect-[16/9] w-full overflow-hidden bg-[#131A2A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A34A]"
      >
        {article.cover_image_url ? (
          <Image
            src={article.cover_image_url}
            alt={article.cover_image_alt?.trim() || article.title}
            width={800}
            height={450}
            priority={priority}
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex h-full w-full items-end bg-gradient-to-br from-[#0B0F1A] via-[#131A2A] to-[#16A34A]/40 p-5"
          >
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white backdrop-blur">
              {article.category.name}
            </span>
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-6">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            href={`/blog/category/${article.category.slug}`}
            className="rounded-full bg-[#E9FBEE] px-2.5 py-1 font-semibold text-[#166534] transition-colors hover:bg-[#22C55E]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A34A]"
          >
            {article.category.name}
          </Link>
          {article.featured ? (
            <span className="rounded-full bg-[#7C3AED]/10 px-2.5 py-1 font-semibold text-[#6D28D9]">
              Featured
            </span>
          ) : null}
        </div>

        <HeadingTag className="mt-3 font-[family-name:var(--font-poppins)] text-lg font-bold leading-snug text-[#12141C]">
          <Link
            href={`/blog/${article.slug}`}
            className="transition-colors hover:text-[#16A34A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A34A]"
          >
            {article.title}
          </Link>
        </HeadingTag>

        {article.excerpt ? (
          <p className="mt-2 line-clamp-3 flex-1 text-sm leading-6 text-[#5B5F6B]">
            {article.excerpt}
          </p>
        ) : (
          <div className="flex-1" />
        )}

        <div className="mt-5 flex items-center justify-between border-t border-[#E7E8ED] pt-4 text-xs font-medium text-[#5B5F6B]">
          {formattedDate ? (
            <time dateTime={article.published_at}>{formattedDate}</time>
          ) : (
            <span />
          )}
          {article.readingTimeMinutes ? (
            <span>{article.readingTimeMinutes} min read</span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
