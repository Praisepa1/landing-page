"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export function BlogHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const isBlogActive = pathname === "/blog" || pathname.startsWith("/blog/");

  return (
    <header className="sticky top-0 z-40 border-b border-[#E7E8ED] bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <a
          href="/"
          className="group flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A34A]"
        >
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#22C55E] to-[#16A34A] text-base font-extrabold text-white shadow-sm"
          >
            AT
          </span>
          <span className="flex flex-col leading-tight">
            <span className="font-[family-name:var(--font-poppins)] text-sm font-extrabold tracking-tight text-[#12141C] sm:text-base">
              AI ENGINEERING MASTERCLASS
            </span>
            <span className="text-xs font-medium text-[#5B5F6B]">
              <span className="font-[family-name:var(--font-dancing-script)] text-sm text-[#16A34A]">
                Powered by
              </span>{" "}
              Atrick Tech Academy
            </span>
          </span>
        </a>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-6 md:flex"
        >
          <a
            href="/"
            className="text-sm font-medium text-[#12141C] transition-colors hover:text-[#16A34A] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#16A34A]"
          >
            Home
          </a>
          <a
            href="/#curriculum"
            className="text-sm font-medium text-[#12141C] transition-colors hover:text-[#16A34A] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#16A34A]"
          >
            Curriculum
          </a>
          <a
            href="/#faq"
            className="text-sm font-medium text-[#12141C] transition-colors hover:text-[#16A34A] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#16A34A]"
          >
            FAQ
          </a>
          <Link
            href="/blog"
            aria-current={isBlogActive ? "page" : undefined}
            className={`text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#16A34A] ${
              isBlogActive
                ? "text-[#16A34A]"
                : "text-[#12141C] hover:text-[#16A34A]"
            }`}
          >
            Blog
          </Link>
          <a
            href="/register/register.html"
            className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#22C55E] px-5 py-2 text-sm font-semibold text-[#0B0F1A] shadow-sm transition-colors hover:bg-[#16A34A] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A34A]"
          >
            Register Now
          </a>
        </nav>

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-controls="mobile-blog-nav"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#E7E8ED] text-[#12141C] hover:bg-[#F7F8FB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A34A] md:hidden"
        >
          {menuOpen ? (
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" />
            </svg>
          ) : (
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
            </svg>
          )}
        </button>
      </div>

      {menuOpen ? (
        <nav
          id="mobile-blog-nav"
          aria-label="Mobile navigation"
          className="border-t border-[#E7E8ED] bg-white px-4 py-4 md:hidden"
        >
          <ul className="flex flex-col gap-3">
            <li>
              <a
                href="/"
                onClick={() => setMenuOpen(false)}
                className="block rounded-lg px-3 py-2 text-sm font-medium text-[#12141C] hover:bg-[#F7F8FB]"
              >
                Home
              </a>
            </li>
            <li>
              <a
                href="/#curriculum"
                onClick={() => setMenuOpen(false)}
                className="block rounded-lg px-3 py-2 text-sm font-medium text-[#12141C] hover:bg-[#F7F8FB]"
              >
                Curriculum
              </a>
            </li>
            <li>
              <a
                href="/#faq"
                onClick={() => setMenuOpen(false)}
                className="block rounded-lg px-3 py-2 text-sm font-medium text-[#12141C] hover:bg-[#F7F8FB]"
              >
                FAQ
              </a>
            </li>
            <li>
              <Link
                href="/blog"
                onClick={() => setMenuOpen(false)}
                aria-current={isBlogActive ? "page" : undefined}
                className="block rounded-lg bg-[#E9FBEE] px-3 py-2 text-sm font-semibold text-[#16A34A]"
              >
                Blog
              </Link>
            </li>
            <li className="pt-1">
              <a
                href="/register/register.html"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[44px] w-full items-center justify-center rounded-full bg-[#22C55E] px-5 py-2.5 text-sm font-semibold text-[#0B0F1A] hover:bg-[#16A34A] hover:text-white"
              >
                Register Now
              </a>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
