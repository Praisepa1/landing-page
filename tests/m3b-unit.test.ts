import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createArticleCore,
  updateArticleCore,
  type ArticleRecord,
  type ArticleStore,
} from "../lib/articles/service.ts";
import { createRateLimiter } from "../lib/media/rate-limit.ts";
import {
  contentJsonContainsImageUrl,
  deleteMediaCore,
  type MediaServiceDeps,
} from "../lib/media/service.ts";
import {
  PayloadTooLargeError,
  isContentLengthTooLarge,
  readLimitedStream,
  uploadMediaCore,
  type MediaRecord,
  type UploadMediaDeps,
} from "../lib/media/upload.ts";
import {
  MAX_IMAGE_DIMENSION,
  MAX_MULTIPART_BYTES,
  MAX_UPLOAD_BYTES,
  generateSafeStoragePath,
  validateImageUploadBuffer,
} from "../lib/media/validate-image.ts";
import {
  createCategoryCore,
  createTagCore,
  deleteCategoryCore,
  deleteTagCore,
  type TaxonomyServiceDeps,
  type TaxonomyStore,
} from "../lib/taxonomy/service.ts";

function buildMinimalPng(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24);
  // PNG signature
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  // IHDR length = 13
  bytes.set([0x00, 0x00, 0x00, 0x0d], 8);
  // "IHDR"
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  // Width (big-endian)
  bytes[16] = (width >>> 24) & 0xff;
  bytes[17] = (width >>> 16) & 0xff;
  bytes[18] = (width >>> 8) & 0xff;
  bytes[19] = width & 0xff;
  // Height (big-endian)
  bytes[20] = (height >>> 24) & 0xff;
  bytes[21] = (height >>> 16) & 0xff;
  bytes[22] = (height >>> 8) & 0xff;
  bytes[23] = height & 0xff;
  return bytes;
}

function buildMinimalJpeg(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8, // SOI
    0xff,
    0xe0, // APP0
    0x00,
    0x04,
    0x00,
    0x00,
    0xff,
    0xc0, // SOF0
    0x00,
    0x0b, // length 11
    0x08, // precision
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x03,
    0x01,
    0x11,
    0x00,
    0xff,
    0xd9, // EOI
  ]);
}

function buildMinimalWebpVp8x(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(30);
  // "RIFF"
  bytes.set([0x52, 0x49, 0x46, 0x46], 0);
  // "WEBP"
  bytes.set([0x57, 0x45, 0x42, 0x50], 8);
  // "VP8X"
  bytes.set([0x56, 0x50, 0x38, 0x58], 12);
  const wMinus1 = width - 1;
  const hMinus1 = height - 1;
  bytes[24] = wMinus1 & 0xff;
  bytes[25] = (wMinus1 >> 8) & 0xff;
  bytes[26] = (wMinus1 >> 16) & 0xff;
  bytes[27] = hMinus1 & 0xff;
  bytes[28] = (hMinus1 >> 8) & 0xff;
  bytes[29] = (hMinus1 >> 16) & 0xff;
  return bytes;
}

const TEST_SUPABASE_URL = "https://devprojref.supabase.co";
const TEST_ADMIN_ID = "33333333-3333-4333-8333-333333333333";
const TEST_MEDIA_ID = "44444444-4444-4444-8444-444444444444";
const TEST_CATEGORY_ID = "11111111-1111-4111-8111-111111111111";
const TEST_ARTICLE_ID = "22222222-2222-4222-8222-222222222222";
const TEST_TAG_1 = "55555555-5555-4555-8555-555555555555";
const TEST_TAG_2 = "66666666-6666-4666-8666-666666666666";

