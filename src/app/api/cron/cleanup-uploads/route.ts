import { NextResponse, type NextRequest } from "next/server";
import { dbError, handler, ok } from "@/lib/api/http";
import { createAdminClient } from "@/lib/supabase/admin";
import { UPLOADS_BUCKET, removeObjects } from "@/lib/storage";

/**
 * GET /api/cron/cleanup-uploads — deletes the files of expired uploads.
 * Vercel Cron calls it daily (vercel.json) with `Authorization: Bearer $CRON_SECRET`.
 * Rows stay (messages point to them); their path is marked "deleted:".
 */
export const GET = handler(async (req: NextRequest) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: { code: "unauthorized", message: "Bad cron secret." } }, { status: 401 });
  }
  const admin = createAdminClient();
  let removed = 0;
  for (let round = 0; round < 20; round++) {
    const { data, error } = await admin
      .from("uploads")
      .select("id, blob_url")
      .lte("expires_at", new Date().toISOString())
      .not("blob_url", "like", "deleted:%")
      .limit(500);
    if (error) throw dbError(error, "Finding expired uploads");
    if (!data || data.length === 0) break;
    await removeObjects(
      admin,
      UPLOADS_BUCKET,
      data.map((u) => u.blob_url),
    );
    for (const u of data) {
      await admin.from("uploads").update({ blob_url: `deleted:${u.blob_url}` }).eq("id", u.id);
    }
    removed += data.length;
    if (data.length < 500) break;
  }
  return ok({ removed });
});
