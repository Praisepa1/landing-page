import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildArticleMetadata,
  buildBlogIndexMetadata,
  DEFAULT_OG_IMAGE_PATH,
} from "../lib/blog/metadata.ts";
import {
  estimateReadingTimeMinutes,
  getPublishedArticleBySlug,
  isPageOutOfRange,
  isPubliclyVisibleArticle,
  mergeRelatedArticles,
  parsePublicPageParam,
  sanitizeSearchQuery,
  searchPublishedArticles,
  type PublicArticleSummary,
} from "../lib/blog/service.ts";
import { createRateLimiter } from "../lib/media/rate-limit.ts";
import { handleNewsletterSubscribe } from "../lib/newsletter/service.ts";
import {
  parseArticleInput,
  RESERVED_ARTICLE_SLUGS,
} from "../lib/validations/article.ts";

const SUPABASE_URL = "https://example-proj.supabase.co";
const CATEGORY_ID = "11111111-1111-4111-8111-111111111111";

function streamFromChunks(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
      }
      controller.close();
    },
  });
}

describe("M4 reserved article slugs", () => {
  it("rejects all reserved slugs and normalized variants", () => {
    for (const reserved of RESERVED_ARTICLE_SLUGS) {
      const parsed = parseArticleInput(
        {
          title: "Test Title",
          slug: reserved,
          category_id: CATEGORY_ID,
          content_json: { type: "doc", content: [] },
        },
        { supabaseUrl: SUPABASE_URL },
      );
      assert.equal(parsed.success, false, `Expected '${reserved}' to fail`);
      if (!parsed.success) {
        assert.ok(parsed.fieldErrors?.slug);
      }
    }

    const normalizedReserved = parseArticleInput(
      {
        title: "Test Title",
        slug: "  Search  ",
        category_id: CATEGORY_ID,
        content_json: { type: "doc", content: [] },
      },
      { supabaseUrl: SUPABASE_URL },
    );
    assert.equal(normalizedReserved.success, false);
  });

  it("accepts non-reserved article slugs", () => {
    const parsed = parseArticleInput(
      {
        title: "Building AI Agents",
        slug: "building-ai-agents",
        category_id: CATEGORY_ID,
        content_json: { type: "doc", content: [] },
      },
      { supabaseUrl: SUPABASE_URL },
    );
    assert.equal(parsed.success, true);
  });
});