describe("M3b Image Magic-Byte, Extension, Dimension & Stream Validation", () => {
  it("accepts valid PNG, JPEG, and WebP buffers within 6000px", () => {
    const png = buildMinimalPng(1200, 800);
    const pngRes = validateImageUploadBuffer({
      filename: "diagram.png",
      declaredMime: "image/png",
      declaredSize: png.byteLength,
      bytes: png,
    });
    assert.equal(pngRes.ok, true);
    if (pngRes.ok) {
      assert.deepEqual(pngRes.dimensions, { width: 1200, height: 800 });
      assert.equal(pngRes.extension, "png");
    }

    const jpg = buildMinimalJpeg(800, 600);
    const jpgRes = validateImageUploadBuffer({
      filename: "photo.jpeg",
      declaredMime: "image/jpeg",
      declaredSize: jpg.byteLength,
      bytes: jpg,
    });
    assert.equal(jpgRes.ok, true);
    if (jpgRes.ok) {
      assert.deepEqual(jpgRes.dimensions, { width: 800, height: 600 });
      assert.equal(jpgRes.extension, "jpg");
    }

    const webp = buildMinimalWebpVp8x(1600, 900);
    const webpRes = validateImageUploadBuffer({
      filename: "hero.webp",
      declaredMime: "image/webp",
      declaredSize: webp.byteLength,
      bytes: webp,
    });
    assert.equal(webpRes.ok, true);
    if (webpRes.ok) {
      assert.deepEqual(webpRes.dimensions, { width: 1600, height: 900 });
      assert.equal(webpRes.extension, "webp");
    }
  });

  it("rejects PNG magic bytes with .jpg filename", () => {
    const png = buildMinimalPng(400, 300);
    const res = validateImageUploadBuffer({
      filename: "spoofed.jpg",
      declaredMime: "image/jpeg",
      declaredSize: png.byteLength,
      bytes: png,
    });
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.status, 400);

    const mismatchedExt = validateImageUploadBuffer({
      filename: "spoofed.jpg",
      declaredMime: "image/png",
      declaredSize: png.byteLength,
      bytes: png,
    });
    assert.equal(mismatchedExt.ok, false);
  });

  it("rejects SVG content renamed to .png", () => {
    const svgBytes = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    );
    const res = validateImageUploadBuffer({
      filename: "evil.png",
      declaredMime: "image/png",
      declaredSize: svgBytes.byteLength,
      bytes: svgBytes,
    });
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.status, 400);
  });

  it("rejects images exceeding 6000 px on width or height", () => {
    const widePng = buildMinimalPng(MAX_IMAGE_DIMENSION + 1, 100);
    const wideRes = validateImageUploadBuffer({
      filename: "wide.png",
      declaredMime: "image/png",
      declaredSize: widePng.byteLength,
      bytes: widePng,
    });
    assert.equal(wideRes.ok, false);

    const tallJpg = buildMinimalJpeg(100, MAX_IMAGE_DIMENSION + 1);
    const tallRes = validateImageUploadBuffer({
      filename: "tall.jpg",
      declaredMime: "image/jpeg",
      declaredSize: tallJpg.byteLength,
      bytes: tallJpg,
    });
    assert.equal(tallRes.ok, false);

    const hugeWebp = buildMinimalWebpVp8x(MAX_IMAGE_DIMENSION + 1, 500);
    const webpRes = validateImageUploadBuffer({
      filename: "huge.webp",
      declaredMime: "image/webp",
      declaredSize: hugeWebp.byteLength,
      bytes: hugeWebp,
    });
    assert.equal(webpRes.ok, false);
  });

  it("aborts early when understated Content-Length hides a stream larger than 4 MB cap", async () => {
    // Understated header says 100 bytes
    assert.equal(isContentLengthTooLarge("100", MAX_MULTIPART_BYTES), false);

    let pulledChunks = 0;
    const chunkSize = 1024 * 1024; // 1 MiB per chunk
    const hugeStream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulledChunks += 1;
        controller.enqueue(new Uint8Array(chunkSize));
      },
    });

    await assert.rejects(
      () => readLimitedStream(hugeStream, MAX_MULTIPART_BYTES),
      (err: unknown) => err instanceof PayloadTooLargeError,
    );
    // Stream aborted as soon as 5th 1 MiB chunk crossed MAX_MULTIPART_BYTES (4 MiB + 64 KiB)
    assert.equal(pulledChunks, 5);
  });

  it("generates random server paths ignoring user filenames", () => {
    const path = generateSafeStoragePath(
      "png",
      new Date("2026-12-12T00:00:00.000Z"),
      "00000000-0000-4000-8000-000000000001",
    );
    assert.equal(
      path,
      "articles/2026/12/00000000-0000-4000-8000-000000000001.png",
    );
  });
});

