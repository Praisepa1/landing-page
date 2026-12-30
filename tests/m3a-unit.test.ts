import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createArticleCore,
  deleteArticleCore,
  publishArticleCore,
  unpublishArticleCore,
  updateArticleCore,
  type ArticleRecord,
  type ArticleServiceDeps,
  type ArticleStore,
} from "../lib/articles/service.ts";
import {
  getArticleVisibilityState,
  parseAdminArticlesQuery,
  parseArticleInput,
  slugify,
} from "../lib/validations/article.ts";
import {
  hasPublishableContent,
  validateTipTapContent,
} from "../lib/validations/tiptap.ts";
import {
  isAllowedBlogMediaUrl,
  isAllowedLinkUrl,
  isInternalLink,
} from "../lib/validations/urls.ts";
import {
  getVideoEmbedIframeSrc,
  parseVideoUrl,
} from "../lib/validations/video.ts";

const TEST_SUPABASE_URL = "https://devprojref.supabase.co";
const TEST_SITE_URL = "https://www.atrick-tech-academy.com";
const TEST_MEDIA_URL = `${TEST_SUPABASE_URL}/storage/v1/object/public/blog-media/2026/cover.webp`;
const TEST_CATEGORY_ID = "11111111-1111-4111-8111-111111111111";
const TEST_ARTICLE_ID = "22222222-2222-4222-8222-222222222222";
const TEST_ADMIN_ID = "33333333-3333-4333-8333-333333333333";

function createMockStore(initial?: Partial<ArticleRecord>): {
  store: ArticleStore;
  calls: string[];
} {
  const calls: string[] = [];
  const baseRecord: ArticleRecord = {
    id: TEST_ARTICLE_ID,
    author_id: TEST_ADMIN_ID,
    category_id: TEST_CATEGORY_ID,
    title: "Existing Article",
    slug: "existing-article",
    excerpt: "Short summary",
    content_json: {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Hello world" }] },
      ],
    },
    cover_image_url: null,
    cover_image_alt: null,
    featured: false,
    status: "draft",
    seo_title: null,
    seo_description: null,
    canonical_url: null,
    published_at: null,
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    ...initial,
  };

  const store: ArticleStore = {
    async getById(id) {
      calls.push(`getById:${id}`);
      if (id !== baseRecord.id) return { data: null, error: null };
      return { data: { ...baseRecord }, error: null };
    },
    async create(row) {
      calls.push(`create:${row.slug}`);
      return { data: { id: TEST_ARTICLE_ID }, error: null };
    },
    async update(id, row) {
      calls.push(`update:${id}:${row.slug}`);
      return { data: { id }, error: null };
    },
    async updateStatus(id, patch) {
      calls.push(`updateStatus:${id}:${patch.status}`);
      return { data: { id }, error: null };
    },
    async deleteById(id) {
      calls.push(`deleteById:${id}`);
      return { data: { id }, error: null };
    },
  };

  return { store, calls };
}

