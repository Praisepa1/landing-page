"use client";

import type { JSONContent } from "@tiptap/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  createArticleAction,
  deleteArticleAction,
  publishArticleAction,
  unpublishArticleAction,
  updateArticleAction,
} from "../../app/admin/articles/actions";
import type {
  ArticleRecord,
  CategoryRecord,
  TagRecord,
} from "../../lib/articles/service";
import type { MediaRecord } from "../../lib/media/upload";
import {
  EXCERPT_MAX_CHARS,
  SEO_DESCRIPTION_MAX_CHARS,
  SEO_TITLE_MAX_CHARS,
  getArticleVisibilityState,
  slugify,
} from "../../lib/validations/article";
import { MediaPickerModal } from "./MediaPickerModal";
import { TipTapEditor } from "./TipTapEditor";

interface ArticleEditorFormProps {
  mode: "create" | "edit";
  categories: CategoryRecord[];
  tags: TagRecord[];
  initialTagIds: string[];
  article?: ArticleRecord;
  allowedBlogMediaPrefix: string | null;
  initialNowMs: number;
}

const DEFAULT_CONTENT: JSONContent = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

function toLocalDateTimeInput(isoString: string | null | undefined): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toIsoFromLocalDateTime(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export function ArticleEditorForm({
  mode,
  categories,
  tags,
  initialTagIds,
  article,
  allowedBlogMediaPrefix,
  initialNowMs,
}: ArticleEditorFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [title, setTitle] = useState(article?.title ?? "");
  const [slug, setSlug] = useState(article?.slug ?? "");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(
    Boolean(article?.slug),
  );
  const [categoryId, setCategoryId] = useState(
    article?.category_id ?? categories[0]?.id ?? "",
  );
  const [tagIds, setTagIds] = useState<string[]>(initialTagIds);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [excerpt, setExcerpt] = useState(article?.excerpt ?? "");
  const [contentJson, setContentJson] = useState<JSONContent>(
    (article?.content_json as JSONContent | undefined) ?? DEFAULT_CONTENT,
  );
  const [coverImageUrl, setCoverImageUrl] = useState(
    article?.cover_image_url ?? "",
  );
  const [coverImageAlt, setCoverImageAlt] = useState(
    article?.cover_image_alt ?? "",
  );
  const [featured, setFeatured] = useState(article?.featured ?? false);
  const [seoTitle, setSeoTitle] = useState(article?.seo_title ?? "");
  const [seoDescription, setSeoDescription] = useState(
    article?.seo_description ?? "",
  );
  const [canonicalUrl, setCanonicalUrl] = useState(
    article?.canonical_url ?? "",
  );
  const [publishedAtLocal, setPublishedAtLocal] = useState(() =>
    toLocalDateTimeInput(article?.published_at),
  );
  const [referenceNowMs, setReferenceNowMs] = useState(initialNowMs);

  const [isDirty, setIsDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const isCurrentlyPublished = article?.status === "published";
  const isFutureSchedule = Boolean(
    publishedAtLocal.trim() && Date.parse(publishedAtLocal) > referenceNowMs,
  );
  const visibility = article
    ? getArticleVisibilityState(article.status, article.published_at)
    : "draft";

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    setIsDirty(true);
    if (!isCurrentlyPublished && !slugManuallyEdited) {
      setSlug(slugify(nextTitle));
    }
  }

  function buildPayload(
    targetStatus: "draft" | "published",
    overridePublishedAt?: string | null,
  ) {
    const resolvedPublishedAt =
      overridePublishedAt !== undefined
        ? overridePublishedAt
        : toIsoFromLocalDateTime(publishedAtLocal);

    return {
      title,
      slug,
      category_id: categoryId,
      tag_ids: tagIds,
      excerpt,
      content_json: JSON.parse(JSON.stringify(contentJson)) as JSONContent,
      cover_image_url: coverImageUrl,
      cover_image_alt: coverImageAlt,
      featured,
      status: targetStatus,
      seo_title: seoTitle,
      seo_description: seoDescription,
      canonical_url: canonicalUrl,
      published_at: resolvedPublishedAt,
    };
  }

  function toggleTag(id: string) {
    setTagIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    setIsDirty(true);
  }

  function handleSelectCoverMedia(media: MediaRecord) {
    if (!media.public_url) return;
    setCoverImageUrl(media.public_url);
    if (media.alt_text && !coverImageAlt.trim()) {
      setCoverImageAlt(media.alt_text);
    }
    setIsDirty(true);
  }

  function handleSave(targetStatus: "draft" | "published", publishNow = false) {
    setFormError(null);
    setFieldErrors({});
    setNotice(null);

    const overridePublishedAt = publishNow
      ? new Date().toISOString()
      : undefined;
    const payload = buildPayload(targetStatus, overridePublishedAt);

    startTransition(async () => {
      const result =
        mode === "create"
          ? await createArticleAction(payload)
          : await updateArticleAction(article!.id, payload);

      if (!result.ok) {
        setFormError(result.error ?? "Could not save article.");
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }

      setIsDirty(false);
      if (mode === "create" && result.data?.id) {
        router.push(`/admin/articles/${result.data.id}`);
        router.refresh();
        return;
      }

      setNotice(
        targetStatus === "published"
          ? "Article saved and published."
          : "Draft saved.",
      );
      router.refresh();
    });
  }

  function handleQuickPublish() {
    if (!article) return;
    setFormError(null);
    setFieldErrors({});
    setNotice(null);

    const scheduledIso = toIsoFromLocalDateTime(publishedAtLocal);
    startTransition(async () => {
      const saveFirst = await updateArticleAction(
        article.id,
        buildPayload("draft", scheduledIso),
      );
      if (!saveFirst.ok) {
        setFormError(saveFirst.error ?? "Could not save before publishing.");
        setFieldErrors(saveFirst.fieldErrors ?? {});
        return;
      }

      const pubRes = await publishArticleAction(
        article.id,
        scheduledIso ?? new Date().toISOString(),
      );
      if (!pubRes.ok) {
        setFormError(pubRes.error ?? "Could not publish article.");
        return;
      }

      setIsDirty(false);
      setNotice(
        scheduledIso && Date.parse(scheduledIso) > Date.now()
          ? "Article scheduled."
          : "Article published.",
      );
      router.refresh();
    });
  }

  function handleUnpublish() {
    if (!article) return;
    setFormError(null);
    setNotice(null);

    startTransition(async () => {
      const res = await unpublishArticleAction(article.id);
      if (!res.ok) {
        setFormError(res.error ?? "Could not unpublish article.");
        return;
      }
      setIsDirty(false);
      setNotice("Article moved back to draft.");
      router.refresh();
    });
  }

  function handleDelete() {
    if (!article) return;
    if (
      !window.confirm(
        `Delete "${article.title}" permanently? This cannot be undone.`,
      )
    ) {
      return;
    }

    setFormError(null);
    startTransition(async () => {
      const res = await deleteArticleAction(article.id);
      if (!res.ok) {
        setFormError(res.error ?? "Could not delete article.");
        return;
      }
      setIsDirty(false);
      router.push("/admin");
      router.refresh();
    });
  }

  function confirmNavigate(event: React.MouseEvent<HTMLAnchorElement>) {
    if (
      isDirty &&
      !window.confirm("You have unsaved changes. Leave this page anyway?")
    ) {
      event.preventDefault();
    }
  }

  const scheduledDateLabel =
    visibility === "scheduled" && article?.published_at
      ? new Date(article.published_at).toLocaleString()
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/admin"
            onClick={confirmNavigate}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            ← Articles
          </Link>
          {mode === "edit" && article ? (
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                visibility === "published"
                  ? "bg-emerald-100 text-emerald-800"
                  : visibility === "scheduled"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-200 text-slate-700"
              }`}
            >
              {visibility === "scheduled"
                ? `Scheduled (${scheduledDateLabel})`
                : visibility === "published"
                  ? "Published"
                  : "Draft"}
            </span>
          ) : (
            <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700">
              New Draft
            </span>
          )}
          {isDirty ? (
            <span className="text-xs font-medium text-amber-700">
              Unsaved changes
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === "edit" && article ? (
            <Link
              href={`/admin/articles/${article.id}/preview`}
              onClick={confirmNavigate}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Preview
            </Link>
          ) : null}

          <button
            type="button"
            disabled={isPending}
            onClick={() =>
              handleSave(isCurrentlyPublished ? "published" : "draft")
            }
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            {isPending
              ? "Saving..."
              : isCurrentlyPublished
                ? "Save Changes"
                : "Save Draft"}
          </button>

          {!isCurrentlyPublished ? (
            mode === "create" ? (
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  handleSave("published", !publishedAtLocal.trim())
                }
                className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {publishedAtLocal.trim() ? "Save & Schedule" : "Publish Now"}
              </button>
            ) : (
              <button
                type="button"
                disabled={isPending}
                onClick={handleQuickPublish}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {isFutureSchedule ? "Schedule" : "Publish"}
              </button>
            )
          ) : (
            <button
              type="button"
              disabled={isPending}
              onClick={handleUnpublish}
              className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
            >
              Unpublish
            </button>
          )}

          {mode === "edit" && article ? (
            <button
              type="button"
              disabled={isPending}
              onClick={handleDelete}
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
            >
              Delete
            </button>
          ) : null}
        </div>
      </div>

      {formError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {formError}
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {notice}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <label
                htmlFor="title"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Title
              </label>
              <input
                id="title"
                type="text"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                maxLength={200}
                required
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
                placeholder="How AI Engineering Is Changing Product Teams"
              />
              {fieldErrors.title ? (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.title}</p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="slug"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                URL Slug
              </label>
              <input
                id="slug"
                type="text"
                value={slug}
                readOnly={isCurrentlyPublished}
                onChange={(e) => {
                  setSlugManuallyEdited(true);
                  setSlug(e.target.value);
                  setIsDirty(true);
                }}
                maxLength={160}
                required
                className={`w-full rounded-lg border px-3.5 py-2 text-sm ${
                  isCurrentlyPublished
                    ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-500"
                    : "border-slate-300 bg-white text-slate-900"
                }`}
                placeholder="how-ai-engineering-is-changing-product-teams"
              />
              {isCurrentlyPublished ? (
                <p className="mt-1 text-xs text-slate-500">
                  Slug is locked while this article is published to protect live
                  URLs. Unpublish first to edit it.
                </p>
              ) : article?.published_at ? (
                <p className="mt-1 text-xs text-amber-700">
                  Warning: this article was previously published. Changing the
                  slug will alter its public URL when republished.
                </p>
              ) : null}
              {fieldErrors.slug ? (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.slug}</p>
              ) : null}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="excerpt"
                  className="block text-sm font-medium text-slate-700"
                >
                  Excerpt
                </label>
                <span className="text-xs text-slate-500">
                  {excerpt.length}/{EXCERPT_MAX_CHARS}
                </span>
              </div>
              <textarea
                id="excerpt"
                rows={3}
                value={excerpt}
                maxLength={EXCERPT_MAX_CHARS}
                onChange={(e) => {
                  setExcerpt(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
                placeholder="Concise summary for article cards and RSS feeds..."
              />
              {fieldErrors.excerpt ? (
                <p className="mt-1 text-xs text-red-600">
                  {fieldErrors.excerpt}
                </p>
              ) : null}
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Article Body
              </label>
              <TipTapEditor
                initialContent={contentJson}
                onChange={(nextContent) => {
                  setContentJson(nextContent);
                  setIsDirty(true);
                }}
              />
              {fieldErrors.content_json ? (
                <p className="mt-1.5 text-xs text-red-600">
                  {fieldErrors.content_json}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="space-y-5">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold tracking-wide text-slate-900 uppercase">
              Publishing &amp; Category
            </h2>

            <div>
              <label
                htmlFor="category_id"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Category
              </label>
              <select
                id="category_id"
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {fieldErrors.category_id ? (
                <p className="mt-1 text-xs text-red-600">
                  {fieldErrors.category_id}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="published_at"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Publish / Schedule Date (optional)
              </label>
              <input
                id="published_at"
                type="datetime-local"
                value={publishedAtLocal}
                onChange={(e) => {
                  setPublishedAtLocal(e.target.value);
                  setReferenceNowMs(Date.now());
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <p className="mt-1 text-xs text-slate-500">
                Leave blank to publish immediately, or choose a future date to
                schedule.
              </p>
              {fieldErrors.published_at ? (
                <p className="mt-1 text-xs text-red-600">
                  {fieldErrors.published_at}
                </p>
              ) : null}
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => {
                  setFeatured(e.target.checked);
                  setIsDirty(true);
                }}
                className="h-4 w-4 rounded border-slate-300 text-emerald-700"
              />
              Featured article
            </label>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="block text-sm font-medium text-slate-700">
                  Tags
                </span>
                <Link
                  href="/admin/taxonomy"
                  onClick={confirmNavigate}
                  className="text-xs font-medium text-emerald-700 hover:underline"
                >
                  Manage tags
                </Link>
              </div>
              {tags.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No tags created yet.
                </p>
              ) : (
                <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-lg border border-slate-200 p-2.5">
                  {tags.map((tag) => {
                    const checked = tagIds.includes(tag.id);
                    return (
                      <label
                        key={tag.id}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                          checked
                            ? "border-emerald-700 bg-emerald-50 text-emerald-800"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTag(tag.id)}
                          className="sr-only"
                        />
                        {tag.name}
                      </label>
                    );
                  })}
                </div>
              )}
              {fieldErrors.tag_ids ? (
                <p className="mt-1 text-xs text-red-600">
                  {fieldErrors.tag_ids}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-wide text-slate-900 uppercase">
                Cover Image
              </h2>
              <button
                type="button"
                onClick={() => setCoverPickerOpen(true)}
                className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Choose / Upload
              </button>
            </div>

            {coverImageUrl ? (
              <div className="space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={coverImageUrl}
                  alt={coverImageAlt || ""}
                  className="h-36 w-full rounded-lg border border-slate-200 bg-slate-50 object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setCoverImageUrl("");
                    setIsDirty(true);
                  }}
                  className="text-xs font-medium text-red-600 hover:underline"
                >
                  Remove cover image
                </button>
              </div>
            ) : null}

            <div>
              <label
                htmlFor="cover_image_url"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Cover Image URL
              </label>
              <input
                id="cover_image_url"
                type="url"
                value={coverImageUrl}
                onChange={(e) => {
                  setCoverImageUrl(e.target.value);
                  setIsDirty(true);
                }}
                placeholder={
                  allowedBlogMediaPrefix
                    ? `${allowedBlogMediaPrefix}cover.webp`
                    : "https://<ref>.supabase.co/storage/v1/object/public/blog-media/..."
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <p className="mt-1 text-xs text-slate-500">
                Use the picker above or paste a URL with this project&apos;s{" "}
                <code>/storage/v1/object/public/blog-media/</code> prefix.
              </p>
              {fieldErrors.cover_image_url ? (
                <p className="mt-1 text-xs text-red-600">
                  {fieldErrors.cover_image_url}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="cover_image_alt"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Cover Image Alt Text
              </label>
              <input
                id="cover_image_alt"
                type="text"
                maxLength={300}
                value={coverImageAlt}
                onChange={(e) => {
                  setCoverImageAlt(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="Descriptive alt text for accessibility"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              {fieldErrors.cover_image_alt ? (
                <p className="mt-1 text-xs text-red-600">
                  {fieldErrors.cover_image_alt}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold tracking-wide text-slate-900 uppercase">
              SEO Metadata
            </h2>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="seo_title"
                  className="block text-sm font-medium text-slate-700"
                >
                  SEO Title
                </label>
                <span className="text-xs text-slate-500">
                  {seoTitle.length}/{SEO_TITLE_MAX_CHARS}
                </span>
              </div>
              <input
                id="seo_title"
                type="text"
                maxLength={SEO_TITLE_MAX_CHARS}
                value={seoTitle}
                onChange={(e) => {
                  setSeoTitle(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              {fieldErrors.seo_title ? (
                <p className="mt-1 text-xs text-red-600">
                  {fieldErrors.seo_title}
                </p>
              ) : null}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="seo_description"
                  className="block text-sm font-medium text-slate-700"
                >
                  SEO Description
                </label>
                <span className="text-xs text-slate-500">
                  {seoDescription.length}/{SEO_DESCRIPTION_MAX_CHARS}
                </span>
              </div>
              <textarea
                id="seo_description"
                rows={3}
                maxLength={SEO_DESCRIPTION_MAX_CHARS}
                value={seoDescription}
                onChange={(e) => {
                  setSeoDescription(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              {fieldErrors.seo_description ? (
                <p className="mt-1 text-xs text-red-600">
                  {fieldErrors.seo_description}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="canonical_url"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Canonical URL (optional)
              </label>
              <input
                id="canonical_url"
                type="url"
                value={canonicalUrl}
                onChange={(e) => {
                  setCanonicalUrl(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="https://www.atrick-tech-academy.com/blog/..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              {fieldErrors.canonical_url ? (
                <p className="mt-1 text-xs text-red-600">
                  {fieldErrors.canonical_url}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <MediaPickerModal
        open={coverPickerOpen}
        onClose={() => setCoverPickerOpen(false)}
        onSelect={handleSelectCoverMedia}
        title="Choose Cover Image"
      />
    </div>
  );
}
