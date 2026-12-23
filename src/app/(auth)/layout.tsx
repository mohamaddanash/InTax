import type { ReactNode } from "react";
import Link from "next/link";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-black">
      <Link href="/" className="mb-8 text-2xl font-semibold tracking-tight">
        In<span className="text-emerald-700 dark:text-emerald-400">Tax</span>
      </Link>
      <main className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-950">
        {children}
      </main>
    </div>
  );
}
