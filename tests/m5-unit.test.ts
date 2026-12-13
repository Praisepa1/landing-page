import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ANALYTICS_CONSENT_STORAGE_KEY,
  getOutboundLinkInfo,
  sanitizeAnalyticsParams,
  sanitizeGaMeasurementId,
  setStoredAnalyticsConsent,
  trackAnalyticsEvent,
} from "../lib/analytics/ga4.ts";
import {
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  buildOrganizationJsonLd,
  safeJsonLdSerialize,
} from "../lib/blog/jsonld.ts";
import {
  DEFAULT_OG_IMAGE_PATH,
  buildArticleMetadata,
} from "../lib/blog/metadata.ts";
import { RSS_MAX_ITEMS, buildRssXml, escapeXml } from "../lib/blog/rss.ts";
import {
  INCLUDE_PRIVACY_IN_SITEMAP,
  buildRobotsConfig,
  buildSitemapEntries,
} from "../lib/blog/seo.ts";

const SITE_URL = "https://www.atrick-tech-academy.com";
const SUPABASE_URL = "https://devprojref.supabase.co";
const VALID_COVER_URL = `${SUPABASE_URL}/storage/v1/object/public/blog-media/2026/hero.webp`;

describe("M5 sitemap and robots", () => {
  it("builds sitemap with public pages, categories, and published posts only", () => {
    const now = new Date("2026-12-13T12:00:00Z");
    assert.equal(INCLUDE_PRIVACY_IN_SITEMAP, false);

    const entries = buildSitemapEntries({
      categories: [
        { slug: "ai-and-technology" },
        { slug: "career-and-education" },
      ],
      articles: [
        {
          slug: "published-guide",
          status: "published",
          published_at: "2026-12-10T09:00:00Z",
          updated_at: "2026-12-11T10:00:00Z",
        },
        {
          slug: "draft-guide",
          status: "draft",
          published_at: null,
          updated_at: "2026-12-12T10:00:00Z",
        },
        {
          slug: "scheduled-future-guide",
          status: "published",
          published_at: "2026-12-20T09:00:00Z",
          updated_at: "2026-12-12T10:00:00Z",
        },
      ],
      siteUrl: SITE_URL,
      now,
    });

    const urls = entries.map((e) => e.url);
    assert.ok(urls.includes(`${SITE_URL}/`));
    assert.ok(urls.includes(`${SITE_URL}/register/register.html`));
    assert.ok(urls.includes(`${SITE_URL}/blog`));
    assert.ok(urls.includes(`${SITE_URL}/blog/category/ai-and-technology`));
    assert.ok(urls.includes(`${SITE_URL}/blog/published-guide`));

    assert.equal(urls.includes(`${SITE_URL}/blog/draft-guide`), false);
    assert.equal(
      urls.includes(`${SITE_URL}/blog/scheduled-future-guide`),
      false,
    );
    assert.equal(urls.includes(`${SITE_URL}/privacy`), false);
    assert.equal(urls.includes(`${SITE_URL}/terms`), false);
    assert.equal(
      urls.some(
        (u) =>
          u.includes("/legacy") ||
          u.includes("/admin") ||
          u.includes("/api") ||
          u.includes("/blog/search"),
      ),
      false,
    );

    const articleEntry = entries.find(
      (e) => e.url === `${SITE_URL}/blog/published-guide`,
    );
    assert.equal(
      articleEntry?.lastModified?.toISOString(),
      "2026-12-11T10:00:00.000Z",
    );

    const withPrivacy = buildSitemapEntries({
      categories: [],
      articles: [],
      siteUrl: SITE_URL,
      now,
      includePrivacy: true,
    });
    assert.ok(withPrivacy.some((e) => e.url === `${SITE_URL}/privacy`));
    assert.equal(
      withPrivacy.some((e) => e.url === `${SITE_URL}/terms`),
      false,
    );
  });

  it("configures robots.txt allowing public pages, blocking internal paths, and leaving /legacy/ crawlable", () => {
    const robots = buildRobotsConfig(SITE_URL);
    assert.equal(robots.rules.userAgent, "*");
    assert.equal(robots.rules.allow, "/");
    assert.deepEqual(robots.rules.disallow, ["/admin", "/api", "/blog/search"]);
    assert.equal(
      Array.isArray(robots.rules.disallow) &&
        robots.rules.disallow.some((d) => d.includes("legacy")),
      false,
    );
    assert.equal(robots.sitemap, `${SITE_URL}/sitemap.xml`);
  });
});