describe("M3b Upload Core, Rate Limiting & Rollback", () => {
  it("blocks unauthorized upload and rejects 0 or multiple file fields", async () => {
    const deps: UploadMediaDeps = {
      requireAdmin: async () => ({
        ok: false,
        status: 403,
        error: "Forbidden",
      }),
      storage: {
        upload: async () => {
          throw new Error("storage should not be called");
        },
        remove: async () => ({ error: null }),
      },
      repo: {
        insertMedia: async () => {
          throw new Error("repo should not be called");
        },
      },
    };

    const unauth = await uploadMediaCore(deps, { formData: new FormData() });
    assert.equal(unauth.ok, false);
    assert.equal(unauth.status, 403);

    const adminDeps: UploadMediaDeps = {
      ...deps,
      requireAdmin: async () => ({ ok: true, userId: TEST_ADMIN_ID }),
    };

    const emptyForm = await uploadMediaCore(adminDeps, {
      formData: new FormData(),
    });
    assert.equal(emptyForm.ok, false);
    assert.equal(emptyForm.status, 400);

    const multiForm = new FormData();
    const png = buildMinimalPng(100, 100);
    multiForm.append(
      "file",
      new File([new Uint8Array(png)], "a.png", { type: "image/png" }),
    );
    multiForm.append(
      "file",
      new File([new Uint8Array(png)], "b.png", { type: "image/png" }),
    );
    const multiRes = await uploadMediaCore(adminDeps, { formData: multiForm });
    assert.equal(multiRes.ok, false);
    assert.equal(multiRes.status, 400);

    // Oversized File.size (> 4 MB) caught after multipart parse
    const oversizedForm = new FormData();
    const tooBig = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    oversizedForm.append(
      "file",
      new File([tooBig], "big.png", { type: "image/png" }),
    );
    const oversizedRes = await uploadMediaCore(adminDeps, {
      formData: oversizedForm,
    });
    assert.equal(oversizedRes.ok, false);
    assert.equal(oversizedRes.status, 413);
  });

  it("enforces ~20 uploads/min rate limit per admin", () => {
    let nowMs = 1_000_000;
    const limiter = createRateLimiter({
      maxRequests: 20,
      windowMs: 60_000,
      now: () => nowMs,
    });

    for (let i = 0; i < 20; i += 1) {
      assert.equal(limiter.check(TEST_ADMIN_ID).allowed, true);
    }
    const blocked = limiter.check(TEST_ADMIN_ID);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 1);

    nowMs += 61_000;
    assert.equal(limiter.check(TEST_ADMIN_ID).allowed, true);
  });

  it("rolls back stored object if media DB insert fails", async () => {
    const events: string[] = [];
    const form = new FormData();
    const png = buildMinimalPng(640, 480);
    form.append(
      "file",
      new File([new Uint8Array(png)], "../../user-evil-name.png", {
        type: "image/png",
      }),
    );
    form.append("alt_text", "Architecture diagram");

    const deps: UploadMediaDeps = {
      requireAdmin: async () => ({ ok: true, userId: TEST_ADMIN_ID }),
      storage: {
        async upload(storagePath) {
          events.push(`upload:${storagePath}`);
          assert.equal(storagePath.includes("user-evil-name"), false);
          return {
            publicUrl: `${TEST_SUPABASE_URL}/storage/v1/object/public/blog-media/${storagePath}`,
            error: null,
          };
        },
        async remove(storagePath) {
          events.push(`rollback:${storagePath}`);
          return { error: null };
        },
      },
      repo: {
        async insertMedia() {
          events.push("insert:fail");
          return { data: null, error: "simulated DB insert error" };
        },
      },
      logger: { error: () => {} },
    };

    const res = await uploadMediaCore(deps, { formData: form });
    assert.equal(res.ok, false);
    assert.equal(res.status, 500);
    assert.equal(events.length, 3);
    assert.ok(events[0].startsWith("upload:articles/"));
    assert.equal(events[1], "insert:fail");
    assert.ok(events[2].startsWith("rollback:articles/"));
  });
});

