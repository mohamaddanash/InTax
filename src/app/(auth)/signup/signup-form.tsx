"use client";

import { useActionState } from "react";
import { Alert, Field, SubmitButton, TextLink } from "@/components/auth-ui";
import { signUp } from "@/lib/auth/actions";
import { MIN_PASSWORD_LENGTH, type FormState } from "@/lib/auth/form";

export function SignUpForm() {
  const [state, action] = useActionState<FormState, FormData>(signUp, {});

  if (state.done) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success">{state.done}</Alert>
        <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
          Already confirmed? <TextLink href="/login">Sign in</TextLink>
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error && <Alert>{state.error}</Alert>}
      <Field label="Name" name="name" autoComplete="name" defaultValue={state.values?.name} error={state.fields?.name} />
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
        autoComplete="new-password"
        hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        error={state.fields?.password}
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="locale" className="text-sm font-medium">
          Language for answers
        </label>
        <select
          id="locale"
          name="locale"
          defaultValue={state.values?.locale ?? "ar"}
          className="h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/30 dark:border-zinc-700 dark:bg-zinc-900"
        >
          <option value="ar">العربية (Arabic)</option>
          <option value="en">English</option>
          <option value="fr">Français (French)</option>
        </select>
      </div>
      <SubmitButton pendingText="Creating your account…">Create account</SubmitButton>
      <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
        Already have an account? <TextLink href="/login">Sign in</TextLink>
      </p>
    </form>
  );
}