describe("M4 public visibility, pagination, metadata, related & search", () => {
  it("blocks draft and scheduled future-dated articles from public visibility", async () => {
    const now = new Date("2026-12-12T12:00:00Z");

    assert.equal(
      isPubliclyVisibleArticle(
        { status: "draft", published_at: "2026-12-10T00:00:00Z" },
        now,
      ),
      false,
    );
    assert.equal(
      isPubliclyVisibleArticle(
        { status: "published", published_at: null },
        now,
      ),
      false,
    );
    assert.equal(
      isPubliclyVisibleArticle(
        { status: "published", published_at: "2026-12-12T12:05:00Z" },
        now,
      ),
      false,
    );
    assert.equal(
      isPubliclyVisibleArticle(
        { status: "published", published_at: "2026-12-12T12:00:00Z" },
        now,
      ),
      true,
    );

    const mockSupabaseWithFutureRow = {
      from() {
        const chain = {
          select() {
            return chain;
          },
          eq() {
            return chain;
          },
          not() {
            return chain;
          },
          lte() {
            return chain;
          },
          async maybeSingle() {
            return {
              data: {
                id: "art-1",
                category_id: CATEGORY_ID,
                title: "Future Post",
                slug: "future-post",
                excerpt: null,
                content_json: { type: "doc", content: [] },
                cover_image_url: null,
                cover_image_alt: null,
                featured: false,
                status: "published",
                published_at: "2026-12-13T00:00:00Z",
                updated_at: "2026-12-12T00:00:00Z",
                category: null,
              },
              error: null,
            };
          },
        };
        return chain;
      },
    };

    const resolved = await getPublishedArticleBySlug(
      mockSupabaseWithFutureRow as never,
      "future-post",
      now,
      SUPABASE_URL,
    );
    assert.equal(resolved, null);
  });

  it("validates page params and flags out-of-range pages for notFound()", () => {
    assert.equal(parsePublicPageParam(undefined), 1);
    assert.equal(parsePublicPageParam(""), 1);
    assert.equal(parsePublicPageParam("2"), 2);
    assert.equal(parsePublicPageParam("0"), null);
    assert.equal(parsePublicPageParam("-3"), null);
    assert.equal(parsePublicPageParam("1.5"), null);
    assert.equal(parsePublicPageParam("abc"), null);

    assert.equal(isPageOutOfRange(1, 1), false);
    assert.equal(isPageOutOfRange(1, 0), false);
    assert.equal(isPageOutOfRange(2, 1), true);
    assert.equal(isPageOutOfRange(4, 3), true);
  });

  it("builds canonical/OG URLs from NEXT_PUBLIC_SITE_URL with default Flyer1 OG image", () => {
    const siteUrl = "https://blog-preview.atrick-tech-academy.com/";
    const indexMeta = buildBlogIndexMetadata({ page: 1, siteUrl });
    assert.equal(
      indexMeta.alternates.canonical,
      "https://blog-preview.atrick-tech-academy.com/blog",
    );
    assert.equal(
      indexMeta.openGraph.images[0]?.url,
      `https://blog-preview.atrick-tech-academy.com${DEFAULT_OG_IMAGE_PATH}`,
    );

    const articleMeta = buildArticleMetadata({
      article: {
        title: "RAG Evaluation Basics",
        slug: "rag-evaluation-basics",
        excerpt: "How to evaluate RAG pipelines.",
        seo_title: "Custom SEO Title",
        seo_description: null,
        canonical_url: null,
        cover_image_url: null,
        cover_image_alt: null,
        published_at: "2026-12-10T10:00:00Z",
        updated_at: "2026-12-10T10:00:00Z",
      },
      categoryName: "AI and Technology",
      tagNames: ["RAG", "LLMs"],
      siteUrl,
    });
    assert.equal(articleMeta.title, "Custom SEO Title | Atrick Tech Academy");
    assert.equal(articleMeta.description, "How to evaluate RAG pipelines.");
    assert.equal(
      articleMeta.alternates.canonical,
      "https://blog-preview.atrick-tech-academy.com/blog/rag-evaluation-basics",
    );
    assert.equal(
      articleMeta.openGraph.images[0]?.url,
      `https://blog-preview.atrick-tech-academy.com${DEFAULT_OG_IMAGE_PATH}`,
    );
  });

  it("computes reading time and merges related articles by category then shared tags", () => {
    const words250 = Array.from({ length: 250 }, () => "word").join(" ");
    const mins = estimateReadingTimeMinutes({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: words250 }] }],
    });
    assert.equal(mins, 2);

    const mkArticle = (id: string, publishedAt: string): PublicArticleSummary => ({
      id,
      category_id: CATEGORY_ID,
      title: id,
      slug: id,
      excerpt: null,
      cover_image_url: null,
      cover_image_alt: null,
      featured: false,
      published_at: publishedAt,
      updated_at: publishedAt,
      category: {
        id: CATEGORY_ID,
        name: "AI and Technology",
        slug: "ai-and-technology",
        description: null,
      },
      readingTimeMinutes: 3,
    });

    const a1 = mkArticle("same-cat-1", "2026-12-01T00:00:00Z");
    const a2 = mkArticle("tag-low", "2026-12-05T00:00:00Z");
    const a3 = mkArticle("tag-high", "2026-12-02T00:00:00Z");
    const related = mergeRelatedArticles(
      [a1],
      [
        { article: a2, sharedTagCount: 1 },
        { article: a1, sharedTagCount: 5 },
        { article: a3, sharedTagCount: 3 },
      ],
      3,
    );
    assert.deepEqual(
      related.map((r) => r.id),
      ["same-cat-1", "tag-high", "tag-low"],
    );
  });

  it("handles empty, stop-word-only, and special-character search queries safely", async () => {
    let rpcCalls = 0;
    const rpcArgs: Array<{ query_text: string }> = [];

    const mockSupabase = {
      async rpc(_fn: string, params: { query_text: string }) {
        rpcCalls += 1;
        rpcArgs.push(params);
        return { data: [], error: null };
      },
    };

    const emptyRes = await searchPublishedArticles(mockSupabase as never, {
      query: "   ",
    });
    assert.equal(emptyRes.query, "");
    assert.equal(emptyRes.items.length, 0);
    assert.equal(rpcCalls, 0);

    const stopWords = await searchPublishedArticles(mockSupabase as never, {
      query: "the and or of in",
    });
    assert.equal(stopWords.items.length, 0);
    assert.equal(rpcCalls, 1);
    assert.equal(rpcArgs[0]?.query_text, "the and or of in");

    const specialChars = await searchPublishedArticles(mockSupabase as never, {
      query: '  C++ "AI" (foo:bar) -exclude !@# $%^&*;  ',
    });
    assert.equal(specialChars.items.length, 0);
    assert.equal(rpcCalls, 2);
    assert.equal(sanitizeSearchQuery("x".repeat(250)).length, 200);
  });
});