describe("M3b Media Delete Reference Check & Ordering", () => {
  const mediaItem: MediaRecord = {
    id: TEST_MEDIA_ID,
    uploaded_by: TEST_ADMIN_ID,
    bucket: "blog-media",
    storage_path: "articles/2026/12/sample.png",
    public_url: `${TEST_SUPABASE_URL}/storage/v1/object/public/blog-media/articles/2026/12/sample.png`,
    mime_type: "image/png",
    size_bytes: 2048,
    alt_text: "Sample",
    created_at: "2026-12-12T00:00:00.000Z",
  };

  it("blocks deleting media used inside an article body (content_json) and reports the article", async () => {
    const bodyWithImage = {
      type: "doc",
      content: [
        {
          type: "blockquote",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Quote" }],
            },
          ],
        },
        {
          type: "image",
          attrs: { src: mediaItem.public_url, alt: "Sample" },
        },
      ],
    };

    assert.equal(
      contentJsonContainsImageUrl(bodyWithImage, mediaItem.public_url!),
      true,
    );

    const calls: string[] = [];
    const deps: MediaServiceDeps = {
      requireAdmin: async () => ({ ok: true, userId: TEST_ADMIN_ID }),
      store: {
        async getById() {
          return { data: mediaItem, error: null };
        },
        async findReferencingArticles() {
          return {
            data: [
              {
                id: TEST_ARTICLE_ID,
                title: "Article Using Inline Image",
                slug: "article-using-inline-image",
              },
            ],
            error: null,
          };
        },
        async updateAltText() {
          return { data: mediaItem, error: null };
        },
        async deleteById() {
          calls.push("db:delete");
          return { data: { id: mediaItem.id }, error: null };
        },
      },
      storage: {
        async remove() {
          calls.push("storage:remove");
          return { error: null };
        },
      },
    };

    const res = await deleteMediaCore(deps, TEST_MEDIA_ID);
    assert.equal(res.ok, false);
    assert.equal(res.status, 409);
    assert.equal(res.referencingArticles?.length, 1);
    assert.ok(res.error?.includes("Article Using Inline Image"));
    assert.deepEqual(calls, []);
  });

  it("deletes storage object FIRST, then DB row, and logs failures", async () => {
    const order: string[] = [];
    const deps: MediaServiceDeps = {
      requireAdmin: async () => ({ ok: true, userId: TEST_ADMIN_ID }),
      store: {
        async getById() {
          return { data: mediaItem, error: null };
        },
        async findReferencingArticles() {
          return { data: [], error: null };
        },
        async updateAltText() {
          return { data: mediaItem, error: null };
        },
        async deleteById(id) {
          order.push(`db:delete:${id}`);
          return { data: { id }, error: null };
        },
      },
      storage: {
        async remove(path) {
          order.push(`storage:remove:${path}`);
          return { error: null };
        },
      },
    };

    const okRes = await deleteMediaCore(deps, TEST_MEDIA_ID);
    assert.equal(okRes.ok, true);
    assert.deepEqual(order, [
      `storage:remove:${mediaItem.storage_path}`,
      `db:delete:${mediaItem.id}`,
    ]);

    // If storage delete fails, DB row must NOT be deleted and error is logged
    const logged: string[] = [];
    let dbDeleted = false;
    const failStorageDeps: MediaServiceDeps = {
      ...deps,
      storage: {
        async remove() {
          return { error: "storage unavailable" };
        },
      },
      store: {
        ...deps.store,
        async deleteById() {
          dbDeleted = true;
          return { data: { id: mediaItem.id }, error: null };
        },
      },
      logger: {
        error(msg) {
          logged.push(msg);
        },
      },
    };
    const failRes = await deleteMediaCore(failStorageDeps, TEST_MEDIA_ID);
    assert.equal(failRes.ok, false);
    assert.equal(failRes.status, 500);
    assert.equal(dbDeleted, false);
    assert.equal(logged.length, 1);
  });
});

