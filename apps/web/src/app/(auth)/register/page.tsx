"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { registerSchema } from "@tourism-planner/shared";
import { Field } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/lib/auth-context";
import { ApiError } from "@/lib/api-client";

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function update(field: keyof typeof form) {
    return (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = registerSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }
    setIsSubmitting(true);
    try {
      await register(parsed.data);
      router.push("/trips");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="p-8">
      <h1 className="mb-1 text-xl font-bold text-ink-900">Create your account</h1>
      <p className="mb-6 text-sm text-ink-600">Start planning your first trip in minutes.</p>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name" value={form.firstName} onChange={update("firstName")} required />
          <Field label="Last name" value={form.lastName} onChange={update("lastName")} required />
        </div>
        <Field label="Email" type="email" value={form.email} onChange={update("email")} autoComplete="email" required />
        <Field
          label="Password"
          type="password"
          value={form.password}
          onChange={update("password")}
          autoComplete="new-password"
          required
        />
        <p className="text-xs text-ink-400">At least 10 characters, with an uppercase letter and a number.</p>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? "Creating account…" : "Create account"}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-600">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-brand hover:underline">
          Log in
        </Link>
      </p>
      <p className="mt-3 text-center text-xs text-ink-400">
        By creating an account you agree to the{" "}
        <Link href="/terms" className="underline hover:text-brand">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline hover:text-brand">
          Privacy Policy
        </Link>
        .
      </p>
    </Card>
  );
}
