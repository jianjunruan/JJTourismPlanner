import Link from "next/link";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-paper-2">
      <header className="border-b border-line bg-paper-1 px-6 py-3">
        <Link href="/" className="text-sm font-bold tracking-tight text-ink-900">
          Tourism Planner
        </Link>
      </header>
      <main className="mx-auto max-w-2xl px-6 py-10">
        <div className="mb-6 rounded-lg border border-accent/30 bg-accent/5 px-4 py-3 text-xs text-accent-ink">
          <strong>Template notice:</strong> this page is placeholder content generated with the rest of this
          scaffold. Replace it with counsel-reviewed terms before handling real user data or payments.
        </div>
        <article className="prose-sm flex flex-col gap-4 text-sm leading-relaxed text-ink-900 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mt-4 [&_h2]:text-base [&_h2]:font-bold [&_p]:text-ink-600 [&_li]:text-ink-600">
          {children}
        </article>
      </main>
    </div>
  );
}