describe("M4 newsletter subscription handler", () => {
  it("normalizes email, rejects oversized/invalid payloads, ignores honeypot, and returns identical response for new and duplicate addresses", async () => {
    const inserted: Array<{ email: string; source: string }> = [];
    const limiter = createRateLimiter({ maxRequests: 20, windowMs: 60_000 });

    const makeStore = (duplicateEmails: Set<string>) => ({
      async insertSubscriber(input: { email: string; source: "blog" | "article" }) {
        if (duplicateEmails.has(input.email)) {
          return { error: { code: "23505", message: "duplicate key value" } };
        }
        duplicateEmails.add(input.email);
        inserted.push(input);
        return { error: null };
      },
    });

    const known = new Set<string>();
    const store = makeStore(known);
    const enc = new TextEncoder();

    // 1. Brand new signup (mixed case + whitespace)
    const first = await handleNewsletterSubscribe(
      { store, ipRateLimiter: limiter },
      {
        headers: new Headers({
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.10",
        }),
        body: streamFromChunks([
          enc.encode(
            JSON.stringify({
              email: "  Learner.One@Example.COM ",
              website: "",
              source: "blog",
            }),
          ),
        ]),
      },
    );
    assert.equal(first.status, 200);
    assert.equal(first.body.ok, true);
    assert.deepEqual(inserted, [
      { email: "learner.one@example.com", source: "blog" },
    ]);

    // 2. Duplicate signup -> strictly identical HTTP status and body
    const duplicate = await handleNewsletterSubscribe(
      { store, ipRateLimiter: limiter },
      {
        headers: new Headers({
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.10",
        }),
        body: streamFromChunks([
          enc.encode(
            JSON.stringify({
              email: "learner.one@example.com",
              website: "",
              source: "article",
            }),
          ),
        ]),
      },
    );
    assert.equal(duplicate.status, first.status);
    assert.deepStrictEqual(duplicate.body, first.body);
    assert.equal(inserted.length, 1);

    // 3. Honeypot filled -> silent identical 200 without hitting DB
    const honeypot = await handleNewsletterSubscribe(
      { store, ipRateLimiter: limiter },
      {
        headers: new Headers({
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.10",
        }),
        body: streamFromChunks([
          enc.encode(
            JSON.stringify({
              email: "bot@example.com",
              website: "https://spam.example",
              source: "blog",
            }),
          ),
        ]),
      },
    );
    assert.equal(honeypot.status, 200);
    assert.deepStrictEqual(honeypot.body, first.body);
    assert.equal(known.has("bot@example.com"), false);

    // 4. Invalid email -> 400
    const invalidEmail = await handleNewsletterSubscribe(
      { store, ipRateLimiter: limiter },
      {
        headers: new Headers({
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.11",
        }),
        body: streamFromChunks([
          enc.encode(JSON.stringify({ email: "not-an-email" })),
        ]),
      },
    );
    assert.equal(invalidEmail.status, 400);
    assert.equal(invalidEmail.body.ok, false);

    // 5. Spoofed Content-Length with > 4 KB stream -> 413
    const oversized = await handleNewsletterSubscribe(
      { store, ipRateLimiter: limiter },
      {
        headers: new Headers({
          "content-type": "application/json",
          "content-length": "100",
          "x-forwarded-for": "203.0.113.12",
        }),
        body: streamFromChunks([new Uint8Array(5000).fill(65)]),
      },
    );
    assert.equal(oversized.status, 413);
    assert.equal(oversized.body.ok, false);

    // 6. Rate limiter exhausted -> 429 with Retry-After
    const tightLimiter = createRateLimiter({ maxRequests: 1, windowMs: 60_000 });
    await handleNewsletterSubscribe(
      { store, ipRateLimiter: tightLimiter },
      {
        headers: new Headers({
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.99",
        }),
        body: streamFromChunks([
          enc.encode(JSON.stringify({ email: "valid@example.com" })),
        ]),
      },
    );
    const throttled = await handleNewsletterSubscribe(
      { store, ipRateLimiter: tightLimiter },
      {
        headers: new Headers({
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.99",
        }),
        body: streamFromChunks([
          enc.encode(JSON.stringify({ email: "valid2@example.com" })),
        ]),
      },
    );
    assert.equal(throttled.status, 429);
    assert.ok(throttled.headers?.["Retry-After"]);
  });
});
