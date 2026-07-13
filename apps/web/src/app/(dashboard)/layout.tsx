"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth-context";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [isLoading, user, router]);

  if (isLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-ink-400">
        Loading…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper-2">
      <header className="flex items-center justify-between border-b border-line bg-paper-1 px-6 py-3">
        <div className="flex items-center gap-6">
          <Link href="/trips" className="text-sm font-bold tracking-tight text-ink-900">
            Tourism Planner
          </Link>
          <nav className="flex items-center gap-4 text-sm text-ink-600">
            <Link href="/trips" className="hover:text-brand">
              Trips
            </Link>
            <Link href="/ai-planner" className="hover:text-brand">
              AI Planner
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-4 text-sm text-ink-600">
          <span>
            {user.firstName} {user.lastName}
          </span>
          <button onClick={() => logout().then(() => router.replace("/login"))} className="font-semibold text-brand hover:underline">
            Log out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
