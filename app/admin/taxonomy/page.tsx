import type { Metadata } from "next";
import { AdminNav } from "../../../components/admin/AdminNav";
import { TaxonomyManager } from "../../../components/admin/TaxonomyManager";
import { requireAdminPage } from "../../../lib/auth/require-admin";
import {
  listCategoriesWithCounts,
  listTagsWithCounts,
} from "../../../lib/taxonomy/service";

export const metadata: Metadata = {
  title: "Taxonomy | Atrick Tech Academy Admin",
  robots: { index: false, follow: false },
};

export default async function AdminTaxonomyPage() {
  const { supabase, profile } = await requireAdminPage();
  const [categories, tags] = await Promise.all([
    listCategoriesWithCounts(supabase),
    listTagsWithCounts(supabase),
  ]);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <AdminNav active="taxonomy" userEmail={profile.email} />
        <TaxonomyManager initialCategories={categories} initialTags={tags} />
      </div>
    </main>
  );
}
