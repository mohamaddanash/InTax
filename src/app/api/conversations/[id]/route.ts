import { requireUser, type RequestContext } from "@/lib/api/context";
import { dbError, handler, noContent, ok, readBody, type Params } from "@/lib/api/http";
import { assertUuid, notFound, str } from "@/lib/api/validation";

type Ctx = Params<{ id: string }>;

async function loadOwned(ctx: RequestContext, id: string) {
  const { data, error } = await ctx.db
    .from("conversations")
    .select("id, title, created_at, updated_at")
    .eq("id", id)
    .eq("user_id", ctx.userId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw dbError(error, "Loading the conversation");
  if (!data) throw notFound("Conversation not found.");
  return data;
}

/** GET /api/conversations/:id — the conversation with its messages, citations and the caller's ratings. */
export const GET = handler(async (_req, { params }: Ctx) => {
  const ctx = await requireUser();
  const id = assertUuid((await params).id);
  const conversation = await loadOwned(ctx, id);

  const { data: messages, error } = await ctx.db
    .from("messages")
    .select(
      "id, role, content, input_type, upload_id, confidence, model, input_tokens, output_tokens, latency_ms, created_at",
    )
    .eq("conversation_id", id)
    .order("created_at", { ascending: true });
  if (error) throw dbError(error, "Loading messages");

  const ids = (messages ?? []).map((m) => m.id);
  const [citationsRes, feedbackRes] = ids.length
    ? await Promise.all([
        ctx.db
          .from("citations")
          .select("id, message_id, chunk_id, cited_text, position")
          .in("message_id", ids)
          .order("position"),
        ctx.db.from("feedback").select("message_id, rating, comment").in("message_id", ids).eq("user_id", ctx.userId),
      ])
    : [null, null];

  const citationsBy = new Map<string, { id: string; chunk_id: string; cited_text: string; position: number }[]>();
  for (const c of citationsRes?.data ?? []) {
    const list = citationsBy.get(c.message_id) ?? [];
    list.push({ id: c.id, chunk_id: c.chunk_id, cited_text: c.cited_text, position: c.position });
    citationsBy.set(c.message_id, list);
  }
  const feedbackBy = new Map((feedbackRes?.data ?? []).map((f) => [f.message_id, { rating: f.rating, comment: f.comment }] as const));

  return ok({
    ...conversation,
    messages: (messages ?? []).map((m) => ({
      ...m,
      citations: citationsBy.get(m.id) ?? [],
      feedback: feedbackBy.get(m.id) ?? null,
    })),
  });
});

/** PATCH /api/conversations/:id { title } — renames it. */
export const PATCH = handler(async (req, { params }: Ctx) => {
  const ctx = await requireUser();
  const id = assertUuid((await params).id);
  const title = str(await readBody(req), "title", { max: 200 });
  await loadOwned(ctx, id);
  const { data, error } = await ctx.db
    .from("conversations")
    .update({ title })
    .eq("id", id)
    .select("id, title, created_at, updated_at")
    .single();
  if (error || !data) throw dbError(error, "Renaming the conversation");
  return ok(data);
});

/** DELETE /api/conversations/:id — soft-deletes it (hidden from the list, kept for audits). */
export const DELETE = handler(async (_req, { params }: Ctx) => {
  const ctx = await requireUser();
  const id = assertUuid((await params).id);
  await loadOwned(ctx, id);
  const { error } = await ctx.db
    .from("conversations")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw dbError(error, "Deleting the conversation");
  return noContent();
});
