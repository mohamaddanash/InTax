import { getTaxAdvisor, type AnswerInput, type AnswerResult } from "@/lib/ai";
import { requireUser } from "@/lib/api/context";
import { dbError, handler, ok, readBody } from "@/lib/api/http";
import { INPUT_TYPES, type Locale } from "@/lib/api/roles";
import {
  ApiError,
  badRequest,
  notFound,
  optOneOf,
  optUuid,
  paymentRequired,
  str,
} from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkLimits, monthStartIso, titleFromQuestion } from "@/lib/tokens/limits";
import { getBalance, recordUsage, usageSince } from "@/lib/tokens/wallet";

const HISTORY_LIMIT = 20;

/**
 * POST /api/chat
 * Body: { message, conversationId?, inputType?: "text"|"document"|"voice", uploadId? }
 * Checks token limits, saves the question, gets an answer, saves it, logs the tokens.
 */
export const POST = handler(async (req) => {
  const ctx = await requireUser();
  const body = await readBody(req);
  const message = str(body, "message", { max: 8000 });
  const inputType = optOneOf(body, "inputType", INPUT_TYPES) ?? "text";
  const conversationId = optUuid(body, "conversationId");
  const uploadId = optUuid(body, "uploadId");
  const admin = createAdminClient();

  // 1. Conversation (must be the caller's and not deleted).
  let conversation: { id: string; title: string } | null = null;
  if (conversationId) {
    const { data, error } = await ctx.db
      .from("conversations")
      .select("id, title")
      .eq("id", conversationId)
      .eq("user_id", ctx.userId)
      .is("deleted_at", null)
      .maybeSingle();
    if (error) throw dbError(error, "Loading the conversation");
    if (!data) throw notFound("Conversation not found.");
    conversation = data;
  }

  // 2. Attached file, if any.
  let upload: AnswerInput["upload"] = null;
  if (uploadId) {
    const { data, error } = await ctx.db
      .from("uploads")
      .select("id, blob_url, mime_type, expires_at")
      .eq("id", uploadId)
      .eq("user_id", ctx.userId)
      .maybeSingle();
    if (error) throw dbError(error, "Loading the upload");
    if (!data) throw notFound("Upload not found.");
    if (Date.parse(data.expires_at) <= Date.now()) throw badRequest("This upload has expired. Upload it again.");
    upload = { id: data.id, mimeType: data.mime_type, storagePath: data.blob_url };
  }

  // 3. Recent history for context.
  let history: AnswerInput["history"] = [];
  if (conversation) {
    const { data, error } = await ctx.db
      .from("messages")
      .select("role, content, created_at")
      .eq("conversation_id", conversation.id)
      .order("created_at", { ascending: false })
      .limit(HISTORY_LIMIT);
    if (error) throw dbError(error, "Loading the conversation history");
    history = (data ?? [])
      .reverse()
      .map((m) => ({
        role: (m.role === "assistant" ? "assistant" : "user") as "assistant" | "user",
        content: m.content,
      }));
  }

  const advisor = getTaxAdvisor();
  const input: AnswerInput = {
    question: message,
    locale: (ctx.profile.locale as Locale) ?? "ar",
    history,
    inputType: upload ? "document" : inputType,
    upload,
    userRole: ctx.profile.role,
  };

  // 4. Limits, checked before any answer is produced.
  const estimate = advisor.estimateInputTokens(input);
  const since = monthStartIso(new Date());
  const firmId = ctx.profile.firm_id;
  const firm = firmId
    ? (await admin.from("firms").select("id, monthly_token_limit").eq("id", firmId).maybeSingle()).data
    : null;
  const [balance, userMonthlyUsed, firmMonthlyUsed] = await Promise.all([
    getBalance(admin, { userId: ctx.userId }),
    ctx.profile.monthly_token_limit !== null ? usageSince(admin, { userId: ctx.userId }, since) : Promise.resolve(0),
    firm && firm.monthly_token_limit !== null ? usageSince(admin, { firmId: firm.id }, since) : Promise.resolve(0),
  ]);
  const freeUsage = ctx.profile.role === "tester";
  const limit = checkLimits({
    balance,
    estimate,
    freeUsage,
    userMonthlyUsed,
    userMonthlyLimit: ctx.profile.monthly_token_limit,
    firmMonthlyUsed,
    firmMonthlyLimit: firm?.monthly_token_limit ?? null,
  });
  if (!limit.ok) {
    throw paymentRequired(limit.message, { reason: limit.reason, balance, estimate });
  }

  // 5. Save the question (creating the conversation on the first message).
  if (!conversation) {
    const { data, error } = await ctx.db
      .from("conversations")
      .insert({ user_id: ctx.userId, title: titleFromQuestion(message) })
      .select("id, title")
      .single();
    if (error || !data) throw dbError(error, "Creating the conversation");
    conversation = data;
  }

  const { data: userMessage, error: userMsgError } = await ctx.db
    .from("messages")
    .insert({
      conversation_id: conversation.id,
      role: "user",
      content: message,
      input_type: input.inputType,
      upload_id: upload?.id ?? null,
    })
    .select("*")
    .single();
  if (userMsgError || !userMessage) throw dbError(userMsgError, "Saving the question");

  // 6. Answer.
  const started = Date.now();
  let result: AnswerResult;
  try {
    result = await advisor.answer(input);
  } catch (err) {
    console.error("[chat] advisor failed", err);
    throw new ApiError(502, "advisor_failed", "We couldn't get an answer right now. Nothing was charged. Try again.", {
      conversationId: conversation.id,
      userMessageId: userMessage.id,
    });
  }
  const latencyMs = Date.now() - started;

  // 7. Save the answer.
  const { data: assistantMessage, error: aMsgError } = await ctx.db
    .from("messages")
    .insert({
      conversation_id: conversation.id,
      role: "assistant",
      content: result.content,
      confidence: result.confidence,
      model: result.model,
      input_tokens: result.inputTokens,
      output_tokens: result.outputTokens,
      latency_ms: latencyMs,
    })
    .select("*")
    .single();
  if (aMsgError || !assistantMessage) throw dbError(aMsgError, "Saving the answer");

  let citations: { id: string; chunk_id: string; cited_text: string; position: number }[] = [];
  if (result.citations.length > 0) {
    const { data, error } = await admin
      .from("citations")
      .insert(
        result.citations.map((c, i) => ({
          message_id: assistantMessage.id,
          chunk_id: c.chunkId,
          cited_text: c.citedText,
          position: i,
        })),
      )
      .select("id, chunk_id, cited_text, position");
    if (error) console.error("[chat] saving citations failed", error);
    citations = data ?? [];
  }

  // 8. Log tokens and take them from the wallet.
  const usage = await recordUsage(admin, {
    userId: ctx.userId,
    firmId: firmId ?? null,
    messageId: assistantMessage.id,
    model: result.model,
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
    costUsd: result.costUsd ?? null,
    debit: !freeUsage,
  });

  return ok({
    conversation,
    userMessage,
    assistantMessage: { ...assistantMessage, citations },
    usage: {
      tokens: usage.tokens,
      charged: !freeUsage,
      balance: freeUsage ? balance : balance - usage.tokens,
    },
  });
});
