import * as Sentry from "@sentry/node";

let initialized = false;

/**
 * No-op unless SENTRY_DSN is set — local dev and anyone who hasn't wired up
 * a Sentry project yet get normal console/pino logging with zero behavior
 * change. Called before Nest bootstraps in both main.ts and worker.ts so
 * startup crashes in either process are also captured.
 */
export function initSentry() {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? "development",
    tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 0,
  });
  initialized = true;
}

export function captureException(error: unknown) {
  if (!initialized) return;
  Sentry.captureException(error);
}
