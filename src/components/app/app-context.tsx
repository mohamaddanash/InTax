"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Tables } from "@/lib/database.types";
import { api, ApiClientError, describeError, toClientError } from "@/lib/client/api";
import type { ClientError } from "@/lib/client/errors";
import {
  dirFor,
  intlLocale,
  isUiLocale,
  translate,
  type MessageKey,
  type UiLocale,
} from "@/lib/i18n/messages";

export type Me = {
  profile: Tables<"users">;
  staffRole: "admin" | "sales" | "data" | "analytics" | null;
  firm: {
    id: string;
    name: string;
    city: string | null;
    owner_id: string;
    monthly_token_limit: number | null;
    isOwner: boolean;
  } | null;
  tokens: { balance: number; usedThisMonth: number; monthlyLimit: number | null; freeUsage: boolean };
};

type AppValue = {
  me: Me;
  /** Loads /api/me again, for example after a purchase or an answer. */
  refreshMe: () => void;
  /** Changes the screen and answer language and saves it to the profile. */
  setLocale: (locale: UiLocale) => Promise<void>;
  locale: UiLocale;
  dir: "rtl" | "ltr";
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  /** A translated message for an API error. */
  errorText: (err: unknown) => string;
  formatNumber: (n: number) => string;
  formatDate: (iso: string, withTime?: boolean) => string;
};

const AppContext = createContext<AppValue | null>(null);

export function useApp(): AppValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside <AppProvider>.");
  return value;
}

/** Same as useApp, but returns null outside the signed-in screens. */
export function useOptionalApp(): AppValue | null {
  return useContext(AppContext);
}

export function AppProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [version, setVersion] = useState(0);
  const [localeOverride, setLocaleOverride] = useState<UiLocale | null>(null);

  useEffect(() => {
    let alive = true;
    api<Me>("/api/me").then(
      (data) => {
        if (!alive) return;
        setMe(data);
        setError(null);
      },
      (err) => {
        if (!alive) return;
        const e = toClientError(err);
        if (e.status === 401) {
          const here = window.location.pathname + window.location.search;
          window.location.assign(`/login?next=${encodeURIComponent(here)}`);
          return;
        }
        setError(e);
      },
    );
    return () => {
      alive = false;
    };
  }, [version]);

  const refreshMe = useCallback(() => setVersion((v) => v + 1), []);
  const profileLocale = me?.profile.locale;
  const locale: UiLocale = localeOverride ?? (isUiLocale(profileLocale) ? profileLocale : "en");
  const dir = dirFor(locale);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
  }, [locale, dir]);

  const value = useMemo<AppValue | null>(() => {
    if (!me) return null;
    const t = (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars);
    const numberFormat = new Intl.NumberFormat(intlLocale(locale));
    const dateFormat = new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "medium" });
    const dateTimeFormat = new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "medium", timeStyle: "short" });
    return {
      me,
      refreshMe,
      locale,
      dir,
      t,
      errorText: (err: unknown) => describeError(toClientError(err) as ClientError, t),
      formatNumber: (n: number) => numberFormat.format(n),
      formatDate: (iso: string, withTime = false) => {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return iso;
        return (withTime ? dateTimeFormat : dateFormat).format(d);
      },
      setLocale: async (next: UiLocale) => {
        const previous = locale;
        setLocaleOverride(next);
        try {
          const profile = await api<Tables<"users">>("/api/me", { method: "PATCH", json: { locale: next } });
          setMe((m) => (m ? { ...m, profile } : m));
          setLocaleOverride(null);
        } catch (err) {
          setLocaleOverride(previous);
          throw err;
        }
      },
    };
  }, [me, locale, dir, refreshMe]);

  if (!value) {
    if (error) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center">
          <p className="max-w-sm text-zinc-700 dark:text-zinc-300">
            {describeError(error, (k) => translate("en", k))}
          </p>
          <button
            type="button"
            onClick={refreshMe}
            className="rounded-lg bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800"
          >
            Try again
          </button>
        </div>
      );
    }
    return <>{fallback}</>;
  }
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
