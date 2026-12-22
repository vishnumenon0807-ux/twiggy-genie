import type { Metadata } from "next";
import { SignupForm } from "@/components/signup-form";

export const metadata: Metadata = { title: "Sign up | Twiggy Genie" };

export default function SignupPage() {
  return <SignupForm />;
}