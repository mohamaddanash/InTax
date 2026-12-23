"use client";

import { useActionState } from "react";
import { Alert, Field, SubmitButton, TextLink } from "@/components/auth-ui";
import { updatePassword } from "@/lib/auth/actions";
import { MIN_PASSWORD_LENGTH, type FormState } from "@/lib/auth/form";

export function ResetPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(updatePassword, {});

  if (state.done) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success">{state.done}</Alert>
        <p className="text-center text-sm">
          <TextLink href="/account">Go to your account</TextLink>
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error && <Alert>{state.error}</Alert>}
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        error={state.fields?.password}
      />
      <Field label="Type it again" name="confirm" type="password" autoComplete="new-password" />
      <SubmitButton pendingText="Saving…">Save new password</SubmitButton>
    </form>
  );
}
