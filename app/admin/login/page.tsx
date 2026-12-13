import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getVerifiedAdmin } from "../../../lib/auth/require-admin";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = {
  title: "Admin Sign In | Atrick Tech Academy",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;

  let isAdmin = false;
  try {
    const verification = await getVerifiedAdmin();
    isAdmin = verification.ok;
  } catch {
    // Allow rendering the login page if environment variables are not set yet.
  }

  if (isAdmin) {
    redirect("/admin");
  }

  const initialError =
    params.error === "forbidden"
      ? "Your account does not have admin access."
      : null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6">
          <p className="text-xs font-semibold tracking-wider text-emerald-700 uppercase">
            Atrick Tech Academy
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Admin Sign In
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Sign in with an authorized admin account to manage blog content.
          </p>
        </div>

        <LoginForm initialError={initialError} />
      </section>
    </main>
  );
}