describe("M3b Taxonomy & Safe Tag Sync", () => {
  it("refuses deleting a category referenced by articles (ON DELETE RESTRICT) and protects unauthorized calls", async () => {
    const unauthStore: TaxonomyStore = {
      createCategory: async () => {
        throw new Error("should not call DB");
      },
      updateCategory: async () => {
        throw new Error("should not call DB");
      },
      countArticlesInCategory: async () => {
        throw new Error("should not call DB");
      },
      deleteCategory: async () => {
        throw new Error("should not call DB");
      },
      createTag: async () => {
        throw new Error("should not call DB");
      },
      updateTag: async () => {
        throw new Error("should not call DB");
      },
      deleteTag: async () => {
        throw new Error("should not call DB");
      },
    };

    const unauthDeps: TaxonomyServiceDeps = {
      requireAdmin: async () => ({
        ok: false,
        status: 403,
        error: "Forbidden",
      }),
      store: unauthStore,
    };
    assert.equal(
      (await createCategoryCore(unauthDeps, { name: "Test", slug: "test" }))
        .status,
      403,
    );
    assert.equal(
      (await deleteTagCore(unauthDeps, TEST_TAG_1)).status,
      403,
    );

    let deletedCategory = false;
    const blockedDeps: TaxonomyServiceDeps = {
      requireAdmin: async () => ({ ok: true, userId: TEST_ADMIN_ID }),
      store: {
        ...unauthStore,
        async countArticlesInCategory() {
          return { count: 2, error: null };
        },
        async deleteCategory() {
          deletedCategory = true;
          return { data: { id: TEST_CATEGORY_ID }, error: null };
        },
        async createTag() {
          return { data: { id: TEST_TAG_1 }, error: null };
        },
      },
    };

    const delBlocked = await deleteCategoryCore(blockedDeps, TEST_CATEGORY_ID);
    assert.equal(delBlocked.ok, false);
    assert.equal(delBlocked.status, 409);
    assert.equal(deletedCategory, false);

    const tagCreated = await createTagCore(blockedDeps, {
      name: "Prompt Engineering",
      slug: "prompt-engineering",
    });
    assert.equal(tagCreated.ok, true);
  });

  it("syncs article tags by inserting new links first, leaving existing tags intact on insert failure", async () => {
    const events: string[] = [];
    const baseArticle: ArticleRecord = {
      id: TEST_ARTICLE_ID,
      author_id: TEST_ADMIN_ID,
      category_id: TEST_CATEGORY_ID,
      title: "Tagged Post",
      slug: "tagged-post",
      excerpt: null,
      content_json: {
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "Hello" }] },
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
      created_at: "2026-12-12T00:00:00.000Z",
      updated_at: "2026-12-12T00:00:00.000Z",
    };

    const store: ArticleStore = {
      async getById() {
        return { data: baseArticle, error: null };
      },
      async create() {
        return { data: { id: TEST_ARTICLE_ID }, error: null };
      },
      async update() {
        return { data: { id: TEST_ARTICLE_ID }, error: null };
      },
      async updateStatus() {
        return { data: { id: TEST_ARTICLE_ID }, error: null };
      },
      async deleteById() {
        return { data: { id: TEST_ARTICLE_ID }, error: null };
      },
      async getTagIds() {
        events.push("getTagIds");
        return { data: [TEST_TAG_1], error: null };
      },
      async addTags(_articleId, ids) {
        events.push(`addTags:${ids.join(",")}`);
        return { error: null };
      },
      async removeTags(_articleId, ids) {
        events.push(`removeTags:${ids.join(",")}`);
        return { error: null };
      },
    };

    const res = await updateArticleCore(
      {
        requireAdmin: async () => ({ ok: true, userId: TEST_ADMIN_ID }),
        store,
        supabaseUrl: TEST_SUPABASE_URL,
      },
      TEST_ARTICLE_ID,
      {
        title: "Tagged Post",
        slug: "tagged-post",
        category_id: TEST_CATEGORY_ID,
        tag_ids: [TEST_TAG_2],
        content_json: baseArticle.content_json,
        status: "draft",
      },
    );
    assert.equal(res.ok, true);
    assert.deepEqual(events, [
      "getTagIds",
      `addTags:${TEST_TAG_2}`,
      `removeTags:${TEST_TAG_1}`,
    ]);

    // If addTags fails, removeTags must NOT run
    const failEvents: string[] = [];
    const failStore: ArticleStore = {
      ...store,
      async addTags() {
        failEvents.push("addTags:fail");
        return { error: { code: "23503", message: "fk violation" } };
      },
      async removeTags() {
        failEvents.push("removeTags:should-not-run");
        return { error: null };
      },
    };

    const failRes = await updateArticleCore(
      {
        requireAdmin: async () => ({ ok: true, userId: TEST_ADMIN_ID }),
        store: failStore,
        supabaseUrl: TEST_SUPABASE_URL,
      },
      TEST_ARTICLE_ID,
      {
        title: "Tagged Post",
        slug: "tagged-post",
        category_id: TEST_CATEGORY_ID,
        tag_ids: [TEST_TAG_2],
        content_json: baseArticle.content_json,
        status: "draft",
      },
    );
    assert.equal(failRes.ok, false);
    assert.equal(failRes.status, 400);
    assert.deepEqual(failEvents, ["addTags:fail"]);

    // Verify createArticleCore accepts deduplicated tag_ids
    const created = await createArticleCore(
      {
        requireAdmin: async () => ({ ok: true, userId: TEST_ADMIN_ID }),
        store,
        supabaseUrl: TEST_SUPABASE_URL,
      },
      {
        title: "New Tagged Post",
        slug: "new-tagged-post",
        category_id: TEST_CATEGORY_ID,
        tag_ids: [TEST_TAG_2, TEST_TAG_2],
        content_json: baseArticle.content_json,
        status: "draft",
      },
    );
    assert.equal(created.ok, true);
  });
});
