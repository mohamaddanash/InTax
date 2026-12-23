"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useApp } from "@/components/app/app-context";
import { staffRoleCovers, type StaffRole } from "@/lib/api/roles";
import { describeError, toClientError } from "@/lib/client/api";
import { translate } from "@/lib/i18n/messages";

/** The staff areas, and which staff roles may open each (admin may open all). Mirrors the API's checks. */
export const ADMIN_SECTIONS: { href: string; label: string; roles: StaffRole[] }[] = [
  { href: "/admin", label: "Overview", roles: ["analytics"] },
  { href: "/admin/usage", label: "Usage", roles: ["analytics"] },
  { href: "/admin/users", label: "Users", roles: ["analytics", "sales"] },
  { href: "/admin/firms", label: "Firms", roles: ["analytics"] },
  { href: "/admin/sales", label: "Sales", roles: ["sales"] },
  { href: "/admin/packages", label: "Packages", roles: ["sales", "data", "analytics"] },
  { href: "/admin/feedback", label: "Feedback", roles: ["analytics", "data"] },
  { href: "/admin/documents", label: "Tax documents", roles: ["data"] },
  { href: "/admin/staff", label: "Staff", roles: ["admin"] },
];

export function sectionsFor(role: StaffRole | null) {
  return ADMIN_SECTIONS.filter((s) => staffRoleCovers(role, s.roles));
}

export function AdminShell({ children }: { children: ReactNode }) {
  const { me } = useApp();
  const pathname = usePathname();
  const role = me.staffRole;
  const sections = sectionsFor(role);
  const current = [...ADMIN_SECTIONS]
    .sort((a, b) => b.href.length - a.href.length)
    .find((s) => pathname === s.href || pathname.startsWith(`${s.href}/`));
  const allowed = current ? staffRoleCovers(role, current.roles) : true;
  const fallback = sections[0]?.href;
  const router = useRouter();
  // Staff without the analytics role land on /admin from the main menu; send them to their first section.
  useEffect(() => {
    if (role && !allowed && current?.href === "/admin" && fallback) router.replace(fallback);
  }, [role, allowed, current?.href, fallback, router]);

  if (!role) {
    return (
      <main dir="ltr" lang="en" className="mx-auto w-full max-w-3xl px-4 py-16 text-center">
        <h1 className="text-xl font-semibold">This area is for InTax staff</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">Your account doesn&apos;t have a staff role.</p>
        <Link href="/dashboard" className="mt-6 inline-block font-medium text-emerald-700 hover:underline dark:text-emerald-400">
          Back to InTax
        </Link>
      </main>
    );
  }


  return (
    <div dir="ltr" lang="en" className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 lg:flex-row">
      <nav aria-label="Staff sections" className="flex shrink-0 gap-1 overflow-x-auto lg:w-48 lg:flex-col">
        <div className="hidden px-3 pb-2 text-xs font-medium tracking-wide text-zinc-500 uppercase lg:block">
          Staff · {role}
        </div>
        {sections.map((s) => {
          const active = current?.href === s.href;
          return (
            <Link
              key={s.href}
              href={s.href}
              aria-current={active ? "page" : undefined}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap ${
                active
                  ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
              }`}
            >
              {s.label}
            </Link>
          );
        })}
      </nav>
      <main className="min-w-0 flex-1">
        {allowed ? (
          children
        ) : (
          <div className="py-12 text-center">
            <h1 className="text-xl font-semibold">Your staff role can&apos;t open {current?.label}</h1>
            {sections[0] ? (
              <Link href={sections[0].href} className="mt-4 inline-block font-medium text-emerald-700 hover:underline dark:text-emerald-400">
                Go to {sections[0].label}
              </Link>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
}

const numberFormat = new Intl.NumberFormat("en-US");
const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });
const dateTimeFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export const fmt = {
  n: (n: number | null | undefined) => (n === null || n === undefined ? "—" : numberFormat.format(n)),
  date: (iso: string | null | undefined) => (iso ? dateFormat.format(new Date(iso)) : "—"),
  dateTime: (iso: string | null | undefined) => (iso ? dateTimeFormat.format(new Date(iso)) : "—"),
  money: (amount: number, currency: string) => {
    try {
      return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
    } catch {
      return `${numberFormat.format(amount)} ${currency}`;
    }
  },
  usd: (amount: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 }).format(amount),
};

/** "" → null, "12" → 12, anything else → undefined (invalid). */
export function parseOptionalInt(value: string, min = 0): number | null | undefined {
  if (value.trim() === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= min ? n : undefined;
}

/** ISO date (yyyy-mm-dd) for `days` ago, for the from= filters. */
export function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
}

/** English wording for an API error on the staff screens. */
export function adminError(err: unknown): string {
  return describeError(toClientError(err), (key) => translate("en", key));
}
