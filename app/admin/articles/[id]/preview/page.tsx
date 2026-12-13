import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TipTapRenderer } from "../../../../../components/blog/TipTapRenderer";
import { getAdminArticleById } from "../../../../../lib/articles/service";
import { requireAdminPage } from "../../../../../lib/auth/require-admin";
import { getArticleVisibilityState } from "../../../../../lib/validations/article";
import { isAllowedBlogMediaUrl } from "../../../../../lib/validations/urls";

export const metadata: Metadata = {
  title: "Article Preview | Atrick Tech Academy Admin",
  robots: { index: false, follow: false },
};

export default async function AdminArticlePreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase } = await requireAdminPage();
  const article = await getAdminArticleById(supabase, id);

  if (!article) {
    notFound();
  }

  const visibility = getArticleVisibilityState(
    article.status,
    article.published_at,
  );
  const hasValidCover =
    Boolean(article.cover_image_url) &&
    isAllowedBlogMediaUrl(article.cover_image_url!);

  return (
    <main className="min-h-screen bg-white">
      <div className="border-b border-amber-200 bg-amber-50 px-4 py-3">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 text-sm">
          <div className="text-amber-900">
            <span className="font-semibold">Admin Preview</span> · Status:{" "}
            <span className="font-medium capitalize">{visibility}</span>
            {visibility === "scheduled" && article.published_at
              ? ` (${new Date(article.published_at).toLocaleString()})`
              : ""}
          </div>
          <Link
            href={`/admin/articles/${article.id}`}
            className="rounded-md border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            ← Back to Editor
          </Link>
        </div>
      </div>

      <article className="mx-auto max-w-3xl px-4 py-10">
        <header className="mb-8 space-y-4">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            {article.title}
          </h1>
          {article.excerpt ? (
            <p className="text-lg leading-7 text-slate-600">
              {article.excerpt}
            </p>
          ) : null}
          {hasValidCover && article.cover_image_url ? (
            <figure className="pt-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={article.cover_image_url}
                alt={article.cover_image_alt ?? ""}
                className="max-h-[440px] w-full rounded-2xl border border-slate-200 object-cover"
              />
            </figure>
          ) : null}
        </header>

        <TipTapRenderer content={article.content_json} />
      </article>
    </main>
  );
}
