import { safeJsonLdSerialize } from "../../lib/blog/jsonld";

export function JsonLdScript({ data }: { data: unknown }) {
  if (!data) return null;

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJsonLdSerialize(data) }}
    />
  );
}
