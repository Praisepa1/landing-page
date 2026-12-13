import type { Metadata } from "next";
import Link from "next/link";
import { AdminNav } from "../../components/admin/AdminNav";
import { DeleteArticleButton } from "../../components/admin/DeleteArticleButton";
import { listAdminArticles } from "../../lib/articles/service";
import { requireAdminPage } from "../../lib/auth/require-admin";
import {
  getArticleVisibilityState,
  type AdminStatusFilter,
} from "../../lib/validations/article";

export const metadata: Metadata = {
  title: "Admin Dashboard | Atrick Tech Academy",
  robots: { index: false, follow: false },
};

const FILTER_TABS: { key: AdminStatusFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "draft", label: "Draft" },
  { key: "scheduled", label: "Scheduled" },
  { key: "published", label: "Published" },
];

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const { supabase, profile } = await requireAdminPage();
  const params = await searchParams;
  const { items, totalCount, page, totalPages, status } =
    await listAdminArticles(supabase, params);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <AdminNav active="articles" userEmail={profile.email} />

        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <nav aria-label="Article status filters" className="flex gap-2">
              {FILTER_TABS.map((tab) => {
                const active = status === tab.key;
                const href =
                  tab.key === "all" ? "/admin" : `/admin?status=${tab.key}`;
                return (
                  <Link
                    key={tab.key}
                    href={href}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                      active
                        ? "bg-emerald-700 text-white"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </nav>
            <p className="text-xs text-slate-500">{totalCount} total</p>
          </div>

          {items.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                No articles found for this filter.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Create your first article to get started.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                    <th className="px-6 py-3">Title</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Updated</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {items.map((item) => {
                    const vis = getArticleVisibilityState(
                      item.status,
                      item.published_at,
                    );
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/60">
                        <td className="px-6 py-4">
                          <Link
                            href={`/admin/articles/${item.id}`}
                            className="font-semibold text-slate-900 hover:text-emerald-700"
                          >
                            {item.title}
                          </Link>
                          <div className="mt-0.5 text-xs text-slate-500">
                            /{item.slug}
                            {item.featured ? " · Featured" : ""}
                          </div>
                        </td>
                        <td className="px-4 py-4 text-slate-600">
                          {item.category?.name ?? "—"}
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              vis === "published"
                                ? "bg-emerald-100 text-emerald-800"
                                : vis === "scheduled"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {vis === "scheduled"
                              ? "Scheduled"
                              : vis === "published"
                                ? "Published"
                                : "Draft"}
                          </span>
                          {vis === "scheduled" && item.published_at ? (
                            <div className="mt-1 text-xs text-amber-700">
                              {new Date(item.published_at).toLocaleString()}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-4 text-xs text-slate-500">
                          {new Date(item.updated_at).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Link
                              href={`/admin/articles/${item.id}`}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              Edit
                            </Link>
                            <Link
                              href={`/admin/articles/${item.id}/preview`}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              Preview
                            </Link>
                            <DeleteArticleButton
                              articleId={item.id}
                              articleTitle={item.title}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4 text-sm">
              <span className="text-xs text-slate-500">
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                {page > 1 ? (
                  <Link
                    href={`/admin?status=${status}&page=${page - 1}`}
                    className="rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Previous
                  </Link>
                ) : null}
                {page < totalPages ? (
                  <Link
                    href={`/admin?status=${status}&page=${page + 1}`}
                    className="rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Next
                  </Link>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
