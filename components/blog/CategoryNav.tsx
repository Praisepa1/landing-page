import Link from "next/link";
import type { PublicCategory } from "../../lib/blog/service";

export function CategoryNav({
  categories,
  activeSlug,
}: {
  categories: PublicCategory[];
  activeSlug?: string;
}) {
  return (
    <nav aria-label="Blog categories" className="flex flex-wrap gap-2">
      <Link
        href="/blog"
        aria-current={!activeSlug ? "page" : undefined}
        className={`inline-flex min-h-[40px] items-center rounded-full px-4 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A34A] ${
          !activeSlug
            ? "bg-[#0B0F1A] text-white"
            : "border border-[#E7E8ED] bg-white text-[#12141C] hover:border-[#22C55E] hover:text-[#16A34A]"
        }`}
      >
        All Articles
      </Link>
      {categories.map((category) => {
        const isActive = activeSlug === category.slug;
        return (
          <Link
            key={category.id}
            href={`/blog/category/${category.slug}`}
            aria-current={isActive ? "page" : undefined}
            className={`inline-flex min-h-[40px] items-center rounded-full px-4 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A34A] ${
              isActive
                ? "bg-[#0B0F1A] text-white"
                : "border border-[#E7E8ED] bg-white text-[#12141C] hover:border-[#22C55E] hover:text-[#16A34A]"
            }`}
          >
            {category.name}
          </Link>
        );
      })}
    </nav>
  );
}
