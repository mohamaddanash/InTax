import { requireStaff } from "@/lib/api/context";
import { dbError, handler, ok } from "@/lib/api/http";
import { pagination } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/admin/feedback?rating=down|up&limit=&offset=
 * Admin, analytics and data staff: rated answers with the question that led to them,
 * so the data team can fix sources behind bad answers. Thumbs-down by default.
 */
export const GET = handler(async (req) => {
  await requireStaff("analytics", "data");
  const params = req.nextUrl.searchParams;
  const rating = params.get("rating") === "up" ? "up" : "down";
  const { limit, offset, from, to } = pagination(params);
  const admin = createAdminClient();

  const { data: rows, error, count } = await admin
    .from("feedback")
    .select("id, rating, comment, created_at, user_id, message_id", { count: "exact" })
    .eq("rating", rating)
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw dbError(error, "Listing feedback");

  const messageIds = (rows ?? []).map((f) => f.message_id);
  const userIds = [...new Set((rows ?? []).map((f) => f.user_id))];
  const [answersRes, usersRes] = await Promise.all([
    messageIds.length
      ? admin
          .from("messages")
          .select("id, conversation_id, content, confidence, model, created_at")
          .in("id", messageIds)
      : Promise.resolve({ data: [], error: null }),
    userIds.length
      ? admin.from("users").select("id, display_name, name, email").in("id", userIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const answers = new Map((answersRes.data ?? []).map((m) => [m.id, m] as const));
  const users = new Map((usersRes.data ?? []).map((u) => [u.id, u] as const));

  // The question is the latest user message before the answer in the same conversation.
  const questions = new Map<string, string>();
  await Promise.all(
    [...answers.values()].map(async (a) => {
      const { data } = await admin
        .from("messages")
        .select("content")
        .eq("conversation_id", a.conversation_id)
        .eq("role", "user")
        .lte("created_at", a.created_at)
        .order("created_at", { ascending: false })
        .limit(1);
      if (data?.[0]) questions.set(a.id, data[0].content);
    }),
  );

  // Sources the answer cited, so the data team can see which chunks to fix.
  const { data: cites } = messageIds.length
    ? await admin.from("citations").select("message_id, chunk_id, cited_text").in("message_id", messageIds)
    : { data: [] as { message_id: string; chunk_id: string; cited_text: string }[] };
  const citesBy = new Map<string, { chunk_id: string; cited_text: string }[]>();
  for (const c of cites ?? []) {
    citesBy.set(c.message_id, [...(citesBy.get(c.message_id) ?? []), { chunk_id: c.chunk_id, cited_text: c.cited_text }]);
  }

  return ok({
    items: (rows ?? []).map((f) => {
      const a = answers.get(f.message_id);
      const u = users.get(f.user_id);
      return {
        ...f,
        user: u ? { id: u.id, name: u.display_name ?? u.name, email: u.email } : null,
        question: questions.get(f.message_id) ?? null,
        answer: a ?? null,
        citations: citesBy.get(f.message_id) ?? [],
      };
    }),
    total: count ?? 0,
    limit,
    offset,
  });
});
