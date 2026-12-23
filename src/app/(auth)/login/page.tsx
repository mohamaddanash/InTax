import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm, LoginFormWithParams } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <>
      <h1 className="text-xl font-semibold">Sign in</h1>
      <p className="mt-1 mb-6 text-sm text-zinc-600 dark:text-zinc-400">Welcome back to InTax.</p>
      {/* The static page shows the plain form; the browser then fills in ?next= and ?error=. */}
      <Suspense fallback={<LoginForm />}>
        <LoginFormWithParams />
      </Suspense>
    </>
  );
}
