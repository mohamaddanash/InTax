import { requireUser, type RequestContext } from "@/lib/api/context";
import { dbError, handler, noContent, ok, type Params } from "@/lib/api/http";
import { assertUuid, notFound } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { UPLOADS_BUCKET, removeObjects, signedUrl } from "@/lib/storage";

type Ctx = Params<{ id: string }>;

async function loadOwned(ctx: RequestContext, id: string) {
  const { data, error } = await ctx.db
    .from("uploads")
    .select("id, blob_url, mime_type, size_bytes, expires_at, created_at")
    .eq("id", id)
    .eq("user_id", ctx.userId)
    .maybeSingle();
  if (error) throw dbError(error, "Loading the upload");
  if (!data) throw notFound("Upload not found.");
  return data;
}

/** GET /api/uploads/:id — details and a 10-minute download link while it hasn't expired. */
export const GET = handler(async (_req, { params }: Ctx) => {
  const ctx = await requireUser();
  const row = await loadOwned(ctx, assertUuid((await params).id));
  const expired = Date.parse(row.expires_at) <= Date.now();
  const url = expired ? null : await signedUrl(createAdminClient(), UPLOADS_BUCKET, row.blob_url);
  const { blob_url: _path, ...rest } = row;
  void _path;
  return ok({ ...rest, expired, downloadUrl: url });
});

/**
 * DELETE /api/uploads/:id — removes the file now and marks the upload expired.
 * The row stays because messages may point to it.
 */
export const DELETE = handler(async (_req, { params }: Ctx) => {
  const ctx = await requireUser();
  const row = await loadOwned(ctx, assertUuid((await params).id));
  const admin = createAdminClient();
  if (!row.blob_url.startsWith("deleted:")) await removeObjects(admin, UPLOADS_BUCKET, [row.blob_url]);
  const { error } = await ctx.db
    .from("uploads")
    .update({ expires_at: new Date().toISOString(), blob_url: `deleted:${row.blob_url.replace(/^deleted:/, "")}` })
    .eq("id", row.id);
  if (error) throw dbError(error, "Deleting the upload");
  return noContent();
});