describe("M5 RSS feed", () => {
  it("caps at 20 newest published articles, escapes XML, uses RFC 822 dates and excerpts only", () => {
    const now = new Date("2026-12-13T12:00:00Z");
    const articles = Array.from({ length: 25 }, (_, i) => ({
      title: `Post #${i + 1} & <Guide> "Test" 'Single'`,
      slug: `post-${i + 1}`,
      excerpt: `Excerpt <script>alert(${i + 1})</script> & summary`,
      status: "published",
      published_at: new Date(
        Date.UTC(2026, 11, 1 + (i % 12), 10, i, 0),
      ).toISOString(),
      categoryName: "AI & Tech",
    }));

    articles.push({
      title: "Secret Draft",
      slug: "secret-draft",
      excerpt: "Draft excerpt",
      status: "draft",
      published_at: "2026-12-10T10:00:00Z",
      categoryName: "AI",
    });
    articles.push({
      title: "Future Post",
      slug: "future-post",
      excerpt: "Future excerpt",
      status: "published",
      published_at: "2026-12-25T10:00:00Z",
      categoryName: "AI",
    });

    const xml = buildRssXml({ articles, siteUrl: SITE_URL, now });
    const itemCount = (xml.match(/<item>/g) ?? []).length;
    assert.equal(itemCount, RSS_MAX_ITEMS);
    assert.equal(xml.includes("Secret Draft"), false);
    assert.equal(xml.includes("Future Post"), false);
    assert.equal(xml.includes("<script>"), false);
    assert.ok(xml.includes("&lt;Guide&gt; &quot;Test&quot; &apos;Single&apos;"));
    assert.ok(xml.includes("&lt;script&gt;alert("));
    assert.ok(xml.includes("<category>AI &amp; Tech</category>"));
    assert.ok(xml.includes(`<link>${SITE_URL}/blog/post-`));
    assert.ok(xml.includes(`<atom:link href="${SITE_URL}/rss.xml"`));
    assert.match(xml, /<pubDate>[A-Za-z]{3}, \d{2} [A-Za-z]{3} \d{4} /);
    assert.equal(escapeXml(`a & b < c > d " e ' f`), "a &amp; b &lt; c &gt; d &quot; e &apos; f");
  });
});

describe("M5 JSON-LD and validated cover image URLs", () => {
  it("escapes </script> in JSON-LD strings and excludes unpublished articles", () => {
    const now = new Date("2026-12-13T12:00:00Z");
    const maliciousTitle = 'Intro </script><script>alert("xss")</script> Guide';

    const articleLd = buildArticleJsonLd({
      article: {
        title: maliciousTitle,
        slug: "intro-guide",
        excerpt: "Summary </script> test",
        seo_title: null,
        seo_description: null,
        canonical_url: null,
        cover_image_url: VALID_COVER_URL,
        status: "published",
        published_at: "2026-12-12T10:00:00Z",
        updated_at: "2026-12-12T12:00:00Z",
      },
      categoryName: "AI and Technology",
      siteUrl: SITE_URL,
      supabaseUrl: SUPABASE_URL,
      now,
    });

    assert.ok(articleLd);
    const serialized = safeJsonLdSerialize(articleLd);
    assert.equal(serialized.includes("<"), false);
    assert.ok(serialized.includes("\\u003c/script>"));
    assert.equal(articleLd.author["@type"], "Organization");
    assert.equal(articleLd.publisher["@type"], "Organization");

    const draftLd = buildArticleJsonLd({
      article: {
        title: "Draft",
        slug: "draft",
        excerpt: null,
        seo_title: null,
        seo_description: null,
        canonical_url: null,
        cover_image_url: null,
        status: "draft",
        published_at: null,
        updated_at: "2026-12-12T12:00:00Z",
      },
      categoryName: "AI and Technology",
      siteUrl: SITE_URL,
      supabaseUrl: SUPABASE_URL,
      now,
    });
    assert.equal(draftLd, null);

    const orgLd = buildOrganizationJsonLd(SITE_URL);
    assert.equal(orgLd["@type"], "Organization");
    const crumbLd = buildBreadcrumbJsonLd(
      [
        { name: "Home", path: "/" },
        { name: "Blog", path: "/blog" },
      ],
      SITE_URL,
    );
    assert.equal(crumbLd["@type"], "BreadcrumbList");
    assert.equal(crumbLd.itemListElement[1]?.item, `${SITE_URL}/blog`);
  });

  it("validates cover_image_url with isAllowedBlogMediaUrl before using in OG tags and JSON-LD", () => {
    const untrustedCover = "https://untrusted.example.com/evil.png";

    const og = buildArticleMetadata({
      article: {
        title: "Cover Validation",
        slug: "cover-validation",
        excerpt: "Testing cover fallback",
        seo_title: null,
        seo_description: null,
        canonical_url: null,
        cover_image_url: untrustedCover,
        cover_image_alt: "Alt",
        published_at: "2026-12-12T10:00:00Z",
        updated_at: "2026-12-12T10:00:00Z",
      },
      categoryName: "AI and Technology",
      tagNames: [],
      siteUrl: SITE_URL,
      supabaseUrl: SUPABASE_URL,
    });
    assert.equal(
      og.openGraph.images[0]?.url,
      `${SITE_URL}${DEFAULT_OG_IMAGE_PATH}`,
    );

    const ld = buildArticleJsonLd({
      article: {
        title: "Cover Validation",
        slug: "cover-validation",
        excerpt: "Testing cover fallback",
        seo_title: null,
        seo_description: null,
        canonical_url: null,
        cover_image_url: untrustedCover,
        status: "published",
        published_at: "2026-12-12T10:00:00Z",
        updated_at: "2026-12-12T10:00:00Z",
      },
      categoryName: "AI and Technology",
      siteUrl: SITE_URL,
      supabaseUrl: SUPABASE_URL,
    });
    assert.equal(ld?.image[0], `${SITE_URL}${DEFAULT_OG_IMAGE_PATH}`);

    const trustedOg = buildArticleMetadata({
      article: {
        title: "Trusted Cover",
        slug: "trusted-cover",
        excerpt: "Uses project media URL",
        seo_title: null,
        seo_description: null,
        canonical_url: null,
        cover_image_url: VALID_COVER_URL,
        cover_image_alt: "Hero diagram",
        published_at: "2026-12-12T10:00:00Z",
        updated_at: "2026-12-12T10:00:00Z",
      },
      categoryName: "AI and Technology",
      tagNames: [],
      siteUrl: SITE_URL,
      supabaseUrl: SUPABASE_URL,
    });
    assert.equal(trustedOg.openGraph.images[0]?.url, VALID_COVER_URL);
  });
});