describe("M3a URL & Link Validation", () => {
  it("accepts http, https, mailto, and safe internal / paths", () => {
    assert.equal(isAllowedLinkUrl("https://example.com/guide"), true);
    assert.equal(isAllowedLinkUrl("http://example.com"), true);
    assert.equal(isAllowedLinkUrl("mailto:hello@atrick-tech-academy.com"), true);
    assert.equal(isAllowedLinkUrl("/blog/ai-engineering"), true);
  });

  it("rejects obfuscated javascript:, data:, vbscript:, file:, and protocol-relative URLs", () => {
    const malicious = [
      "javascript:alert(1)",
      "  javascript:alert(1) ",
      "JaVaScRiPt:alert(1)",
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
      "java\rscript:alert(1)",
      "\u0000javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "data:image/svg+xml;base64,PHN2Zz4=",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "//evil.com/phish",
      "///evil.com",
      "/\\evil.com",
      "\\evil.com",
    ];
    for (const url of malicious) {
      assert.equal(isAllowedLinkUrl(url), false, `Expected reject: ${url}`);
    }
  });

  it("classifies internal vs external links accurately", () => {
    assert.equal(isInternalLink("/blog/post-1", TEST_SITE_URL), true);
    assert.equal(
      isInternalLink(`${TEST_SITE_URL}/blog/post-1`, TEST_SITE_URL),
      true,
    );
    assert.equal(isInternalLink("https://external.example.com", TEST_SITE_URL), false);
    assert.equal(isInternalLink("mailto:test@example.com", TEST_SITE_URL), false);
  });

  it("enforces project blog-media prefix strictly for images", () => {
    assert.equal(isAllowedBlogMediaUrl(TEST_MEDIA_URL, TEST_SUPABASE_URL), true);

    const rejectedImages = [
      "https://images.unsplash.com/photo-12345",
      "https://otherproj.supabase.co/storage/v1/object/public/blog-media/cover.webp",
      `${TEST_SUPABASE_URL}/storage/v1/object/public/other-bucket/cover.webp`,
      `${TEST_SUPABASE_URL}/storage/v1/object/public/blog-media/`,
      `${TEST_SUPABASE_URL}/storage/v1/object/public/blog-media/../private/secret.png`,
      `${TEST_SUPABASE_URL}/storage/v1/object/public/blog-media/%2e%2e/secret.png`,
      "http://devprojref.supabase.co/storage/v1/object/public/blog-media/cover.webp",
      "data:image/png;base64,iVBORw0KGgo=",
    ];
    for (const src of rejectedImages) {
      assert.equal(
        isAllowedBlogMediaUrl(src, TEST_SUPABASE_URL),
        false,
        `Expected reject: ${src}`,
      );
    }
  });
});

