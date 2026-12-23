import { requireStaff } from "@/lib/api/context";
import { dbError, handler, noContent, ok, readBody, type Params } from "@/lib/api/http";
import { assertUuid, badRequest, notFound, nullableStr, optDate, optStr } from "@/lib/api/validation";
import { cleanText } from "@/lib/documents/chunker";
import type { TablesUpdate } from "@/lib/database.types";

type Ctx = Params<{ id: string }>;

/**
 * PATCH /api/admin/chunks/:id { text?, articleRef?, topic?, effectiveFrom?, effectiveTo? } — data staff.
 * Changing the text clears the embedding so the pipeline re-embeds it.
 */
export const PATCH = handler(async (req, { params }: Ctx) => {
  const ctx = await requireStaff("data");
  const id = assertUuid((await params).id);
  const body = await readBody(req);
  const patch: TablesUpdate<"chunks"> = {};
  const text = optStr(body, "text", { max: 20000 });
  const articleRef = nullableStr(body, "articleRef", { max: 200 });
  const topic = nullableStr(body, "topic", { max: 120 });
  const from = optDate(body, "effectiveFrom");
  const to = optDate(body, "effectiveTo");
  if (text !== undefined) {
    patch.text = cleanText(text);
    patch.embedding = null;
    patch.embedding_model = null;
  }
  if (articleRef !== undefined) patch.article_ref = articleRef;
  if (topic !== undefined) patch.topic = topic;
  if (from !== undefined) patch.effective_from = from;
  if (to !== undefined) patch.effective_to = to;
  if (Object.keys(patch).length === 0) throw badRequest("Nothing to change.");
  const { data, error } = await ctx.db
    .from("chunks")
    .update(patch)
    .eq("id", id)
    .select("id, source_id, chunk_index, article_ref, text, topic, effective_from, effective_to, embedding_model")
    .maybeSingle();
  if (error) throw dbError(error, "Updating the chunk");
  if (!data) throw notFound("Chunk not found.");
  return ok(data);
});

/** DELETE /api/admin/chunks/:id — data staff. Refused while a saved answer cites it. */
export const DELETE = handler(async (_req, { params }: Ctx) => {
  const ctx = await requireStaff("data");
  const id = assertUuid((await params).id);
  const { error } = await ctx.db.from("chunks").delete().eq("id", id);
  if (error) throw dbError(error, "Deleting the chunk");
  return noContent();
});
