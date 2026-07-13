import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center">
      <span className="rounded-full bg-brand/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-brand-ink">
        Tourism Planner
      </span>
      <h1 className="max-w-xl text-balance text-3xl font-bold text-ink-900">
        Plan multi-day group trips without another spreadsheet.
      </h1>
      <p className="max-w-md text-ink-600">
        Itinerary, budget, transportation, and participants — all in one shared plan your whole group can see.
      </p>
      <div className="flex gap-3">
        <Link href="/register">
          <Button>Get started</Button>
        </Link>
        <Link href="/login">
          <Button variant="ghost">Log in</Button>
        </Link>
      </div>
      <footer className="absolute bottom-6 flex gap-4 text-xs text-ink-400">
        <Link href="/terms" className="hover:text-brand hover:underline">
          Terms
        </Link>
        <Link href="/privacy" className="hover:text-brand hover:underline">
          Privacy
        </Link>
      </footer>
    </main>
  );
}
