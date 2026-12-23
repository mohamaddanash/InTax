// Pure helpers (no runtime imports) so they can be unit-tested with `node --test`.

/** An error that becomes a JSON response with the given HTTP status. */
export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new ApiError(400, "bad_request", message, details);
export const unauthorized = (message = "Sign in first.") =>
  new ApiError(401, "unauthorized", message);
export const forbidden = (message = "You are not allowed to do this.") =>
  new ApiError(403, "forbidden", message);
export const notFound = (message = "Not found.") => new ApiError(404, "not_found", message);
export const conflict = (message: string, details?: unknown) =>
  new ApiError(409, "conflict", message, details);
export const paymentRequired = (message: string, details?: unknown) =>
  new ApiError(402, "insufficient_tokens", message, details);

export type Body = Record<string, unknown>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function assertUuid(value: unknown, field = "id"): string {
  if (!isUuid(value)) throw badRequest(`${field} must be a UUID.`);
  return value;
}

export function asBody(value: unknown): Body {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw badRequest("The request body must be a JSON object.");
  }
  return value as Body;
}

type StrOpts = { min?: number; max?: number; trim?: boolean };

export function str(body: Body, key: string, opts: StrOpts = {}): string {
  const v = optStr(body, key, opts);
  if (v === undefined) throw badRequest(`${key} is required.`);
  return v;
}

export function optStr(body: Body, key: string, opts: StrOpts = {}): string | undefined {
  const raw = body[key];
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "string") throw badRequest(`${key} must be a string.`);
  const v = opts.trim === false ? raw : raw.trim();
  const min = opts.min ?? 1;
  if (v.length < min) throw badRequest(`${key} must be at least ${min} characters.`);
  if (opts.max !== undefined && v.length > opts.max) {
    throw badRequest(`${key} must be at most ${opts.max} characters.`);
  }
  return v;
}

/** Like optStr, but an explicit null is kept (used to clear a nullable column). */
export function nullableStr(body: Body, key: string, opts: StrOpts = {}): string | null | undefined {
  if (body[key] === null) return null;
  return optStr(body, key, opts);
}

type IntOpts = { min?: number; max?: number };

export function int(body: Body, key: string, opts: IntOpts = {}): number {
  const v = optInt(body, key, opts);
  if (v === undefined) throw badRequest(`${key} is required.`);
  return v;
}

export function optInt(body: Body, key: string, opts: IntOpts = {}): number | undefined {
  const raw = body[key];
  if (raw === undefined || raw === null) return undefined;
  const n = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
  if (typeof n !== "number" || !Number.isInteger(n)) throw badRequest(`${key} must be a whole number.`);
  if (opts.min !== undefined && n < opts.min) throw badRequest(`${key} must be at least ${opts.min}.`);
  if (opts.max !== undefined && n > opts.max) throw badRequest(`${key} must be at most ${opts.max}.`);
  return n;
}

/** A whole number or null (null clears a limit). */
export function nullableInt(body: Body, key: string, opts: IntOpts = {}): number | null | undefined {
  if (body[key] === null) return null;
  return optInt(body, key, opts);
}

export function optNumber(body: Body, key: string, opts: IntOpts = {}): number | undefined {
  const raw = body[key];
  if (raw === undefined || raw === null) return undefined;
  const n = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
  if (typeof n !== "number" || !Number.isFinite(n)) throw badRequest(`${key} must be a number.`);
  if (opts.min !== undefined && n < opts.min) throw badRequest(`${key} must be at least ${opts.min}.`);
  if (opts.max !== undefined && n > opts.max) throw badRequest(`${key} must be at most ${opts.max}.`);
  return n;
}

export function optBool(body: Body, key: string): boolean | undefined {
  const raw = body[key];
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "boolean") throw badRequest(`${key} must be true or false.`);
  return raw;
}

export function oneOf<T extends string>(body: Body, key: string, allowed: readonly T[]): T {
  const v = optOneOf(body, key, allowed);
  if (v === undefined) throw badRequest(`${key} is required (one of: ${allowed.join(", ")}).`);
  return v;
}

export function optOneOf<T extends string>(body: Body, key: string, allowed: readonly T[]): T | undefined {
  const raw = body[key];
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "string" || !(allowed as readonly string[]).includes(raw)) {
    throw badRequest(`${key} must be one of: ${allowed.join(", ")}.`);
  }
  return raw as T;
}

export function optUuid(body: Body, key: string): string | undefined {
  const raw = body[key];
  if (raw === undefined || raw === null) return undefined;
  return assertUuid(raw, key);
}

export function email(body: Body, key = "email"): string {
  const v = str(body, key, { max: 320 }).toLowerCase();
  if (!EMAIL_RE.test(v)) throw badRequest(`${key} must be an email address.`);
  return v;
}

export function optDate(body: Body, key: string): string | null | undefined {
  const raw = body[key];
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(raw))) {
    throw badRequest(`${key} must be a date like 2026-01-31.`);
  }
  return raw;
}

/** Reads ?limit=&offset= with sane bounds. */
export function pagination(params: URLSearchParams, defaults = { limit: 20, max: 100 }) {
  const limitRaw = Number(params.get("limit") ?? defaults.limit);
  const offsetRaw = Number(params.get("offset") ?? 0);
  const limit = Number.isInteger(limitRaw) ? Math.min(Math.max(limitRaw, 1), defaults.max) : defaults.limit;
  const offset = Number.isInteger(offsetRaw) && offsetRaw > 0 ? offsetRaw : 0;
  return { limit, offset, from: offset, to: offset + limit - 1 };
}

/** Escapes a user search term for use inside a PostgREST ilike pattern. */
export function likePattern(term: string): string {
  const cleaned = term.replace(/[%_\\,()*]/g, " ").trim();
  return `%${cleaned}%`;
}

/** Escapes LIKE wildcards so ilike() can do a case-insensitive exact match. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}