describe("M3a Video Embed URL Parser", () => {
  it("accepts valid YouTube and Vimeo URL forms", () => {
    assert.deepEqual(
      parseVideoUrl("https://youtube.com/watch?v=dQw4w9WgXcQ"),
      { provider: "youtube", id: "dQw4w9WgXcQ" },
    );
    assert.deepEqual(
      parseVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30"),
      { provider: "youtube", id: "dQw4w9WgXcQ" },
    );
    assert.deepEqual(
      parseVideoUrl("https://m.youtube.com/watch?v=dQw4w9WgXcQ"),
      { provider: "youtube", id: "dQw4w9WgXcQ" },
    );
    assert.deepEqual(parseVideoUrl("https://youtu.be/dQw4w9WgXcQ"), {
      provider: "youtube",
      id: "dQw4w9WgXcQ",
    });
    assert.deepEqual(
      parseVideoUrl("https://www.youtube.com/embed/dQw4w9WgXcQ"),
      { provider: "youtube", id: "dQw4w9WgXcQ" },
    );
    assert.deepEqual(
      parseVideoUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ"),
      { provider: "youtube", id: "dQw4w9WgXcQ" },
    );
    assert.deepEqual(parseVideoUrl("https://vimeo.com/123456789"), {
      provider: "vimeo",
      id: "123456789",
    });
    assert.deepEqual(parseVideoUrl("https://vimeo.com/video/123456789"), {
      provider: "vimeo",
      id: "123456789",
    });
    assert.deepEqual(
      parseVideoUrl("https://player.vimeo.com/video/123456789"),
      { provider: "vimeo", id: "123456789" },
    );

    assert.equal(
      getVideoEmbedIframeSrc({ provider: "youtube", id: "dQw4w9WgXcQ" }),
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
    assert.equal(
      getVideoEmbedIframeSrc({ provider: "vimeo", id: "123456789" }),
      "https://player.vimeo.com/video/123456789",
    );
  });

  it("rejects lookalike hosts, non-https URLs, invalid IDs, and non-video paths", () => {
    const rejected = [
      "https://notyoutube.com/watch?v=dQw4w9WgXcQ",
      "https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ",
      "https://sub.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://evil-youtu.be/dQw4w9WgXcQ",
      "https://fakevimeo.com/123456789",
      "https://vimeo.com.attacker.tld/123456789",
      "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "javascript:alert(1)",
      "//www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://www.youtube.com/watch?v=short",
      "https://www.youtube.com/watch?v=bad!char1234",
      "https://www.youtube.com/@handle",
      "https://vimeo.com/channels/staffpicks",
      "https://vimeo.com/12",
      "https://player.vimeo.com/123456789",
      "<iframe src='https://www.youtube.com/embed/dQw4w9WgXcQ'></iframe>",
    ];
    for (const url of rejected) {
      assert.equal(parseVideoUrl(url), null, `Expected null: ${url}`);
    }
  });
});

describe("M3a TipTap Content Validation & Stripping", () => {
  it("accepts allowed nodes/marks and strips unknown attributes/keys (including client rel/target)", () => {
    const input = {
      type: "doc",
      unknownRootProp: "strip-me",
      content: [
        {
          type: "heading",
          attrs: { level: 2, onclick: "alert(1)" },
          extraField: true,
          content: [{ type: "text", text: "Section Title" }],
        },
        {
          type: "paragraph",
          attrs: { style: "color:red" },
          content: [
            {
              type: "text",
              text: "Visit ",
              marks: [{ type: "bold", extraMarkProp: 123 }],
            },
            {
              type: "text",
              text: "Docs",
              marks: [
                {
                  type: "link",
                  attrs: {
                    href: "https://example.com",
                    rel: "opener",
                    target: "_top",
                    onclick: "evil()",
                  },
                },
              ],
            },
          ],
        },
        {
          type: "image",
          attrs: {
            src: TEST_MEDIA_URL,
            alt: "Diagram",
            onerror: "alert(1)",
          },
        },
        {
          type: "videoEmbed",
          attrs: {
            provider: "youtube",
            id: "dQw4w9WgXcQ",
            html: "<script>alert(1)</script>",
            src: "https://evil.com",
          },
        },
      ],
    };

    const res = validateTipTapContent(input, { supabaseUrl: TEST_SUPABASE_URL });
    assert.equal(res.success, true);
    if (res.success) {
      assert.equal("unknownRootProp" in res.data, false);
      const heading = res.data.content[0];
      assert.equal("extraField" in heading, false);
      if (heading.type === "heading") {
        assert.deepEqual(heading.attrs, { level: 2 });
      }
      const para = res.data.content[1];
      if (para.type === "paragraph" && para.content?.[1]?.type === "text") {
        const linkMark = para.content[1].marks?.[0];
        assert.deepEqual(linkMark, {
          type: "link",
          attrs: { href: "https://example.com" },
        });
      }
      const img = res.data.content[2];
      if (img.type === "image") {
        assert.equal("onerror" in img.attrs, false);
      }
      const video = res.data.content[3];
      if (video.type === "videoEmbed") {
        assert.deepEqual(video.attrs, {
          provider: "youtube",
          id: "dQw4w9WgXcQ",
        });
      }
    }
  });

  it("rejects disallowed node types, heading levels, marks, and >500 KB documents", () => {
    const disallowedCases = [
      {
        type: "doc",
        content: [{ type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "H1" }] }],
      },
      {
        type: "doc",
        content: [{ type: "script", content: [{ type: "text", text: "alert(1)" }] }],
      },
      {
        type: "doc",
        content: [{ type: "table", content: [] }],
      },
      {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Strike", marks: [{ type: "strike" }] }],
          },
        ],
      },
      {
        type: "doc",
        content: [
          {
            type: "videoEmbed",
            attrs: { provider: "youtube", id: "invalid-id" },
          },
        ],
      },
    ];

    for (const badDoc of disallowedCases) {
      const res = validateTipTapContent(badDoc, {
        supabaseUrl: TEST_SUPABASE_URL,
      });
      assert.equal(res.success, false);
      if (!res.success) {
        assert.notEqual(res.error, "Invalid input");
      }
    }

    const hugeText = "a".repeat(520 * 1024);
    const hugeRes = validateTipTapContent(
      {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: hugeText }] }],
      },
      { supabaseUrl: TEST_SUPABASE_URL },
    );
    assert.equal(hugeRes.success, false);
  });

  it("accepts valid nested TipTap structures (blocks inside listItem/blockquote, nullable orderedList start)", () => {
    const nestedDoc = {
      type: "doc",
      content: [
        {
          type: "orderedList",
          attrs: { start: null, type: null },
          content: [
            {
              type: "listItem",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "Step 1" }] },
                {
                  type: "codeBlock",
                  attrs: { language: "ts" },
                  content: [{ type: "text", text: "const ok = true;" }],
                },
              ],
            },
          ],
        },
        {
          type: "blockquote",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Quoted" }] },
            {
              type: "image",
              attrs: { src: TEST_MEDIA_URL, alt: "Quoted image" },
            },
          ],
        },
      ],
    };

    const res = validateTipTapContent(nestedDoc, {
      supabaseUrl: TEST_SUPABASE_URL,
    });
    assert.equal(res.success, true);

    const badHeadingRes = validateTipTapContent(
      {
        type: "doc",
        content: [
          {
            type: "heading",
            attrs: { level: 1 },
            content: [{ type: "text", text: "H1" }],
          },
        ],
      },
      { supabaseUrl: TEST_SUPABASE_URL },
    );
    assert.equal(badHeadingRes.success, false);
    if (!badHeadingRes.success) {
      assert.equal(
        badHeadingRes.error,
        "Headings must use level H2, H3, or H4.",
      );
    }
  });

  it("checks publishable content requires at least one non-whitespace text node or image", () => {
    assert.equal(
      hasPublishableContent({ type: "doc", content: [{ type: "paragraph" }] }),
      false,
    );
    assert.equal(
      hasPublishableContent({
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "   " }] }],
      }),
      false,
    );
    assert.equal(
      hasPublishableContent({
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }],
      }),
      true,
    );
    assert.equal(
      hasPublishableContent({
        type: "doc",
        content: [{ type: "image", attrs: { src: TEST_MEDIA_URL } }],
      }),
      true,
    );
  });
});

