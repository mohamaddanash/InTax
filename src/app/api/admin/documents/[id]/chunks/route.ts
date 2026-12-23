import { requireStaff } from "@/lib/api/context";
import { created, dbError, handler, noContent, ok, readBody, type Params } from "@/lib/api/http";
import { assertUuid, badRequest, notFound, optBool, optDate, optInt, optStr, pagination } from "@/lib/api/validation";
import { chunkText, cleanText } from "@/lib/documents/chunker";
import type { TablesInsert } from "@/lib/database.types";
import type { RequestContext } from "@/lib/api/context";

type Ctx = Params<{ id: string }>;

const MAX_CHUNKS = 2000;

async function assertDoc(ctx: RequestContext, id: string) {
  const { data } = await ctx.db.from("source_documents").select("id").eq("id", id).maybeSingle();
  if (!data) throw notFound("Document not found.");
}

/** GET /api/admin/documents/:id/chunks?limit=&offset= — data staff: the document's chunks in order. */
export const GET = handler(async (req, { params }: Ctx) => {
  const ctx = await requireStaff("data");
  const id = assertUuid((await params).id);
  const { limit, offset, from, to } = pagination(req.nextUrl.searchParams, { limit: 50, max: 200 });
  const { data, error, count } = await ctx.db
    .from("chunks")
    .select("id, chunk_index, article_ref, text, topic, effective_from, effective_to, embedding_model", {
      count: "exact",
    })
    .eq("source_id", id)
    .order("chunk_index", { ascending: true })
    .range(from, to);
  if (error) throw dbError(error, "Listing chunks");
  return ok({ items: data ?? [], total: count ?? 0, limit, offset });
});

/**
 * POST /api/admin/documents/:id/chunks — data staff. Two ways:
 *  - { text, maxChars?, overlap?, topic?, effectiveFrom?, effectiveTo?, replace? }
 *    cleans the text and splits it by article (المادة / Article) or paragraph.
 *  - { chunks: [{ text, articleRef?, topic?, effectiveFrom?, effectiveTo? }], replace? }
 *    saves chunks you prepared yourself.
 * replace: true deletes the document's existing chunks first.
 * Embeddings are left empty for now; the RAG pipeline fills them later.
 */
export const POST = handler(async (req, { params }: Ctx) => {
  const ctx = await requireStaff("data");
  const sourceId = assertUuid((await params).id);
  await assertDoc(ctx, sourceId);
  const body = await readBody(req);
  const replace = optBool(body, "replace") ?? false;
  const topic = optStr(body, "topic", { max: 120 }) ?? null;
  const effectiveFrom = optDate(body, "effectiveFrom") ?? null;
  const effectiveTo = optDate(body, "effectiveTo") ?? null;

  let drafts: { text: string; articleRef: string | null; topic: string | null; from: string | null; to: string | null }[];
  if (typeof body.text === "string") {
    const maxChars = optInt(body, "maxChars", { min: 200, max: 8000 });
    const overlap = optInt(body, "overlap", { min: 0, max: 2000 });
    drafts = chunkText(body.text, { maxChars, overlap }).map((c) => ({
      text: c.text,
      articleRef: c.articleRef,
      topic,
      from: effectiveFrom,
      to: effectiveTo,
    }));
  } else if (Array.isArray(body.chunks)) {
    drafts = body.chunks.map((raw, i) => {
      if (!raw || typeof raw !== "object") throw badRequest(`chunks[${i}] must be an object.`);
      const c = raw as Record<string, unknown>;
      const text = typeof c.text === "string" ? cleanText(c.text) : "";
      if (!text) throw badRequest(`chunks[${i}].text is required.`);
      return {
        text,
        articleRef: optStr(c, "articleRef", { max: 200 }) ?? null,
        topic: optStr(c, "topic", { max: 120 }) ?? topic,
        from: optDate(c, "effectiveFrom") ?? effectiveFrom,
        to: optDate(c, "effectiveTo") ?? effectiveTo,
      };
    });
  } else {
    throw badRequest("Send text to split, or a chunks array.");
  }
  if (drafts.length === 0) throw badRequest("No text to save.");
  if (drafts.length > MAX_CHUNKS) throw badRequest(`Too many chunks at once (max ${MAX_CHUNKS}).`);

  let start = 0;
  if (replace) {
    const { error } = await ctx.db.from("chunks").delete().eq("source_id", sourceId);
    if (error) throw dbError(error, "Deleting old chunks (answers may still cite them)");
  } else {
    const { data: last } = await ctx.db
      .from("chunks")
      .select("chunk_index")
      .eq("source_id", sourceId)
      .order("chunk_index", { ascending: false, nullsFirst: false })
      .limit(1);
    start = (last?.[0]?.chunk_index ?? -1) + 1;
  }

  const rows: TablesInsert<"chunks">[] = drafts.map((d, i) => ({
    source_id: sourceId,
    chunk_index: start + i,
    article_ref: d.articleRef,
    text: d.text,
    topic: d.topic,
    effective_from: d.from,
    effective_to: d.to,
  }));
  const { data, error } = await ctx.db
    .from("chunks")
    .insert(rows)
    .select("id, chunk_index, article_ref, text, topic, effective_from, effective_to");
  if (error) throw dbError(error, "Saving chunks");
  return created({ items: data ?? [], count: data?.length ?? 0 });
});

/** DELETE /api/admin/documents/:id/chunks — data staff: removes every chunk of the document. */
export const DELETE = handler(async (_req, { params }: Ctx) => {
  const ctx = await requireStaff("data");
  const sourceId = assertUuid((await params).id);
  await assertDoc(ctx, sourceId);
  const { error } = await ctx.db.from("chunks").delete().eq("source_id", sourceId);
  if (error) throw dbError(error, "Deleting chunks (answers may still cite them)");
  return noContent();
});
