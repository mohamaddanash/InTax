import { requireStaff } from "@/lib/api/context";
import { dbError, handler, noContent, ok, readBody, type Params } from "@/lib/api/http";
import { DOCUMENT_TYPES, LOCALES } from "@/lib/api/roles";
import { assertUuid, badRequest, conflict, notFound, nullableStr, optDate, optOneOf, optStr } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { DOCUMENTS_BUCKET, removeObjects, signedUrl } from "@/lib/storage";
import type { TablesUpdate } from "@/lib/database.types";

type Ctx = Params<{ id: string }>;

/** GET /api/admin/documents/:id — data staff: the document, chunk counts and a 10-minute file link. */
export const GET = handler(async (_req, { params }: Ctx) => {
  const ctx = await requireStaff("data");
  const id = assertUuid((await params).id);
  const { data: doc, error } = await ctx.db.from("source_documents").select("*").eq("id", id).maybeSingle();
  if (error) throw dbError(error, "Loading the document");
  if (!doc) throw notFound("Document not found.");
  const admin = createAdminClient();
  const [all, embedded, fileUrl] = await Promise.all([
    admin.from("chunks").select("id", { count: "exact", head: true }).eq("source_id", id),
    admin.from("chunks").select("id", { count: "exact", head: true }).eq("source_id", id).not("embedding", "is", null),
    doc.file_path ? signedUrl(admin, DOCUMENTS_BUCKET, doc.file_path) : Promise.resolve(null),
  ]);
  return ok({ ...doc, chunks: all.count ?? 0, embeddedChunks: embedded.count ?? 0, fileUrl });
});

/** PATCH /api/admin/documents/:id { title?, type?, number?, issuedOn?, url?, language? } — data staff. */
export const PATCH = handler(async (req, { params }: Ctx) => {
  const ctx = await requireStaff("data");
  const id = assertUuid((await params).id);
  const body = await readBody(req);
  const patch: TablesUpdate<"source_documents"> = {};
  const title = optStr(body, "title", { max: 500 });
  const type = optOneOf(body, "type", DOCUMENT_TYPES);
  const number = nullableStr(body, "number", { max: 100 });
  const issuedOn = optDate(body, "issuedOn");
  const url = nullableStr(body, "url", { max: 2000 });
  const language = optOneOf(body, "language", LOCALES);
  if (title !== undefined) patch.title = title;
  if (type !== undefined) patch.type = type;
  if (number !== undefined) patch.number = number;
  if (issuedOn !== undefined) patch.issued_on = issuedOn;
  if (url !== undefined) patch.url = url;
  if (language !== undefined) patch.language = language;
  if (Object.keys(patch).length === 0) throw badRequest("Nothing to change.");
  const { data, error } = await ctx.db.from("source_documents").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) throw dbError(error, "Updating the document");
  if (!data) throw notFound("Document not found.");
  return ok(data);
});

/**
 * DELETE /api/admin/documents/:id — data staff: deletes the document, its chunks and file.
 * Refused while saved answers cite its chunks, so past answers keep their sources.
 */
export const DELETE = handler(async (_req, { params }: Ctx) => {
  const ctx = await requireStaff("data");
  const id = assertUuid((await params).id);
  const admin = createAdminClient();
  const { data: doc } = await ctx.db.from("source_documents").select("id, file_path").eq("id", id).maybeSingle();
  if (!doc) throw notFound("Document not found.");

  const { data: chunkIds } = await admin.from("chunks").select("id").eq("source_id", id);
  const ids = (chunkIds ?? []).map((c) => c.id);
  if (ids.length) {
    const { count } = await admin
      .from("citations")
      .select("id", { count: "exact", head: true })
      .in("chunk_id", ids);
    if ((count ?? 0) > 0) throw conflict("Saved answers cite this document, so it can't be deleted.", { citations: count });
    const { error: chunkError } = await ctx.db.from("chunks").delete().eq("source_id", id);
    if (chunkError) throw dbError(chunkError, "Deleting chunks");
  }
  const { error } = await ctx.db.from("source_documents").delete().eq("id", id);
  if (error) throw dbError(error, "Deleting the document");
  if (doc.file_path) await removeObjects(admin, DOCUMENTS_BUCKET, [doc.file_path]);
  return noContent();
});
