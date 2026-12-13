import Link from "next/link";
import { logoutAdminAction } from "../../app/admin/login/actions";

export function AdminNav({
  active,
  userEmail,
}: {
  active: "articles" | "media" | "taxonomy";
  userEmail?: string;
}) {
  const linkClass = (isActive: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      isActive
        ? "bg-emerald-700 text-white"
        : "text-slate-700 hover:bg-slate-100"
    }`;

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-6">
        <div>
          <p className="text-xs font-semibold tracking-wider text-emerald-700 uppercase">
            Atrick Tech Academy Admin
          </p>
          {userEmail ? (
            <p className="mt-0.5 text-xs text-slate-500">{userEmail}</p>
          ) : null}
        </div>

        <nav aria-label="Admin sections" className="flex flex-wrap gap-1.5">
          <Link href="/admin" className={linkClass(active === "articles")}>
            Articles
          </Link>
          <Link href="/admin/media" className={linkClass(active === "media")}>
            Media
          </Link>
          <Link
            href="/admin/taxonomy"
            className={linkClass(active === "taxonomy")}
          >
            Taxonomy
          </Link>
        </nav>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Link
          href="/admin/articles/new"
          className="rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
        >
          + New Article
        </Link>
        <form action={logoutAdminAction}>
          <button
            type="submit"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
          >
            Sign out
          </button>
        </form>
      </div>
    </header>
  );
}
