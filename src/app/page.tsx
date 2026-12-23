import Link from "next/link";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-zinc-50 px-6 py-24 text-center dark:bg-black">
      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
        In<span className="text-emerald-700 dark:text-emerald-400">Tax</span>
      </h1>
      <p className="mt-4 max-w-md text-lg text-zinc-600 dark:text-zinc-400">
        Your AI tax advisor for Lebanon. Ask about income tax, VAT and filings in Arabic, English or French.
      </p>
      <p className="mt-2 text-lg text-zinc-600 dark:text-zinc-400" dir="rtl" lang="ar">
        مستشارك الضريبي الذكي في لبنان
      </p>
      <div className="mt-10 flex w-full max-w-xs flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
        <Link
          href="/signup"
          className="flex h-12 items-center justify-center rounded-lg bg-emerald-700 px-6 font-medium text-white transition hover:bg-emerald-800"
        >
          Create an account
        </Link>
        <Link
          href="/login"
          className="flex h-12 items-center justify-center rounded-lg border border-zinc-300 px-6 font-medium transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          Sign in
        </Link>
      </div>
    </div>
  );
}
