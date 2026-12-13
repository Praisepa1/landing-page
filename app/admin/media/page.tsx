import type { Metadata } from "next";
import { AdminNav } from "../../../components/admin/AdminNav";
import { MediaLibraryClient } from "../../../components/admin/MediaLibraryClient";
import { requireAdminPage } from "../../../lib/auth/require-admin";
import { listAdminMedia } from "../../../lib/media/service";

export const metadata: Metadata = {
  title: "Media Library | Atrick Tech Academy Admin",
  robots: { index: false, follow: false },
};

export default async function AdminMediaPage() {
  const { supabase, profile } = await requireAdminPage();
  const items = await listAdminMedia(supabase, 60);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <AdminNav active="media" userEmail={profile.email} />
        <MediaLibraryClient initialItems={items} />
      </div>
    </main>
  );
}