describe("M3a Article Input Caps, Query Params, Visibility & Action Auth", () => {
  it("enforces caps for excerpt (300), seo_title (70), seo_description (160), and cover_image_url", () => {
    assert.equal(slugify("AI Engineering — Build Anything!"), "ai-engineering-build-anything");

    const base = {
      title: "Valid Title",
      slug: "valid-title",
      category_id: TEST_CATEGORY_ID,
      excerpt: "Valid excerpt",
      content_json: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "Body" }] }],
      },
      cover_image_url: TEST_MEDIA_URL,
      cover_image_alt: "Cover alt",
      featured: false,
      status: "draft",
      seo_title: "Valid SEO Title",
      seo_description: "Valid SEO Description",
      canonical_url: "https://www.atrick-tech-academy.com/blog/valid-title",
      published_at: "",
    };

    assert.equal(
      parseArticleInput(base, { supabaseUrl: TEST_SUPABASE_URL }).success,
      true,
    );
    assert.equal(
      parseArticleInput(
        { ...base, excerpt: "x".repeat(301) },
        { supabaseUrl: TEST_SUPABASE_URL },
      ).success,
      false,
    );
    assert.equal(
      parseArticleInput(
        { ...base, seo_title: "x".repeat(71) },
        { supabaseUrl: TEST_SUPABASE_URL },
      ).success,
      false,
    );
    assert.equal(
      parseArticleInput(
        { ...base, seo_description: "x".repeat(161) },
        { supabaseUrl: TEST_SUPABASE_URL },
      ).success,
      false,
    );
    assert.equal(
      parseArticleInput(
        { ...base, cover_image_url: "https://other.example.com/img.png" },
        { supabaseUrl: TEST_SUPABASE_URL },
      ).success,
      false,
    );
  });

  it("validates dashboard query params and visibility states", () => {
    assert.deepEqual(
      parseAdminArticlesQuery({ status: "scheduled", page: "3" }),
      { status: "scheduled", page: 3 },
    );
    assert.deepEqual(
      parseAdminArticlesQuery({ status: "invalid", page: "-5" }),
      { status: "all", page: 1 },
    );

    const now = new Date("2026-12-12T12:00:00.000Z");
    assert.equal(getArticleVisibilityState("draft", null, now), "draft");
    assert.equal(
      getArticleVisibilityState("published", "2026-12-13T12:00:00.000Z", now),
      "scheduled",
    );
    assert.equal(
      getArticleVisibilityState("published", "2026-12-11T12:00:00.000Z", now),
      "published",
    );
  });

  it("blocks all CRUD actions when unauthenticated (401) or non-admin (403) with zero DB writes", async () => {
    for (const status of [401, 403] as const) {
      const { store, calls } = createMockStore();
      const deps: ArticleServiceDeps = {
        requireAdmin: async () => ({
          ok: false,
          status,
          error: status === 401 ? "Auth required" : "Forbidden",
        }),
        store,
        supabaseUrl: TEST_SUPABASE_URL,
      };

      const createRes = await createArticleCore(deps, {});
      const updateRes = await updateArticleCore(deps, TEST_ARTICLE_ID, {});
      const pubRes = await publishArticleCore(deps, TEST_ARTICLE_ID);
      const unpubRes = await unpublishArticleCore(deps, TEST_ARTICLE_ID);
      const delRes = await deleteArticleCore(deps, TEST_ARTICLE_ID);

      assert.equal(createRes.status, status);
      assert.equal(updateRes.status, status);
      assert.equal(pubRes.status, status);
      assert.equal(unpubRes.status, status);
      assert.equal(delRes.status, status);
      assert.deepEqual(calls, []);
    }
  });

  it("handles create, slug conflict (23505), locked slug while published, publish/unpublish, and delete", async () => {
    const { store, calls } = createMockStore({ status: "published" });
    const deps: ArticleServiceDeps = {
      requireAdmin: async () => ({ ok: true, userId: TEST_ADMIN_ID }),
      store,
      supabaseUrl: TEST_SUPABASE_URL,
      now: () => new Date("2026-12-12T12:00:00.000Z"),
    };

    const emptyPublish = await createArticleCore(deps, {
      title: "Empty",
      slug: "empty",
      category_id: TEST_CATEGORY_ID,
      content_json: { type: "doc", content: [{ type: "paragraph" }] },
      status: "published",
    });
    assert.equal(emptyPublish.ok, false);
    assert.equal(emptyPublish.status, 400);

    const slugChangeWhilePublished = await updateArticleCore(
      deps,
      TEST_ARTICLE_ID,
      {
        title: "Existing Article",
        slug: "changed-slug",
        category_id: TEST_CATEGORY_ID,
        content_json: {
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Hello" }] },
          ],
        },
        status: "published",
      },
    );
    assert.equal(slugChangeWhilePublished.ok, false);
    assert.equal(slugChangeWhilePublished.status, 400);

    const dupStore: ArticleStore = {
      ...store,
      async create() {
        return {
          data: null,
          error: { code: "23505", message: "duplicate key" },
        };
      },
    };
    const dupRes = await createArticleCore(
      { ...deps, store: dupStore },
      {
        title: "Dup",
        slug: "existing-article",
        category_id: TEST_CATEGORY_ID,
        content_json: {
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Hello" }] },
          ],
        },
        status: "draft",
      },
    );
    assert.equal(dupRes.ok, false);
    assert.equal(dupRes.status, 409);
    assert.ok(dupRes.fieldErrors?.slug);

    const pubRes = await publishArticleCore(
      deps,
      TEST_ARTICLE_ID,
      "2026-12-20T10:00:00.000Z",
    );
    assert.equal(pubRes.ok, true);

    const unpubRes = await unpublishArticleCore(deps, TEST_ARTICLE_ID);
    assert.equal(unpubRes.ok, true);

    const delRes = await deleteArticleCore(deps, TEST_ARTICLE_ID);
    assert.equal(delRes.ok, true);
    assert.ok(calls.includes(`deleteById:${TEST_ARTICLE_ID}`));
  });
});
