"use client";

import { Field, FormError, inputClass, SubmitButton, SwitchPage, useAuthForm, type FieldErrors } from "@/components/auth-ui";
import { CITY_CENTRES } from "@/lib/cities";

const DIETS = [
  { value: "veg", label: "Vegetarian" },
  { value: "eggetarian", label: "Eggetarian" },
  { value: "jain", label: "Jain" },
  { value: "nonveg", label: "I eat everything" },
];

// The seven allergens restaurant menus label
const ALLERGENS = [
  { value: "peanut", label: "Peanut" },
  { value: "tree_nut", label: "Tree nuts" },
  { value: "dairy", label: "Dairy" },
  { value: "gluten", label: "Gluten" },
  { value: "egg", label: "Egg" },
  { value: "soy", label: "Soy" },
  { value: "shellfish", label: "Shellfish" },
];

const chip =
  "cursor-pointer rounded-full border border-line bg-milk px-4 py-2 font-medium has-checked:border-slate-deep has-checked:bg-slate-deep has-checked:text-milk has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-mustard";

export function SignupForm() {
  const { pending, errors, onSubmit } = useAuthForm(
    "/api/auth/signup",
    (form) => ({
      name: form.get("name"),
      email: form.get("email"),
      password: form.get("password"),
      city: form.get("city"),
      address: String(form.get("address") ?? "").trim() || undefined,
      diet: form.get("diet"),
      allergens: form.getAll("allergens"),
      budget: Number(form.get("budget")),
    }),
    (status, body): FieldErrors => {
      if (body.error === "email_taken") return { email: "There is already an account with this email. Log in instead." };
      if (body.issues?.length) return Object.fromEntries(body.issues.map((i) => [i.field, i.message]));
      return { form: "Could not create your account. Please try again." };
    }
  );

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <h1 className="font-display text-4xl font-bold tracking-tight">Create your account</h1>
      <FormError>{errors.form}</FormError>

      <Field label="Name" name="name" autoComplete="name" required error={errors.name} />
      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Email" name="email" type="email" autoComplete="email" required error={errors.email} />
        <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={8} required hint="At least 8 characters" error={errors.password} />
      </div>

      <fieldset>
        <legend className="mb-2 font-semibold">What do you eat?</legend>
        <div className="flex flex-wrap gap-2">
          {DIETS.map((d) => (
            <label key={d.value} className={chip}>
              <input type="radio" name="diet" value={d.value} required className="sr-only" />
              {d.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="font-semibold">Any allergies?</legend>
        <p className="mb-2 text-sm text-muted">Pick all that apply. Genie will never order these for you.</p>
        <div className="flex flex-wrap gap-2">
          {ALLERGENS.map((a) => (
            <label key={a.value} className={chip}>
              <input type="checkbox" name="allergens" value={a.value} className="sr-only" />
              {a.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="field-city" className="mb-1.5 block font-semibold">
            City
          </label>
          <select id="field-city" name="city" required defaultValue="" className={inputClass}>
            <option value="" disabled>
              Choose your city
            </option>
            {Object.keys(CITY_CENTRES).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <Field label="Usual budget (₹)" name="budget" type="number" inputMode="numeric" min={1} max={100000} step={1} defaultValue={500} required error={errors.budget} />
      </div>
      <Field label="Delivery address" name="address" autoComplete="street-address" required error={errors.address} hint="Delivery times are measured from your city centre" />

      <SubmitButton pending={pending}>{pending ? "Creating your account" : "Create account"}</SubmitButton>
      <SwitchPage text="Already have an account?" href="/login" link="Log in" />
    </form>
  );
}