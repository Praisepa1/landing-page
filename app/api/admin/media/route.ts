import { NextResponse } from "next/server";
import { requireAdminApi } from "../../../../lib/auth/require-admin";
import { listAdminMedia } from "../../../../lib/media/service";

export async function GET() {
  const auth = await requireAdminApi();
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status },
    );
  }

  const items = await listAdminMedia(auth.supabase, 60);
  return NextResponse.json({ ok: true, items }, { status: 200 });
}
