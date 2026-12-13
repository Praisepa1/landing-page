import { z } from "zod";
import { validateTipTapContent, type TipTapDocument } from "./tiptap.ts";
import { isAllowedBlogMediaUrl, isAllowedCanonicalUrl } from "./urls.ts";

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const EXCERPT_MAX_CHARS = 300;
export const SEO_TITLE_MAX_CHARS = 70;
export const SEO_DESCRIPTION_MAX_CHARS = 160;

export const RESERVED_ARTICLE_SLUGS = new Set<string>([
  "search",
  "category",
  "tag",
  "tags",
  "rss",
  "feed",
  "page",
  "admin",
  "api",
]);

export function isReservedArticleSlug(slug: string): boolean {
  return RESERVED_ARTICLE_SLUGS.has(slug.trim().toLowerCase());
}

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function emptyToNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export const articleStatusSchema = z.enum(["draft", "published"]);

export const adminStatusFilterSchema = z.enum([
  "all",
  "draft",
  "scheduled",
  "published",
]);

export type AdminStatusFilter = z.infer<typeof adminStatusFilterSchema>;

export const adminArticlesQuerySchema = z.object({
  status: adminStatusFilterSchema.catch("all"),
  page: z.coerce.number().int().min(1).catch(1),
});

export function parseAdminArticlesQuery(params: {
  status?: unknown;
  page?: unknown;
}) {
  return adminArticlesQuerySchema.parse(params);
}

export type ArticleVisibilityState = "draft" | "scheduled" | "published";

export function getArticleVisibilityState(
  status: string,
  publishedAt: string | null,
  now: Date = new Date(),
): ArticleVisibilityState {
  if (status !== "published" || !publishedAt) {
    return "draft";
  }
  const publishedMs = Date.parse(publishedAt);
  if (Number.isNaN(publishedMs)) {
    return "draft";
  }
  return publishedMs > now.getTime() ? "scheduled" : "published";
}

export const uuidSchema = z.uuid("Invalid identifier.");

export function createArticleInputSchema(options?: { supabaseUrl?: string }) {
  return z.object({
    title: z
      .string()
      .trim()
      .min(1, "Title is required.")
      .max(200, "Title must be 200 characters or fewer."),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        SLUG_REGEX,
        "Slug must use lowercase letters, numbers, and hyphens only.",
      )
      .max(160, "Slug must be 160 characters or fewer.")
      .refine(
        (slug) => !isReservedArticleSlug(slug),
        "This slug is reserved and cannot be used for an article.",
      ),
    category_id: uuidSchema,
    excerpt: z.preprocess(
      emptyToNull,
      z
        .string()
        .max(
          EXCERPT_MAX_CHARS,
          `Excerpt must be ${EXCERPT_MAX_CHARS} characters or fewer.`,
        )
        .nullable(),
    ),
    content_json: z.unknown(),
    cover_image_url: z.preprocess(
      emptyToNull,
      z
        .string()
        .refine(
          (url) => isAllowedBlogMediaUrl(url, options?.supabaseUrl),
          "Cover image URL must use this project's /storage/v1/object/public/blog-media/ prefix.",
        )
        .nullable(),
    ),
    cover_image_alt: z.preprocess(
      emptyToNull,
      z
        .string()
        .max(300, "Cover image alt text must be 300 characters or fewer.")
        .nullable(),
    ),
    featured: z.boolean().default(false),
    status: articleStatusSchema.default("draft"),
    seo_title: z.preprocess(
      emptyToNull,
      z
        .string()
        .max(
          SEO_TITLE_MAX_CHARS,
          `SEO title must be ${SEO_TITLE_MAX_CHARS} characters or fewer.`,
        )
        .nullable(),
    ),
    seo_description: z.preprocess(
      emptyToNull,
      z
        .string()
        .max(
          SEO_DESCRIPTION_MAX_CHARS,
          `SEO description must be ${SEO_DESCRIPTION_MAX_CHARS} characters or fewer.`,
        )
        .nullable(),
    ),
    canonical_url: z.preprocess(
      emptyToNull,
      z
        .string()
        .refine(
          (url) => isAllowedCanonicalUrl(url),
          "Canonical URL must be a valid http or https URL.",
        )
        .nullable(),
    ),
    published_at: z.preprocess(
      emptyToNull,
      z.iso
        .datetime({ offset: true, message: "Invalid publish date." })
        .nullable(),
    ),
    tag_ids: z
      .array(uuidSchema)
      .max(20, "Select at most 20 tags.")
      .optional()
      .default([])
      .transform((ids) => Array.from(new Set(ids))),
  });
}

export interface ValidatedArticleInput {
  title: string;
  slug: string;
  category_id: string;
  excerpt: string | null;
  content_json: TipTapDocument;
  cover_image_url: string | null;
  cover_image_alt: string | null;
  featured: boolean;
  status: "draft" | "published";
  seo_title: string | null;
  seo_description: string | null;
  canonical_url: string | null;
  published_at: string | null;
  tag_ids: string[];
}

export type ParseArticleResult =
  | { success: true; data: ValidatedArticleInput }
  | {
      success: false;
      error: string;
      fieldErrors?: Record<string, string>;
    };

export function parseArticleInput(
  rawInput: unknown,
  options?: { supabaseUrl?: string },
): ParseArticleResult {
  const schema = createArticleInputSchema(options);
  const parsed = schema.safeParse(rawInput);

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    const first = parsed.error.issues[0];
    return {
      success: false,
      error: first?.message ?? "Please fix the highlighted fields.",
      fieldErrors,
    };
  }

  const contentValidation = validateTipTapContent(parsed.data.content_json, {
    supabaseUrl: options?.supabaseUrl,
  });

  if (!contentValidation.success) {
    return {
      success: false,
      error: contentValidation.error,
      fieldErrors: { content_json: contentValidation.error },
    };
  }

  return {
    success: true,
    data: {
      ...parsed.data,
      content_json: contentValidation.data,
    },
  };
}
