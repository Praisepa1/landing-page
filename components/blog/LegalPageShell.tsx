import { Dancing_Script, Inter, Poppins } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { getCachedPublicCategories } from "../../lib/blog/cached";
import { AnalyticsConsent } from "./AnalyticsConsent";
import { BlogFooter } from "./BlogFooter";
import { BlogHeader } from "./BlogHeader";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-poppins",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

const dancingScript = Dancing_Script({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-dancing-script",
  display: "swap",
});

export async function LegalPageShell({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const categories = await getCachedPublicCategories();

  return (
    <div
      className={`${poppins.variable} ${inter.variable} ${dancingScript.variable} flex min-h-screen flex-col bg-[#F7F8FB] font-[family-name:var(--font-inter)] text-[#12141C]`}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-[#0B0F1A] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:outline-2 focus:outline-offset-2 focus:outline-[#22C55E]"
      >
        Skip to main content
      </a>

      <BlogHeader />

      <main id="main-content" className="flex-1 bg-white py-12">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div
            role="note"
            className="mb-8 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
          >
            <p className="font-semibold">Draft Placeholder Notice</p>
            <p className="mt-1 leading-6">
              This page is a temporary draft placeholder marked{" "}
              <code>noindex</code>. Replace these sections with reviewed legal
              text before enabling search indexing or launching publicly.
            </p>
          </div>

          <nav
            aria-label="Breadcrumb"
            className="mb-4 text-xs font-medium text-[#5B5F6B]"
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
                {title}
              </li>
            </ol>
          </nav>

          <h1 className="font-[family-name:var(--font-poppins)] text-3xl font-extrabold tracking-tight text-[#12141C] sm:text-4xl">
            {title}
          </h1>

          <div className="mt-8 space-y-8 text-base leading-7 text-[#5B5F6B]">
            {children}
          </div>
        </div>
      </main>

      <BlogFooter categories={categories} />
      <AnalyticsConsent
        measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID}
        enableTracking={false}
      />
    </div>
  );
}
