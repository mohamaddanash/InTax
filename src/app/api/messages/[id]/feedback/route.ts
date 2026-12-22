import { requireUser, type RequestContext } from "@/lib/api/context";
import { dbError, handler, noContent, ok, readBody, type Params } from "@/lib/api/http";
import { assertUuid, badRequest, notFound, nullableStr, oneOf } from "@/lib/api/validation";

type Ctx = Params<{ id: string }>;

async function loadAnswer(ctx: RequestContext, messageId: string) {
  const { data: message, error } = await ctx.db
    .from("messages")
    .select("id, role, conversation_id")
    .eq("id", messageId)
    .maybeSingle();
  if (error) throw dbError(error, "Loading the message");
  if (!message) throw notFound("Message not found.");
  const { data: conversation } = await ctx.db
    .from("conversations")
    .select("user_id")
    .eq("id", message.conversation_id)
    .maybeSingle();
  // Admins can read every message, so check ownership explicitly.
  if (!conversation || conversation.user_id !== ctx.userId) throw notFound("Message not found.");
  if (message.role !== "assistant") throw badRequest("Only answers can be rated.");
  return message;
}

/** PUT /api/messages/:id/feedback { rating: "up"|"down", comment? } — rates an answer (replaces an earlier rating). */
export const PUT = handler(async (req, { params }: Ctx) => {
  const ctx = await requireUser();
  const messageId = assertUuid((await params).id);
  const body = await readBody(req);
  const rating = oneOf(body, "rating", ["up", "down"] as const);
  const comment = nullableStr(body, "comment", { max: 2000 }) ?? null;
  await loadAnswer(ctx, messageId);

  const { data, error } = await ctx.db
    .from("feedback")
    .upsert({ message_id: messageId, user_id: ctx.userId, rating, comment }, { onConflict: "message_id,user_id" })
    .select("id, message_id, rating, comment, created_at")
    .single();
  if (error || !data) throw dbError(error, "Saving feedback");
  return ok(data);
});

/** POST is accepted too, for clients that prefer it. */
export const POST = PUT;

/** DELETE /api/messages/:id/feedback — removes the caller's rating. */
export const DELETE = handler(async (_req, { params }: Ctx) => {
  const ctx = await requireUser();
  const messageId = assertUuid((await params).id);
  const { error } = await ctx.db.from("feedback").delete().eq("message_id", messageId).eq("user_id", ctx.userId);
  if (error) throw dbError(error, "Removing feedback");
  return noContent();
});