describe("M5 GA4 consent and sanitization", () => {
  it("validates measurement IDs, outbound links, and blocks PII keys", () => {
    assert.equal(sanitizeGaMeasurementId("g-abc123xyz"), "G-ABC123XYZ");
    assert.equal(sanitizeGaMeasurementId("G-123';alert(1)"), null);
    assert.equal(sanitizeGaMeasurementId(undefined), null);

    assert.deepEqual(
      getOutboundLinkInfo("https://docs.python.org/3/library/", SITE_URL),
      { link_domain: "docs.python.org" },
    );
    assert.equal(getOutboundLinkInfo(`${SITE_URL}/blog/abc`, SITE_URL), null);
    assert.equal(getOutboundLinkInfo("mailto:test@example.com", SITE_URL), null);

    assert.deepEqual(
      sanitizeAnalyticsParams({
        source: "blog",
        email: "user@example.com",
        user_id: "123",
        link_domain: "example.com",
      }),
      { source: "blog", link_domain: "example.com" },
    );
  });

  it("gates all trackAnalyticsEvent calls behind granted consent and supports revocation", () => {
    const store = new Map<string, string>();
    const firedEvents: Array<{ name: string; params: Record<string, unknown> }> =
      [];

    const fakeWindow: Record<string, unknown> = {
      __ATA_GA_MEASUREMENT_ID: "G-TEST12345",
      location: { hostname: "www.atrick-tech-academy.com" },
      localStorage: {
        getItem(key: string) {
          return store.get(key) ?? null;
        },
        setItem(key: string, val: string) {
          store.set(key, val);
        },
      },
      dispatchEvent() {
        return true;
      },
      gtag(
        _cmd: string,
        name: string,
        params: Record<string, unknown>,
      ) {
        firedEvents.push({ name, params });
      },
    };

    const prevWindow = globalThis.window;
    const prevDocument = globalThis.document;
    const prevEvent = globalThis.Event;

    try {
      (globalThis as Record<string, unknown>).window = fakeWindow;
      (globalThis as Record<string, unknown>).document = { cookie: "" };
      if (typeof globalThis.Event === "undefined") {
        (globalThis as Record<string, unknown>).Event = class FakeEvent {
          type: string;
          constructor(type: string) {
            this.type = type;
          }
        };
      }

      // 1. Before any consent -> blocked
      assert.equal(
        trackAnalyticsEvent("page_view", { page_path: "/blog" }),
        false,
      );
      assert.equal(firedEvents.length, 0);

      // 2. After accepting -> fires without PII
      setStoredAnalyticsConsent("granted", "G-TEST12345");
      assert.equal(store.get(ANALYTICS_CONSENT_STORAGE_KEY), "granted");
      assert.equal(
        trackAnalyticsEvent("newsletter_signup", {
          source: "blog",
          email: "secret@example.com",
        }),
        true,
      );
      assert.equal(firedEvents.length, 1);
      assert.deepEqual(firedEvents[0], {
        name: "newsletter_signup",
        params: { source: "blog" },
      });

      // 3. Revoking consent -> blocks further events & sets ga-disable flag
      setStoredAnalyticsConsent("denied", "G-TEST12345");
      assert.equal(store.get(ANALYTICS_CONSENT_STORAGE_KEY), "denied");
      assert.equal(fakeWindow["ga-disable-G-TEST12345"], true);
      assert.equal(
        trackAnalyticsEvent("outbound_click", { link_domain: "example.com" }),
        false,
      );
      assert.equal(firedEvents.length, 1);
    } finally {
      (globalThis as Record<string, unknown>).window = prevWindow;
      (globalThis as Record<string, unknown>).document = prevDocument;
      (globalThis as Record<string, unknown>).Event = prevEvent;
    }
  });
});
