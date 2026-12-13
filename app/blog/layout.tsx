import type { Metadata } from "next";
import { Dancing_Script, Inter, Poppins } from "next/font/google";
import type { ReactNode } from "react";
import { AnalyticsConsent } from "../../components/blog/AnalyticsConsent";
import { BlogFooter } from "../../components/blog/BlogFooter";
import { BlogHeader } from "../../components/blog/BlogHeader";
import { getCachedPublicCategories } from "../../lib/blog/cached";

export const metadata: Metadata = {
  alternates: {
    types: {
      "application/rss+xml": [
        { url: "/rss.xml", title: "Atrick Tech Academy Blog RSS" },
      ],
    },
  },
};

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

export default async function BlogLayout({
  children,
}: {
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

      <main id="main-content" className="flex-1">
        {children}
      </main>

      <BlogFooter categories={categories} />
      <AnalyticsConsent
        measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID}
        enableTracking
      />
    </div>
  );
}
