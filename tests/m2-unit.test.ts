import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  verifyAdminAccess,
  type AdminVerifierDeps,
} from "../lib/auth/verify-admin.ts";
import {
  assertDevSupabaseRef,
  extractSupabaseProjectRef,
  getSupabasePublishableKey,
  getSupabaseSecretKey,
} from "../lib/supabase/env.ts";
import { parseLoginInput } from "../lib/validations/auth.ts";

describe("M2 Auth & Validation Unit Tests", () => {
  it("parseLoginInput normalizes email and accepts valid credentials", () => {
    const result = parseLoginInput({
      email: "  Admin@Example.COM ",
      password: "strong-password",
    });

    assert.equal(result.success, true);
    if (result.success) {
      assert.equal(result.data.email, "admin@example.com");
      assert.equal(result.data.password, "strong-password");
    }
  });

  it("parseLoginInput rejects invalid email or empty password", () => {
    const badEmail = parseLoginInput({
      email: "not-an-email",
      password: "secret",
    });
    assert.equal(badEmail.success, false);

    const emptyPassword = parseLoginInput({
      email: "admin@example.com",
      password: "",
    });
    assert.equal(emptyPassword.success, false);
  });

  it("verifyAdminAccess returns 401 when unauthenticated", async () => {
    const mockDeps: AdminVerifierDeps = {
      getUser: async () => ({
        data: { user: null },
        error: null,
      }),
      getProfileById: () => {
        throw new Error("profiles table should not be queried when unauthenticated");
      },
    };

    const result = await verifyAdminAccess(mockDeps);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 401);
      assert.equal(result.reason, "unauthenticated");
    }
  });

  it("verifyAdminAccess returns 403 for non-admin reader profile", async () => {
    const mockDeps: AdminVerifierDeps = {
      getUser: async () => ({
        data: { user: { id: "user-1", email: "reader@example.com" } },
        error: null,
      }),
      getProfileById: async () => ({
        data: {
          id: "user-1",
          email: "reader@example.com",
          full_name: "Reader",
          role: "reader",
        },
        error: null,
      }),
    };

    const result = await verifyAdminAccess(mockDeps);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 403);
      assert.equal(result.reason, "forbidden");
    }
  });

  it("verifyAdminAccess succeeds when user has admin role", async () => {
    const mockDeps: AdminVerifierDeps = {
      getUser: async () => ({
        data: { user: { id: "admin-1", email: "admin@example.com" } },
        error: null,
      }),
      getProfileById: async () => ({
        data: {
          id: "admin-1",
          email: "admin@example.com",
          full_name: "Patrick",
          role: "admin",
        },
        error: null,
      }),
    };

    const result = await verifyAdminAccess(mockDeps);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.profile.role, "admin");
      assert.equal(result.user.id, "admin-1");
    }
  });

  it("Supabase env helpers support publishable/anon and secret/service_role keys", () => {
    assert.equal(
      getSupabasePublishableKey({
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_123",
      }),
      "sb_publishable_123",
    );
    assert.equal(
      getSupabasePublishableKey({
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon_legacy_123",
      }),
      "anon_legacy_123",
    );
    assert.equal(
      getSupabaseSecretKey({ SUPABASE_SECRET_KEY: "sb_secret_123" }),
      "sb_secret_123",
    );
    assert.equal(
      getSupabaseSecretKey({ SUPABASE_SERVICE_ROLE_KEY: "service_legacy_123" }),
      "service_legacy_123",
    );
  });

  it("assertDevSupabaseRef refuses missing or mismatched project refs", () => {
    assert.equal(
      extractSupabaseProjectRef("https://devprojref.supabase.co"),
      "devprojref",
    );
    assert.throws(
      () => assertDevSupabaseRef("https://devprojref.supabase.co", ""),
      /DEV_SUPABASE_PROJECT_REF is not set/,
    );
    assert.throws(
      () => assertDevSupabaseRef("https://prodprojref.supabase.co", "devprojref"),
      /does not match DEV_SUPABASE_PROJECT_REF/,
    );
    assert.equal(
      assertDevSupabaseRef("https://devprojref.supabase.co", "devprojref"),
      "devprojref",
    );
  });
});
