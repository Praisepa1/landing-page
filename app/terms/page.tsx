import type { Metadata } from "next";
import { LegalPageShell } from "../../components/blog/LegalPageShell";
import { buildStaticPageMetadata } from "../../lib/blog/metadata";

// Keep `noIndex: true` until this draft placeholder copy is replaced.
export const metadata: Metadata = buildStaticPageMetadata({
  title: "Terms of Use (Draft)",
  description:
    "Draft terms of use placeholder for Atrick Tech Academy.",
  path: "/terms",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  noIndex: true,
});

export default function TermsPage() {
  return (
    <LegalPageShell title="Terms of Use">
      <section aria-labelledby="terms-acceptance">
        <h2
          id="terms-acceptance"
          className="font-[family-name:var(--font-poppins)] text-xl font-bold text-[#12141C]"
        >
          1. Acceptance of Terms (Placeholder)
        </h2>
        <p className="mt-2">
          [Placeholder: Define the terms governing use of Atrick Tech Academy
          public pages, blog articles, and training resources, along with the
          effective date.]
        </p>
      </section>

      <section aria-labelledby="terms-ip">
        <h2
          id="terms-ip"
          className="font-[family-name:var(--font-poppins)] text-xl font-bold text-[#12141C]"
        >
          2. Content &amp; Intellectual Property (Placeholder)
        </h2>
        <p className="mt-2">
          [Placeholder: Specify ownership and permitted personal/educational use
          of published articles, code snippets, and training materials.]
        </p>
      </section>

      <section aria-labelledby="terms-conduct">
        <h2
          id="terms-conduct"
          className="font-[family-name:var(--font-poppins)] text-xl font-bold text-[#12141C]"
        >
          3. Acceptable Use &amp; External Links (Placeholder)
        </h2>
        <p className="mt-2">
          [Placeholder: Outline acceptable use expectations and disclaimers for
          third-party websites or embedded videos linked from articles.]
        </p>
      </section>

      <section aria-labelledby="terms-contact">
        <h2
          id="terms-contact"
          className="font-[family-name:var(--font-poppins)] text-xl font-bold text-[#12141C]"
        >
          4. Changes &amp; Contact (Placeholder)
        </h2>
        <p className="mt-2">
          [Placeholder: Specify governing terms, update process, and official
          contact channel before publishing.]
        </p>
      </section>
    </LegalPageShell>
  );
}
