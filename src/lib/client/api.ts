"use client";

import { useCallback, useEffect, useState } from "react";
import { describeError, type ClientError } from "./errors";

export type { ClientError } from "./errors";

/** Thrown by api() when the server answers with an error, or can't be reached (status 0). */
export class ApiClientError extends Error implements ClientError {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type ApiInit = Omit<RequestInit, "body" | "headers"> & {
  json?: unknown;
  body?: BodyInit | null;
  headers?: Record<string, string>;
};

/**
 * Calls one of the app's own /api routes with the browser's auth cookies and
 * returns the `data` part of `{ data }`. Errors become ApiClientError.
 */
export async function api<T>(path: string, init: ApiInit = {}): Promise<T> {
  const { json, headers, body, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(path, {
      ...rest,
      credentials: "same-origin",
      cache: "no-store",
      headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...headers },
      body: json !== undefined ? JSON.stringify(json) : body,
    });
  } catch {
    throw new ApiClientError(0, "network", "The server couldn't be reached.");
  }
  if (res.status === 204) return undefined as T;

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    // An empty or non-JSON body; handled below.
  }
  if (!res.ok) {
    const err = (payload as { error?: { code?: string; message?: string; details?: Record<string, unknown> } } | null)
      ?.error;
    throw new ApiClientError(
      res.status,
      err?.code ?? `http_${res.status}`,
      err?.message ?? `The request failed (${res.status}).`,
      err?.details,
    );
  }
  return (payload as { data: T }).data;
}

export function toClientError(err: unknown): ApiClientError {
  if (err instanceof ApiClientError) return err;
  return new ApiClientError(0, "client_error", err instanceof Error ? err.message : String(err));
}

/**
 * Loads a GET route and keeps the last good result while it reloads.
 * Pass null to load nothing. `reload()` fetches again.
 */
export function useApi<T>(path: string | null) {
  const [version, setVersion] = useState(0);
  const key = path ? `${path}#${version}` : null;
  const [result, setResult] = useState<{ key: string | null; path: string | null; data?: T; error?: ApiClientError }>(
    { key: null, path: null },
  );

  useEffect(() => {
    if (!key || !path) return;
    let alive = true;
    api<T>(path).then(
      (data) => {
        if (alive) setResult({ key, path, data });
      },
      (err) => {
        if (alive) setResult({ key, path, error: toClientError(err) });
      },
    );
    return () => {
      alive = false;
    };
  }, [key, path]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const samePath = result.path === path;
  return {
    /** Data for this path (kept from the previous load while reloading). */
    data: samePath ? result.data : undefined,
    error: result.key === key ? result.error : undefined,
    loading: key !== null && result.key !== key,
    reload,
    /** Replaces the loaded data in place, for optimistic updates. */
    setData: (updater: (old: T | undefined) => T | undefined) =>
      setResult((r) => ({ ...r, data: updater(r.data) })),
  };
}

export { describeError };
