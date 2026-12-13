-- ============================================================================
-- 0001_v1_blog_schema.sql
-- Version 1 Blog & Admin Schema (7 tables, constraints, indexes, RLS, storage)
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Shared updated_at trigger function
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. profiles
-- ----------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text,
  avatar_url text,
  role text NOT NULL DEFAULT 'reader' CHECK (role IN ('reader', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. categories
-- ----------------------------------------------------------------------------
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (char_length(trim(name)) > 0),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. tags
-- ----------------------------------------------------------------------------
CREATE TABLE public.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (char_length(trim(name)) > 0),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 4. articles (content_json is the single source of truth)
-- ----------------------------------------------------------------------------
CREATE TABLE public.articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(trim(title)) > 0),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  excerpt text,
  content_json jsonb NOT NULL DEFAULT '{"type":"doc","content":[]}'::jsonb,
  cover_image_url text,
  cover_image_alt text,
  featured boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  seo_title text,
  seo_description text,
  canonical_url text,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT articles_published_requires_timestamp
    CHECK (status <> 'published' OR published_at IS NOT NULL)
);

CREATE TRIGGER set_articles_updated_at
  BEFORE UPDATE ON public.articles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_articles_status_published_at
  ON public.articles (status, published_at DESC);

CREATE INDEX idx_articles_category_status_published_at
  ON public.articles (category_id, status, published_at DESC);

CREATE INDEX idx_articles_featured_published
  ON public.articles (featured, published_at DESC)
  WHERE status = 'published';

CREATE INDEX idx_articles_author_id
  ON public.articles (author_id);

CREATE INDEX idx_articles_search_tsv
  ON public.articles
  USING GIN (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(excerpt, '')));

-- ----------------------------------------------------------------------------
-- 5. article_tags
-- ----------------------------------------------------------------------------
CREATE TABLE public.article_tags (
  article_id uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  PRIMARY KEY (article_id, tag_id)
);

CREATE INDEX idx_article_tags_tag_id
  ON public.article_tags (tag_id);

-- ----------------------------------------------------------------------------
-- 6. media (admin-only metadata for uploads capped at ~4 MB)
-- ----------------------------------------------------------------------------
CREATE TABLE public.media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  bucket text NOT NULL,
  storage_path text NOT NULL UNIQUE,
  public_url text,
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 4194304),
  alt_text text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_media_uploaded_by_created
  ON public.media (uploaded_by, created_at DESC);

-- ----------------------------------------------------------------------------
-- 7. newsletter_subscribers
-- ----------------------------------------------------------------------------
CREATE TABLE public.newsletter_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(trim(email))),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unsubscribed')),
  source text NOT NULL DEFAULT 'blog',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_newsletter_subscribers_status_created
  ON public.newsletter_subscribers (status, created_at DESC);

-- ----------------------------------------------------------------------------
-- Admin helper & auth.users profile trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (select auth.uid())
      AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- Automatically create a 'reader' profile row when an auth.users row is created.
-- Role is hardcoded to 'reader' regardless of user metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    lower(trim(NEW.email)),
    NULLIF(trim(coalesce(NEW.raw_user_meta_data ->> 'full_name', '')), ''),
    'reader'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Defense-in-depth: block non-admin role changes even if a self-update policy
-- is ever introduced later.
CREATE OR REPLACE FUNCTION public.prevent_non_admin_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF (select auth.uid()) IS NOT NULL AND NOT (select public.is_admin()) THEN
      RAISE EXCEPTION 'Forbidden: users cannot modify their own role'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_non_admin_role_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER enforce_profile_role_immutability
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_non_admin_role_change();

-- ----------------------------------------------------------------------------
-- Enable Row Level Security on all 7 tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.article_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

-- profiles policies
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles FOR SELECT
  USING ((select auth.uid()) = id OR (select public.is_admin()));

CREATE POLICY "profiles_insert_admin_only"
  ON public.profiles FOR INSERT
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "profiles_update_admin_only"
  ON public.profiles FOR UPDATE
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "profiles_delete_admin_only"
  ON public.profiles FOR DELETE
  USING ((select public.is_admin()));

-- categories policies
CREATE POLICY "categories_select_public"
  ON public.categories FOR SELECT
  USING (true);

