import type { Metadata } from "next";
import { LegalPageShell } from "../../components/blog/LegalPageShell";
import { buildStaticPageMetadata } from "../../lib/blog/metadata";

// Keep `noIndex: true` until this draft placeholder copy is replaced.
// Also remember to flip INCLUDE_PRIVACY_IN_SITEMAP in lib/blog/seo.ts when ready.
export const metadata: Metadata = buildStaticPageMetadata({
  title: "Privacy Policy (Draft)",
  description:
    "Draft privacy policy placeholder for Atrick Tech Academy.",
  path: "/privacy",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  noIndex: true,
});

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell title="Privacy Policy">
      <section aria-labelledby="privacy-overview">
        <h2
          id="privacy-overview"
          className="font-[family-name:var(--font-poppins)] text-xl font-bold text-[#12141C]"
        >
          1. Overview (Placeholder)
        </h2>
        <p className="mt-2">
          [Placeholder: Describe how Atrick Tech Academy handles visitor
          information across the website, blog, and registration flows, along
          with the effective date.]
        </p>
      </section>

      <section aria-labelledby="privacy-data-collected">
        <h2
          id="privacy-data-collected"
          className="font-[family-name:var(--font-poppins)] text-xl font-bold text-[#12141C]"
        >
          2. Information Collected on This Site (Placeholder)
        </h2>
        <ul className="mt-2 list-disc space-y-2 pl-6">
          <li>
            <strong>Newsletter signup:</strong> Email address submitted on the
            blog newsletter form and source route, stored for newsletter
            delivery. [Add retention and unsubscribe instructions here.]
          </li>
          <li>
            <strong>Optional blog analytics:</strong> Google Analytics 4 runs on
            public blog pages only after you explicitly select{" "}
            <em>Accept</em> in the analytics consent prompt. You can decline or
            revoke your choice at any time using{" "}
            <em>Analytics preferences</em> in the footer below.
          </li>
          <li>
            <strong>Course registration:</strong> [Document personal details
            collected on the registration form and third-party payment/form
            processors here.]
          </li>
        </ul>
      </section>

      <section aria-labelledby="privacy-use">
        <h2
          id="privacy-use"
          className="font-[family-name:var(--font-poppins)] text-xl font-bold text-[#12141C]"
        >
          3. How Information Is Used &amp; Retained (Placeholder)
        </h2>
        <p className="mt-2">
          [Placeholder: Specify permitted purposes, retention periods, third-party
          processors, and user rights.]
        </p>
      </section>

      <section aria-labelledby="privacy-contact">
        <h2
          id="privacy-contact"
          className="font-[family-name:var(--font-poppins)] text-xl font-bold text-[#12141C]"
        >
          4. Contact (Placeholder)
        </h2>
        <p className="mt-2">
          [Placeholder: Add the official privacy inquiry contact address before
          publishing.]
        </p>
      </section>
    </LegalPageShell>
  );
}
