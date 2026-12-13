import type { Metadata } from "next";
import { AdminNav } from "../../../../components/admin/AdminNav";
import { ArticleEditorForm } from "../../../../components/admin/ArticleEditorForm";
import {
  getCurrentTimestampMs,
  listCategories,
  listTags,
} from "../../../../lib/articles/service";
import { requireAdminPage } from "../../../../lib/auth/require-admin";
import { getAllowedBlogMediaPrefix } from "../../../../lib/validations/urls";

export const metadata: Metadata = {
  title: "New Article | Atrick Tech Academy Admin",
  robots: { index: false, follow: false },
};

export default async function NewArticlePage() {
  const { supabase, profile } = await requireAdminPage();
  const [categories, tags] = await Promise.all([
    listCategories(supabase),
    listTags(supabase),
  ]);
  const allowedBlogMediaPrefix = getAllowedBlogMediaPrefix();
  const initialNowMs = getCurrentTimestampMs();

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <AdminNav active="articles" userEmail={profile.email} />
        <h1 className="text-2xl font-bold text-slate-900">New Article</h1>
        <ArticleEditorForm
          mode="create"
          categories={categories}
          tags={tags}
          initialTagIds={[]}
          allowedBlogMediaPrefix={allowedBlogMediaPrefix}
          initialNowMs={initialNowMs}
        />
      </div>
    </main>
  );
}