CREATE POLICY "categories_insert_admin_only"
  ON public.categories FOR INSERT
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "categories_update_admin_only"
  ON public.categories FOR UPDATE
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "categories_delete_admin_only"
  ON public.categories FOR DELETE
  USING ((select public.is_admin()));

-- tags policies
CREATE POLICY "tags_select_public"
  ON public.tags FOR SELECT
  USING (true);

CREATE POLICY "tags_insert_admin_only"
  ON public.tags FOR INSERT
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "tags_update_admin_only"
  ON public.tags FOR UPDATE
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "tags_delete_admin_only"
  ON public.tags FOR DELETE
  USING ((select public.is_admin()));

-- articles policies
CREATE POLICY "articles_select_published_or_admin"
  ON public.articles FOR SELECT
  USING (
    (status = 'published' AND published_at IS NOT NULL AND published_at <= now())
    OR (select public.is_admin())
  );

CREATE POLICY "articles_insert_admin_only"
  ON public.articles FOR INSERT
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "articles_update_admin_only"
  ON public.articles FOR UPDATE
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "articles_delete_admin_only"
  ON public.articles FOR DELETE
  USING ((select public.is_admin()));

-- article_tags policies
CREATE POLICY "article_tags_select_published_or_admin"
  ON public.article_tags FOR SELECT
  USING (
    (select public.is_admin())
    OR EXISTS (
      SELECT 1
      FROM public.articles a
      WHERE a.id = article_id
        AND a.status = 'published'
        AND a.published_at IS NOT NULL
        AND a.published_at <= now()
    )
  );

CREATE POLICY "article_tags_insert_admin_only"
  ON public.article_tags FOR INSERT
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "article_tags_update_admin_only"
  ON public.article_tags FOR UPDATE
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "article_tags_delete_admin_only"
  ON public.article_tags FOR DELETE
  USING ((select public.is_admin()));

-- media policies (strictly admin-only)
CREATE POLICY "media_select_admin_only"
  ON public.media FOR SELECT
  USING ((select public.is_admin()));

CREATE POLICY "media_insert_admin_only"
  ON public.media FOR INSERT
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "media_update_admin_only"
  ON public.media FOR UPDATE
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "media_delete_admin_only"
  ON public.media FOR DELETE
  USING ((select public.is_admin()));

-- newsletter_subscribers policies (strictly admin-only; public inserts go via server route)
CREATE POLICY "newsletter_subscribers_select_admin_only"
  ON public.newsletter_subscribers FOR SELECT
  USING ((select public.is_admin()));

CREATE POLICY "newsletter_subscribers_insert_admin_only"
  ON public.newsletter_subscribers FOR INSERT
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "newsletter_subscribers_update_admin_only"
  ON public.newsletter_subscribers FOR UPDATE
  USING ((select public.is_admin()))
  WITH CHECK ((select public.is_admin()));

CREATE POLICY "newsletter_subscribers_delete_admin_only"
  ON public.newsletter_subscribers FOR DELETE
  USING ((select public.is_admin()));

-- ----------------------------------------------------------------------------
-- Storage bucket (blog-media) & storage.objects policies (admin-only RLS)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'blog-media',
  'blog-media',
  true,
  4194304,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "blog_media_admin_select"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'blog-media' AND (select public.is_admin()));

CREATE POLICY "blog_media_admin_insert"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'blog-media' AND (select public.is_admin()));

CREATE POLICY "blog_media_admin_update"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'blog-media' AND (select public.is_admin()))
  WITH CHECK (bucket_id = 'blog-media' AND (select public.is_admin()));

CREATE POLICY "blog_media_admin_delete"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'blog-media' AND (select public.is_admin()));

-- ----------------------------------------------------------------------------
-- Seed the 3 V1 categories
-- ----------------------------------------------------------------------------
INSERT INTO public.categories (name, slug, description)
VALUES
  (
    'AI and Technology',
    'ai-and-technology',
    'Practical guides, tools, and developments across artificial intelligence and modern software.'
  ),
  (
    'Career and Education',
    'career-and-education',
    'Learning paths, portfolios, and career growth strategies for aspiring tech and AI builders.'
  ),
  (
    'Gadgets and Hardware',
    'gadgets-and-hardware',
    'Laptops, smartphones, accessories, and creator hardware reviews and recommendations.'
  )
ON CONFLICT (slug) DO NOTHING;

COMMIT;
