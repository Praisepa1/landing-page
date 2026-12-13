import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { verifySupabaseAdmin } from "../lib/auth/verify-admin.ts";
import {
  assertDevSupabaseRef,
  getSupabasePublishableKey,
  getSupabaseSecretKey,
  getSupabaseUrl,
} from "../lib/supabase/env.ts";

const hasSupabaseEnv = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.RUN_SUPABASE_RLS_TESTS === "1",
);

describe(
  "M2 Development Supabase RLS & Auth Integration Tests",
  {
    skip: !hasSupabaseEnv
      ? "Skipped offline: run `node --env-file=.env.local --test` against your dev Supabase project."
      : false,
  },
  () => {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const readerEmail = `rls-reader-${suffix}@example.com`;
    const readerPassword = `ReaderPass!${suffix}`;

    let supabaseUrl = "";
    let publishableKey = "";
    let serviceClient: SupabaseClient;
    let anonClient: SupabaseClient;
    let readerClient: SupabaseClient;

    let adminProfileId = "";
    let categoryId = "";
    let readerUserId = "";
    let draftArticleId = "";
    let scheduledArticleId = "";
    let publishedArticleId = "";
    let mediaId = "";
    let subscriberId = "";

    before(async () => {
      supabaseUrl = getSupabaseUrl();
      assertDevSupabaseRef(supabaseUrl, process.env.DEV_SUPABASE_PROJECT_REF);

      publishableKey = getSupabasePublishableKey();
      const secretKey = getSupabaseSecretKey();

      serviceClient = createClient(supabaseUrl, secretKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data: adminProfile, error: adminLookupError } = await serviceClient
        .from("profiles")
        .select("id")
        .eq("role", "admin")
        .limit(1)
        .maybeSingle();

      if (adminLookupError || !adminProfile) {
        throw new Error(
          "No admin profile found in dev database. Run the manual admin bootstrap SQL before running RLS tests.",
        );
      }
      adminProfileId = adminProfile.id;

      const { data: category, error: categoryError } = await serviceClient
        .from("categories")
        .select("id")
        .eq("slug", "ai-and-technology")
        .single();

      if (categoryError || !category) {
        throw new Error(
          "Seeded category 'ai-and-technology' not found. Apply 0001_v1_blog_schema.sql first.",
        );
      }
      categoryId = category.id;

      const { data: createdUser, error: createUserError } =
        await serviceClient.auth.admin.createUser({
          email: readerEmail,
          password: readerPassword,
          email_confirm: true,
        });

      if (createUserError || !createdUser.user) {
        throw new Error(
          `Failed to create temporary reader test user: ${createUserError?.message}`,
        );
      }
      readerUserId = createdUser.user.id;

      const { data: draftRow, error: draftError } = await serviceClient
        .from("articles")
        .insert({
          author_id: adminProfileId,
          category_id: categoryId,
          title: `RLS Draft Test ${suffix}`,
          slug: `rls-draft-${suffix}`,
          content_json: { type: "doc", content: [] },
          status: "draft",
        })
        .select("id")
        .single();
      if (draftError || !draftRow) {
        throw new Error(`Failed to seed draft article: ${draftError?.message}`);
      }
      draftArticleId = draftRow.id;

      const { data: scheduledRow, error: scheduledError } = await serviceClient
        .from("articles")
        .insert({
          author_id: adminProfileId,
          category_id: categoryId,
          title: `RLS Scheduled Test ${suffix}`,
          slug: `rls-scheduled-${suffix}`,
          excerpt: `Scheduled search token ${suffix}`,
          content_json: { type: "doc", content: [] },
          status: "published",
          published_at: new Date(Date.now() + 86_400_000).toISOString(),
        })
        .select("id")
        .single();
      if (scheduledError || !scheduledRow) {
        throw new Error(
          `Failed to seed scheduled article: ${scheduledError?.message}`,
        );
      }
      scheduledArticleId = scheduledRow.id;

      const { data: pubRow, error: pubError } = await serviceClient
        .from("articles")
        .insert({
          author_id: adminProfileId,
          category_id: categoryId,
          title: `RLS Published Test ${suffix}`,
          slug: `rls-pub-${suffix}`,
          excerpt: `Published search token ${suffix}`,
          content_json: { type: "doc", content: [] },
          status: "published",
          published_at: new Date(Date.now() - 60_000).toISOString(),
        })
        .select("id")
        .single();
      if (pubError || !pubRow) {
        throw new Error(
          `Failed to seed published article: ${pubError?.message}`,
        );
      }
      publishedArticleId = pubRow.id;

      const { data: mediaRow, error: mediaError } = await serviceClient
        .from("media")
        .insert({
          uploaded_by: adminProfileId,
          bucket: "blog-media",
          storage_path: `tests/rls-${suffix}.png`,
          mime_type: "image/png",
          size_bytes: 1024,
          alt_text: "Test asset",
        })
        .select("id")
        .single();
      if (mediaError || !mediaRow) {
        throw new Error(`Failed to seed media row: ${mediaError?.message}`);
      }
      mediaId = mediaRow.id;

      const { data: subRow, error: subError } = await serviceClient
        .from("newsletter_subscribers")
        .insert({
          email: `rls-sub-${suffix}@example.com`,
          status: "active",
          source: "test",
        })
        .select("id")
        .single();
      if (subError || !subRow) {
        throw new Error(
          `Failed to seed newsletter_subscribers row: ${subError?.message}`,
        );
      }
      subscriberId = subRow.id;

      anonClient = createClient(supabaseUrl, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      readerClient = createClient(supabaseUrl, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error: readerSignInError } =
        await readerClient.auth.signInWithPassword({
          email: readerEmail,
          password: readerPassword,
        });
      if (readerSignInError) {
        throw new Error(
          `Failed to sign in temporary reader user: ${readerSignInError.message}`,
        );
      }
    });

    after(async () => {
      if (!serviceClient) return;
      if (draftArticleId || scheduledArticleId || publishedArticleId) {
        const ids = [
          draftArticleId,
          scheduledArticleId,
          publishedArticleId,
        ].filter(Boolean);
        await serviceClient.from("articles").delete().in("id", ids);
      }
      if (mediaId) {
        await serviceClient.from("media").delete().eq("id", mediaId);
      }
      if (subscriberId) {
        await serviceClient
          .from("newsletter_subscribers")
          .delete()
          .eq("id", subscriberId);
      }
      if (readerUserId) {
        await serviceClient.auth.admin.deleteUser(readerUserId);
      }
    });

    it("anonymous users cannot read drafts, scheduled posts, media, profiles, or subscriber emails", async () => {
      const { data: visibleArticles, error: artError } = await anonClient
        .from("articles")
        .select("id, status")
        .in("id", [draftArticleId, scheduledArticleId, publishedArticleId]);

      assert.equal(artError, null);
      assert.equal(visibleArticles?.length, 1);
      assert.equal(visibleArticles?.[0]?.id, publishedArticleId);

      const { data: mediaRows, error: mediaError } = await anonClient
        .from("media")
        .select("id")
        .eq("id", mediaId);
      assert.equal(mediaError, null);
      assert.equal(mediaRows?.length ?? 0, 0);

      const { data: subRows, error: subError } = await anonClient
        .from("newsletter_subscribers")
        .select("id, email")
        .eq("id", subscriberId);
      assert.equal(subError, null);
      assert.equal(subRows?.length ?? 0, 0);

      const { data: profileRows, error: profileError } = await anonClient
        .from("profiles")
        .select("id, email");
      assert.equal(profileError, null);
      assert.equal(profileRows?.length ?? 0, 0);

      const { error: uploadError } = await anonClient.storage
        .from("blog-media")
        .upload(`tests/anon-${suffix}.png`, new Uint8Array([1, 2, 3]), {
          contentType: "image/png",
        });
      assert.notEqual(uploadError, null);
    });

    it("non-admin users cannot write any table or upload to blog-media", async () => {
      const catInsert = await readerClient.from("categories").insert({
        name: `Blocked Cat ${suffix}`,
        slug: `blocked-cat-${suffix}`,
      });
      assert.notEqual(catInsert.error, null);

      const tagInsert = await readerClient.from("tags").insert({
        name: `Blocked Tag ${suffix}`,
        slug: `blocked-tag-${suffix}`,
      });
      assert.notEqual(tagInsert.error, null);

      const artInsert = await readerClient.from("articles").insert({
        author_id: readerUserId,
        category_id: categoryId,
        title: `Blocked Article ${suffix}`,
        slug: `blocked-art-${suffix}`,
        content_json: { type: "doc", content: [] },
      });
      assert.notEqual(artInsert.error, null);

      const artTagInsert = await readerClient.from("article_tags").insert({
        article_id: publishedArticleId,
        tag_id: "00000000-0000-0000-0000-000000000000",
      });
      assert.notEqual(artTagInsert.error, null);

      const mediaInsert = await readerClient.from("media").insert({
        uploaded_by: readerUserId,
        bucket: "blog-media",
        storage_path: `tests/blocked-${suffix}.png`,
        mime_type: "image/png",
        size_bytes: 512,
      });
      assert.notEqual(mediaInsert.error, null);

      const subInsert = await readerClient
        .from("newsletter_subscribers")
        .insert({
          email: `blocked-${suffix}@example.com`,
        });
      assert.notEqual(subInsert.error, null);

      const profileInsert = await readerClient.from("profiles").insert({
        id: readerUserId,
        email: readerEmail,
        role: "admin",
      });
      assert.notEqual(profileInsert.error, null);

      const { data: readerMediaRows } = await readerClient
        .from("media")
        .select("id")
        .eq("id", mediaId);
      assert.equal(readerMediaRows?.length ?? 0, 0);

      const { error: storageUploadError } = await readerClient.storage
        .from("blog-media")
        .upload(`tests/reader-${suffix}.png`, new Uint8Array([1, 2, 3]), {
          contentType: "image/png",
        });
      assert.notEqual(storageUploadError, null);
    });

    it("users cannot change their own role to admin", async () => {
      const updateAttempt = await readerClient
        .from("profiles")
        .update({ role: "admin" })
        .eq("id", readerUserId)
        .select("id, role");

      assert.ok(
        updateAttempt.error !== null || (updateAttempt.data?.length ?? 0) === 0,
      );

      const { data: verifiedRow, error: verifyError } = await serviceClient
        .from("profiles")
        .select("role")
        .eq("id", readerUserId)
        .single();

      assert.equal(verifyError, null);
      assert.equal(verifiedRow?.role, "reader");
    });

    it("admin account passes verifyAdminAccess and reads protected rows when credentials are provided", async (t) => {
      const adminEmail = process.env.TEST_ADMIN_EMAIL?.trim();
      const adminPassword = process.env.TEST_ADMIN_PASSWORD?.trim();
      if (!adminEmail || !adminPassword) {
        t.skip("Set TEST_ADMIN_EMAIL and TEST_ADMIN_PASSWORD in .env.local to verify admin sign-in.");
        return;
      }

      const adminClient = createClient(supabaseUrl, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error: signInError } = await adminClient.auth.signInWithPassword({
        email: adminEmail,
        password: adminPassword,
      });
      assert.equal(signInError, null);

      const verification = await verifySupabaseAdmin(adminClient);
      assert.equal(verification.ok, true);

      const { data: draftCheck } = await adminClient
        .from("articles")
        .select("id")
        .eq("id", draftArticleId)
        .maybeSingle();
      assert.equal(draftCheck?.id, draftArticleId);

      const { data: mediaCheck } = await adminClient
        .from("media")
        .select("id")
        .eq("id", mediaId)
        .maybeSingle();
      assert.equal(mediaCheck?.id, mediaId);

      const { data: subCheck } = await adminClient
        .from("newsletter_subscribers")
        .select("id")
        .eq("id", subscriberId)
        .maybeSingle();
      assert.equal(subCheck?.id, subscriberId);
    });

    it("search_articles RPC (0002) returns published matches only and handles stop-words and special characters", async () => {
      const { data: searchRows, error: searchError } = await anonClient.rpc(
        "search_articles",
        {
          query_text: suffix,
          max_results: 20,
          offset_count: 0,
        },
      );

      assert.equal(searchError, null);
      const returnedIds = ((searchRows ?? []) as Array<{ id: string }>).map(
        (r) => r.id,
      );
      assert.ok(returnedIds.includes(publishedArticleId));
      assert.equal(returnedIds.includes(draftArticleId), false);
      assert.equal(returnedIds.includes(scheduledArticleId), false);

      const { data: stopWordRows, error: stopWordError } = await anonClient.rpc(
        "search_articles",
        {
          query_text: "the and or of in",
          max_results: 20,
          offset_count: 0,
        },
      );
      assert.equal(stopWordError, null);
      assert.equal((stopWordRows ?? []).length, 0);

      const { data: specialRows, error: specialError } = await anonClient.rpc(
        "search_articles",
        {
          query_text: 'C++ "AI" (foo:bar) -nope !@# $%^&*;',
          max_results: 20,
          offset_count: 0,
        },
      );
      assert.equal(specialError, null);
      assert.ok(Array.isArray(specialRows));
    });
  },
);
