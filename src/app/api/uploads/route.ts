import { requireUser } from "@/lib/api/context";
import { created, dbError, handler, ok } from "@/lib/api/http";
import { badRequest, pagination } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  UPLOADS_BUCKET,
  UPLOAD_MIME_TYPES,
  maxUploadBytes,
  putObject,
  readFileField,
  safeFileName,
  uploadTtlMs,
} from "@/lib/storage";

/**
 * POST /api/uploads (multipart/form-data, field "file")
 * Stores a file the user wants to ask about. It expires after UPLOAD_TTL_HOURS (7 days by default).
 */
export const POST = handler(async (req) => {
  const ctx = await requireUser();
  const { file } = await readFileField(req);

  if (file.size === 0) throw badRequest("The file is empty.");
  if (file.size > maxUploadBytes()) {
    throw badRequest(`The file is too large. The limit is ${Math.round(maxUploadBytes() / 1024 / 1024)} MB.`);
  }
  const mime = file.type || "application/octet-stream";
  if (!(UPLOAD_MIME_TYPES as readonly string[]).includes(mime)) {
    throw badRequest("This file type isn't supported.", { allowed: UPLOAD_MIME_TYPES });
  }

  const admin = createAdminClient();
  const path = `${ctx.userId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  await putObject(admin, UPLOADS_BUCKET, path, file);

  const expiresAt = new Date(Date.now() + uploadTtlMs()).toISOString();
  const { data, error } = await ctx.db
    .from("uploads")
    .insert({ user_id: ctx.userId, blob_url: path, mime_type: mime, size_bytes: file.size, expires_at: expiresAt })
    .select("id, mime_type, size_bytes, expires_at, created_at")
    .single();
  if (error || !data) {
    await admin.storage.from(UPLOADS_BUCKET).remove([path]);
    throw dbError(error, "Saving the upload");
  }
  return created({ ...data, name: file.name });
});

/** GET /api/uploads — the caller's uploads that haven't expired. */
export const GET = handler(async (req) => {
  const ctx = await requireUser();
  const { limit, offset, from, to } = pagination(req.nextUrl.searchParams);
  const { data, error, count } = await ctx.db
    .from("uploads")
    .select("id, mime_type, size_bytes, expires_at, created_at", { count: "exact" })
    .eq("user_id", ctx.userId)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw dbError(error, "Listing uploads");
  return ok({ items: data ?? [], total: count ?? 0, limit, offset });
});
