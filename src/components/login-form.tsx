"use client";

import { Field, FormError, SubmitButton, SwitchPage, useAuthForm } from "@/components/auth-ui";

export function LoginForm() {
  const { pending, errors, onSubmit } = useAuthForm(
    "/api/auth/login",
    (form) => ({ email: form.get("email"), password: form.get("password") }),
    (status) => ({
      form: status === 401 || status === 400 ? "That email and password don't match an account." : "Could not log in. Please try again.",
    })
  );

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <h1 className="font-display text-4xl font-bold tracking-tight">Log in</h1>
      <FormError>{errors.form}</FormError>
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required />
      <SubmitButton pending={pending}>{pending ? "Logging in" : "Log in"}</SubmitButton>
      <SwitchPage text="New here?" href="/signup" link="Create an account" />
    </form>
  );
}