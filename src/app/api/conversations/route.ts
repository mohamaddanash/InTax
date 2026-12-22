import { requireUser } from "@/lib/api/context";
import { created, dbError, handler, ok, readBody } from "@/lib/api/http";
import { likePattern, optStr, pagination, type Body } from "@/lib/api/validation";

/** GET /api/conversations?limit=&offset=&q= — the caller's saved conversations, newest first. */
export const GET = handler(async (req) => {
  const ctx = await requireUser();
  const params = req.nextUrl.searchParams;
  const { limit, offset, from, to } = pagination(params);
  const q = params.get("q");

  let query = ctx.db
    .from("conversations")
    .select("id, title, created_at, updated_at", { count: "exact" })
    .eq("user_id", ctx.userId)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
    .range(from, to);
  if (q && q.trim()) query = query.ilike("title", likePattern(q));

  const { data, error, count } = await query;
  if (error) throw dbError(error, "Listing conversations");
  return ok({ items: data ?? [], total: count ?? 0, limit, offset });
});

/** POST /api/conversations { title? } — starts an empty conversation. */
export const POST = handler(async (req) => {
  const ctx = await requireUser();
  const body = await readBody(req).catch((): Body => ({}));
  const title = optStr(body, "title", { max: 200 }) ?? "New conversation";
  const { data, error } = await ctx.db
    .from("conversations")
    .insert({ user_id: ctx.userId, title })
    .select("id, title, created_at, updated_at")
    .single();
  if (error || !data) throw dbError(error, "Creating the conversation");
  return created(data);
});
