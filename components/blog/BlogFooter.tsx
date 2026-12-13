import Link from "next/link";
import type { PublicCategory } from "../../lib/blog/service";
import { AnalyticsPreferencesButton } from "./AnalyticsPreferencesButton";

const COPYRIGHT_YEAR = new Date().getUTCFullYear();

export function BlogFooter({
  categories,
}: {
  categories: PublicCategory[];
}) {
  return (
    <footer className="bg-[#0B0F1A] text-slate-300">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <p className="font-[family-name:var(--font-poppins)] text-base font-bold text-white">
              AI ENGINEERING MASTERCLASS
            </p>
            <p className="text-sm leading-6 text-slate-300">
              Powered by Atrick Tech Academy. Practical training, engineering
              guides, and career roadmaps for builders.
            </p>
          </div>

          <div>
            <h2 className="font-[family-name:var(--font-poppins)] text-sm font-semibold tracking-wider text-white uppercase">
              Quick Links
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <a
                  href="/"
                  className="transition-colors hover:text-[#22C55E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
                >
                  Home
                </a>
              </li>
              <li>
                <a
                  href="/#about"
                  className="transition-colors hover:text-[#22C55E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
                >
                  About Program
                </a>
              </li>
              <li>
                <a
                  href="/#curriculum"
                  className="transition-colors hover:text-[#22C55E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
                >
                  Curriculum
                </a>
              </li>
              <li>
                <a
                  href="/#faq"
                  className="transition-colors hover:text-[#22C55E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
                >
                  FAQ
                </a>
              </li>
              <li>
                <Link
                  href="/blog"
                  className="transition-colors hover:text-[#22C55E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
                >
                  Blog
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="font-[family-name:var(--font-poppins)] text-sm font-semibold tracking-wider text-white uppercase">
              Blog Topics
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  href="/blog"
                  className="transition-colors hover:text-[#22C55E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
                >
                  All Articles
                </Link>
              </li>
              {categories.map((category) => (
                <li key={category.id}>
                  <Link
                    href={`/blog/category/${category.slug}`}
                    className="transition-colors hover:text-[#22C55E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/blog/search"
                  className="transition-colors hover:text-[#22C55E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
                >
                  Search Blog
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="font-[family-name:var(--font-poppins)] text-sm font-semibold tracking-wider text-white uppercase">
              Get In Touch
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <a
                  href="tel:+2349168547739"
                  className="transition-colors hover:text-[#22C55E]"
                >
                  +234 91 6854 7739
                </a>
              </li>
              <li>
                <a
                  href="mailto:praisepatrick112@gmail.com"
                  className="transition-colors hover:text-[#22C55E]"
                >
                  praisepatrick112@gmail.com
                </a>
              </li>
              <li className="text-slate-400">Lagos, Nigeria</li>
              <li className="pt-2">
                <a
                  href="/register/register.html"
                  className="inline-flex items-center rounded-full bg-[#22C55E] px-4 py-2 text-xs font-semibold text-[#0B0F1A] transition-colors hover:bg-[#84CC16]"
                >
                  Enroll in Masterclass
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-8 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>
            © {COPYRIGHT_YEAR} Atrick Tech Academy. All rights
            reserved.
          </p>
          <div className="flex flex-wrap items-center gap-5">
            <AnalyticsPreferencesButton />
            <Link
              href="/privacy"
              className="transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms"
              className="transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
            >
              Terms
            </Link>
            <a
              href="/rss.xml"
              className="transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
            >
              RSS Feed
            </a>
            <Link
              href="/blog"
              className="transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
            >
              Blog Home
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
