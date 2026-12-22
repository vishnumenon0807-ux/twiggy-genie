"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";

export const inputClass =
  "w-full rounded-xl border border-line bg-milk px-4 py-3 text-slate-deep placeholder:text-muted aria-invalid:border-tomato";

// One labelled input, with its own error message under it
export function Field({
  label,
  hint,
  error,
  ...input
}: { label: string; hint?: string; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = `field-${input.name}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}
      </label>
      <input id={id} className={inputClass} aria-invalid={!!error} aria-describedby={error || hint ? `${id}-note` : undefined} {...input} />
      {(error || hint) && (
        <p id={`${id}-note`} className={`mt-1.5 text-sm ${error ? "font-medium text-tomato" : "text-muted"}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

export type FieldErrors = Record<string, string>;

// Shared by sign up and log in: send JSON, show errors, then open Genie.
// The API sets the session cookie, so there is no token to handle here.
export function useAuthForm(url: string, read: (form: FormData) => unknown, explain: (status: number, body: ErrorBody) => FieldErrors) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = read(new FormData(e.currentTarget));
    setPending(true);
    setErrors({});
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        // Keep "?q=..." so a question typed on the landing page reaches Genie
        router.push(`/genie${window.location.search}`);
        return; // stay "pending" until the next page shows
      }
      setErrors(explain(res.status, await res.json().catch(() => ({}))));
    } catch {
      setErrors({ form: "Could not reach Twiggy. Check your internet connection and try again." });
    }
    setPending(false);
  }

  return { pending, errors, onSubmit };
}

export type ErrorBody = { error?: string; issues?: { field: string; message: string }[] };

export function FormError({ children }: { children?: string }) {
  return (
    <p role="alert" className={children ? "rounded-xl bg-tomato/10 px-4 py-3 font-medium text-tomato-deep" : "sr-only"}>
      {children}
    </p>
  );
}

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button
      disabled={pending}
      className="w-full rounded-xl bg-linear-to-r from-tomato to-tomato-deep px-6 py-3.5 text-lg font-semibold text-milk hover:from-tomato-deep disabled:opacity-60"
    >
      {children}
    </button>
  );
}

// "Already have an account? Log in", keeping ?q=... in the address
export function SwitchPage({ text, href, link }: { text: string; href: "/login" | "/signup"; link: string }) {
  const router = useRouter();
  return (
    <p className="text-center text-muted">
      {text}{" "}
      <Link
        href={href}
        onClick={(e) => {
          if (!window.location.search) return;
          e.preventDefault();
          router.push(`${href}${window.location.search}`);
        }}
        className="font-semibold text-tomato-deep underline underline-offset-4"
      >
        {link}
      </Link>
    </p>
  );
}