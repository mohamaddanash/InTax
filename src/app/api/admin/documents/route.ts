import { requireStaff } from "@/lib/api/context";
import { created, dbError, handler, ok, readBody } from "@/lib/api/http";
import { DOCUMENT_TYPES, LOCALES } from "@/lib/api/roles";
import { badRequest, likePattern, oneOf, optDate, optOneOf, optStr, pagination, type Body } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { DOCUMENTS_BUCKET, putObject, readFileField, safeFileName } from "@/lib/storage";

const MAX_DOC_BYTES = 50 * 1024 * 1024;

/** GET /api/admin/documents?q=&type=&limit=&offset= — data staff: tax sources with their chunk counts. */
export const GET = handler(async (req) => {
  const ctx = await requireStaff("data");
  const params = req.nextUrl.searchParams;
  const { limit, offset, from, to } = pagination(params);
  let query = ctx.db
    .from("source_documents")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  const q = params.get("q");
  if (q && q.trim()) query = query.ilike("title", likePattern(q));
  const type = params.get("type");
  if (type && (DOCUMENT_TYPES as readonly string[]).includes(type)) query = query.eq("type", type);
  const { data, error, count } = await query;
  if (error) throw dbError(error, "Listing documents");

  const admin = createAdminClient();
  const counts = await Promise.all(
    (data ?? []).map(async (d) => {
      const [all, embedded] = await Promise.all([
        admin.from("chunks").select("id", { count: "exact", head: true }).eq("source_id", d.id),
        admin
          .from("chunks")
          .select("id", { count: "exact", head: true })
          .eq("source_id", d.id)
          .not("embedding", "is", null),
      ]);
      return { chunks: all.count ?? 0, embeddedChunks: embedded.count ?? 0 };
    }),
  );
  return ok({
    items: (data ?? []).map((d, i) => ({ ...d, ...counts[i] })),
    total: count ?? 0,
    limit,
    offset,
  });
});

/**
 * POST /api/admin/documents — data staff: adds a tax source (law, circular, form, budget).
 * Send JSON { title, type, number?, issuedOn?, url?, language? }, or multipart/form-data
 * with the same fields plus a "file" (stored in the private documents bucket).
 */
export const POST = handler(async (req) => {
  const ctx = await requireStaff("data");
  const isMultipart = (req.headers.get("content-type") ?? "").includes("multipart/form-data");

  let body: Body;
  let file: File | null = null;
  if (isMultipart) {
    const parsed = await readFileField(req);
    file = parsed.file;
    body = Object.fromEntries([...parsed.form.entries()].filter(([, v]) => typeof v === "string"));
    if (file.size > MAX_DOC_BYTES) throw badRequest("The file is too large. The limit is 50 MB.");
  } else {
    body = await readBody(req);
  }

  const title = optStr(body, "title", { max: 500 }) ?? (file ? file.name : undefined);
  if (!title) throw badRequest("title is required.");
  const row = {
    title,
    type: oneOf(body, "type", DOCUMENT_TYPES),
    number: optStr(body, "number", { max: 100 }) ?? null,
    issued_on: optDate(body, "issuedOn") ?? null,
    url: optStr(body, "url", { max: 2000 }) ?? null,
    language: optOneOf(body, "language", LOCALES) ?? "ar",
  };

  const { data: doc, error } = await ctx.db.from("source_documents").insert(row).select("*").single();
  if (error || !doc) throw dbError(error, "Saving the document");

  if (file) {
    const admin = createAdminClient();
    const path = `${doc.id}/${safeFileName(file.name)}`;
    await putObject(admin, DOCUMENTS_BUCKET, path, file);
    const { data: withFile, error: updateError } = await ctx.db
      .from("source_documents")
      .update({ file_path: path })
      .eq("id", doc.id)
      .select("*")
      .single();
    if (updateError || !withFile) throw dbError(updateError, "Linking the file");
    return created(withFile);
  }
  return created(doc);
});
