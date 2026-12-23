"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { signOut } from "@/lib/auth/actions";
import { LANGUAGE_NAMES, UI_LOCALES, isUiLocale, type MessageKey } from "@/lib/i18n/messages";
import { useApp } from "./app-context";

const NAV: { href: string; label: MessageKey; staffOnly?: boolean }[] = [
  { href: "/dashboard", label: "nav.ask" },
  { href: "/files", label: "nav.files" },
  { href: "/tokens", label: "nav.tokens" },
  { href: "/firm", label: "nav.firm" },
  { href: "/account", label: "nav.account" },
  { href: "/admin", label: "nav.staff", staffOnly: true },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { me, t, dir, locale, setLocale, errorText, formatNumber } = useApp();
  const pathname = usePathname();
  const [langError, setLangError] = useState<string | null>(null);
  const items = NAV.filter((n) => !n.staffOnly || me.staffRole);

  const balance = me.tokens.freeUsage ? t("app.freeTesting") : t("app.tokens", { n: formatNumber(me.tokens.balance) });

  return (
    <div dir={dir} lang={locale} className="flex min-h-full flex-1 flex-col bg-zinc-50 dark:bg-black">
      <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
          <Link href="/dashboard" className="text-lg font-semibold tracking-tight" dir="ltr">
            In<span className="text-emerald-700 dark:text-emerald-400">Tax</span>
          </Link>
          <nav aria-label={t("app.menu")} className="hidden flex-1 items-center gap-1 md:flex">
            {items.map((n) => (
              <NavLink key={n.href} href={n.href} active={isActive(pathname, n.href)}>
                {t(n.label)}
              </NavLink>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <Link
              href="/tokens"
              className="hidden rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 tabular-nums sm:inline-block dark:bg-emerald-950 dark:text-emerald-200"
            >
              {balance}
            </Link>
            <label className="sr-only" htmlFor="app-language">
              {t("app.language")}
            </label>
            <select
              id="app-language"
              value={locale}
              onChange={async (e) => {
                const next = e.target.value;
                if (!isUiLocale(next)) return;
                setLangError(null);
                try {
                  await setLocale(next);
                } catch (err) {
                  setLangError(errorText(err));
                }
              }}
              className="h-8 rounded-lg border border-zinc-300 bg-white px-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            >
              {UI_LOCALES.map((l) => (
                <option key={l} value={l}>
                  {LANGUAGE_NAMES[l]}
                </option>
              ))}
            </select>
            <form action={signOut}>
              <button
                type="submit"
                className="h-8 rounded-lg border border-zinc-300 px-3 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
              >
                {t("app.signOut")}
              </button>
            </form>
          </div>
        </div>
        <nav aria-label={t("app.menu")} className="flex gap-1 overflow-x-auto px-3 pb-2 md:hidden">
          {items.map((n) => (
            <NavLink key={n.href} href={n.href} active={isActive(pathname, n.href)}>
              {t(n.label)}
            </NavLink>
          ))}
        </nav>
      </header>
      {langError ? (
        <div role="alert" className="bg-red-50 px-4 py-2 text-center text-sm text-red-800 dark:bg-red-950/50 dark:text-red-200">
          {langError}
        </div>
      ) : null}
      <div className="flex flex-1 flex-col">{children}</div>
    </div>
  );
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition ${
        active
          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
          : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
      }`}
    >
      {children}
    </Link>
  );
}

/** Shown while the profile loads. */
export function ShellSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-1 flex-col bg-zinc-50 dark:bg-black">
      <div className="h-14 border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950" />
      <div className="mx-auto w-full max-w-5xl animate-pulse px-4 py-10">
        <div className="h-8 w-56 rounded bg-zinc-200 dark:bg-zinc-800" />
        <div className="mt-6 h-64 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
      </div>
    </div>
  );
}

/** The padded page column most screens use. */
export function PageBody({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return <main className={`mx-auto w-full ${wide ? "max-w-7xl" : "max-w-5xl"} px-4 py-8`}>{children}</main>;
}
