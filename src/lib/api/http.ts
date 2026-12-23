import { NextResponse, type NextRequest } from "next/server";
import { ApiError, asBody, badRequest, type Body } from "./validation";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, init);
}

export function created<T>(data: T) {
  return NextResponse.json({ data }, { status: 201 });
}

export function noContent() {
  return new NextResponse(null, { status: 204 });
}

export function errorResponse(err: unknown) {
  if (err instanceof ApiError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message, details: err.details ?? undefined } },
      { status: err.status },
    );
  }
  console.error("[api] unexpected error", err);
  return NextResponse.json(
    { error: { code: "internal_error", message: "Something went wrong on our side." } },
    { status: 500 },
  );
}

/** Next.js signals (redirects, dynamic rendering bail-outs) must not be swallowed. */
function isFrameworkSignal(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  return "digest" in err || "$$typeof" in err;
}

/** Wraps a route handler so thrown ApiErrors become JSON error responses. */
export function handler<Ctx>(fn: (req: NextRequest, ctx: Ctx) => Promise<Response>) {
  return async (req: NextRequest, ctx: Ctx): Promise<Response> => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      if (isFrameworkSignal(err)) throw err;
      return errorResponse(err);
    }
  };
}

/** Type for the second argument of a dynamic route handler. */
export type Params<P extends Record<string, string>> = { params: Promise<P> };

export async function readBody(req: Request): Promise<Body> {
  let parsed: unknown;
  try {
    parsed = await req.json();
  } catch {
    throw badRequest("The request body must be valid JSON.");
  }
  return asBody(parsed);
}

/** Turns a Supabase/PostgREST error into an ApiError. */
export function dbError(error: { message: string; code?: string } | null, context: string): ApiError {
  const code = error?.code;
  if (code === "23505") return new ApiError(409, "conflict", `${context}: this already exists.`);
  if (code === "23503") return new ApiError(409, "conflict", `${context}: it is still referenced by other records.`);
  if (code === "23514" || code === "22P02") return new ApiError(400, "bad_request", `${context}: ${error?.message}`);
  if (code === "42501") return new ApiError(403, "forbidden", `${context}: not allowed.`);
  if (code === "PGRST116") return new ApiError(404, "not_found", `${context}: not found.`);
  console.error(`[api] ${context}`, error);
  return new ApiError(500, "db_error", `${context} failed.`);
}
