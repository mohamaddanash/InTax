"use client";

import { useActionState } from "react";
import { Alert, Field, SubmitButton, TextLink } from "@/components/auth-ui";
import { requestPasswordReset } from "@/lib/auth/actions";
import type { FormState } from "@/lib/auth/form";

export function ForgotPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(requestPasswordReset, {});

  if (state.done) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success">{state.done}</Alert>
        <p className="text-center text-sm">
          <TextLink href="/login">Back to sign in</TextLink>
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error && <Alert>{state.error}</Alert>}
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={state.values?.email}
        error={state.fields?.email}
      />
      <SubmitButton pendingText="Sending…">Send reset link</SubmitButton>
      <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
        Remembered it? <TextLink href="/login">Sign in</TextLink>
      </p>
    </form>
  );
}
