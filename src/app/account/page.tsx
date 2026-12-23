import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/lib/auth/actions";
import { createUserClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your account" };

const LANGUAGES: Record<string, string> = { ar: "العربية (Arabic)", en: "English", fr: "Français (French)" };
const ROLES: Record<string, string> = {
  tester: "Tester (free while InTax is in testing)",
  student: "Student",
  user: "Individual",
  accountant: "Accountant",
  firm: "Firm",
};
const STAFF: Record<string, string> = { admin: "Admin", sales: "Sales", data: "Data", analytics: "Analytics" };

export default function AccountPage() {
  return (
    <div className="flex flex-1 flex-col bg-zinc-50 dark:bg-black">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Link href="/" className="text-lg font-semibold tracking-tight">
            In<span className="text-emerald-700 dark:text-emerald-400">Tax</span>
          </Link>
          <form action={signOut}>
            <button
              type="submit"
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl px-4 py-10">
        <Suspense fallback={<AccountSkeleton />}>
          <AccountDetails />
        </Suspense>
      </main>
    </div>
  );
}

async function AccountDetails() {
  const { client } = await createUserClient();
  const { data } = await client.auth.getUser();
  if (!data.user) redirect("/login?next=/account");
  const user = data.user;

  const [{ data: profile }, { data: staff }] = await Promise.all([
    client.from("users").select("name, email, role, locale").eq("id", user.id).maybeSingle(),
    client.from("staff").select("staff_role").eq("user_id", user.id).maybeSingle(),
  ]);

  const name = profile?.name || (user.user_metadata?.name as string | undefined) || user.email?.split("@")[0] || "there";
  const rows: [string, string][] = [
    ["Email", profile?.email ?? user.email ?? ""],
    ["Plan", ROLES[profile?.role ?? ""] ?? profile?.role ?? "—"],
    ["Language for answers", LANGUAGES[profile?.locale ?? ""] ?? profile?.locale ?? "—"],
  ];
  if (staff?.staff_role) rows.push(["Staff role", STAFF[staff.staff_role] ?? staff.staff_role]);

  return (
    <>
      <h1 className="text-2xl font-semibold">Welcome, {name}</h1>
      <p className="mt-1 text-zinc-600 dark:text-zinc-400">You&apos;re signed in to InTax.</p>
      <section className="mt-8 rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <dl className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {rows.map(([label, value]) => (
            <div key={label} className="flex flex-col gap-0.5 px-5 py-4 sm:flex-row sm:justify-between">
              <dt className="text-sm text-zinc-500">{label}</dt>
              <dd className="text-sm font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <p className="mt-6 text-sm">
        <Link href="/reset-password" className="font-medium text-emerald-700 hover:underline dark:text-emerald-400">
          Change password
        </Link>
      </p>
    </>
  );
}

function AccountSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your account" className="animate-pulse">
      <div className="h-8 w-56 rounded bg-zinc-200 dark:bg-zinc-800" />
      <div className="mt-3 h-4 w-40 rounded bg-zinc-200 dark:bg-zinc-800" />
      <div className="mt-8 h-44 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
    </div>
  );
}
