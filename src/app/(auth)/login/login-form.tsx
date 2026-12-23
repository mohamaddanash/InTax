"use client";

import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { Alert, Field, SubmitButton, TextLink } from "@/components/auth-ui";
import { signIn } from "@/lib/auth/actions";
import type { FormState } from "@/lib/auth/form";

const LINK_ERRORS: Record<string, string> = {
  link_expired: "That email link has expired. Sign in, or ask for a new reset link.",
  link_invalid:
    "That email link didn't work. It may have been used already or opened in another browser. If you were confirming your email, try signing in.",
};

/** Reads ?next= and ?error= from the address. Render it inside <Suspense>. */
export function LoginFormWithParams() {
  const params = useSearchParams();
  return <LoginForm next={params.get("next") ?? ""} error={params.get("error") ?? ""} />;
}

export function LoginForm({ next = "", error = "" }: { next?: string; error?: string }) {
  const [state, action] = useActionState<FormState, FormData>(signIn, {});
  const linkError = LINK_ERRORS[error];

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error ? <Alert>{state.error}</Alert> : linkError ? <Alert tone="info">{linkError}</Alert> : null}
      <input type="hidden" name="next" value={next} />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={state.values?.email}
        error={state.fields?.email}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        error={state.fields?.password}
        extra={
          <span className="text-sm">
            <TextLink href="/forgot-password">Forgot password?</TextLink>
          </span>
        }
      />
      <SubmitButton pendingText="Signing in…">Sign in</SubmitButton>
      <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
        New to InTax? <TextLink href="/signup">Create an account</TextLink>
      </p>
    </form>
  );
}
