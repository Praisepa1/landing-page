import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminNav } from "../../../../components/admin/AdminNav";
import { ArticleEditorForm } from "../../../../components/admin/ArticleEditorForm";
import {
  getAdminArticleById,
  getAdminArticleTagIds,
  getCurrentTimestampMs,
  listCategories,
  listTags,
} from "../../../../lib/articles/service";
import { requireAdminPage } from "../../../../lib/auth/require-admin";
import { getAllowedBlogMediaPrefix } from "../../../../lib/validations/urls";

export const metadata: Metadata = {
  title: "Edit Article | Atrick Tech Academy Admin",
  robots: { index: false, follow: false },
};

export default async function EditArticlePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, profile } = await requireAdminPage();

  const [article, categories, tags, initialTagIds] = await Promise.all([
    getAdminArticleById(supabase, id),
    listCategories(supabase),
    listTags(supabase),
    getAdminArticleTagIds(supabase, id),
  ]);

  if (!article) {
    notFound();
  }

  const allowedBlogMediaPrefix = getAllowedBlogMediaPrefix();
  const initialNowMs = getCurrentTimestampMs();

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <AdminNav active="articles" userEmail={profile.email} />
        <h1 className="text-2xl font-bold text-slate-900">Edit Article</h1>
        <ArticleEditorForm
          mode="edit"
          article={article}
          categories={categories}
          tags={tags}
          initialTagIds={initialTagIds}
          allowedBlogMediaPrefix={allowedBlogMediaPrefix}
          initialNowMs={initialNowMs}
        />
      </div>
    </main>
  );
}
