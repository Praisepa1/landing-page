BEGIN;

CREATE OR REPLACE FUNCTION public.search_articles(
  query_text text,
  max_results integer DEFAULT 20,
  offset_count integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  category_id uuid,
  title text,
  slug text,
  excerpt text,
  cover_image_url text,
  cover_image_alt text,
  featured boolean,
  published_at timestamptz,
  updated_at timestamptz,
  category_name text,
  category_slug text,
  rank real,
  total_count bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH cleaned AS (
    SELECT
      left(trim(coalesce(query_text, '')), 200) AS q,
      least(greatest(coalesce(max_results, 20), 1), 50) AS lim,
      greatest(coalesce(offset_count, 0), 0) AS off
  ),
  parsed AS (
    SELECT
      c.q,
      c.lim,
      c.off,
      CASE
        WHEN c.q = '' THEN NULL::tsquery
        ELSE websearch_to_tsquery('english', c.q)
      END AS tsq
    FROM cleaned c
  ),
  matched AS (
    SELECT
      a.id,
      a.category_id,
      a.title,
      a.slug,
      a.excerpt,
      a.cover_image_url,
      a.cover_image_alt,
      a.featured,
      a.published_at,
      a.updated_at,
      cat.name AS category_name,
      cat.slug AS category_slug,
      ts_rank(
        to_tsvector('english', coalesce(a.title, '') || ' ' || coalesce(a.excerpt, '')),
        p.tsq
      )::real AS rank
    FROM public.articles a
    INNER JOIN public.categories cat ON cat.id = a.category_id
    CROSS JOIN parsed p
    WHERE p.tsq IS NOT NULL
      AND a.status = 'published'
      AND a.published_at IS NOT NULL
      AND a.published_at <= now()
      AND to_tsvector('english', coalesce(a.title, '') || ' ' || coalesce(a.excerpt, '')) @@ p.tsq
  )
  SELECT
    m.id,
    m.category_id,
    m.title,
    m.slug,
    m.excerpt,
    m.cover_image_url,
    m.cover_image_alt,
    m.featured,
    m.published_at,
    m.updated_at,
    m.category_name,
    m.category_slug,
    m.rank,
    count(*) OVER () AS total_count
  FROM matched m
  ORDER BY m.rank DESC, m.published_at DESC
  LIMIT (SELECT lim FROM cleaned)
  OFFSET (SELECT off FROM cleaned);
$$;

REVOKE ALL ON FUNCTION public.search_articles(text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_articles(text, integer, integer) TO anon, authenticated;

COMMIT;
