import type { Instrumentation } from "next";

// Runs once when the server starts (not during `next build`).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { start } = await import("./instrumentation-node");
    await start();
  }
}

/** Next.js has already written the error itself, but not where it happened */
export const onRequestError: Instrumentation.onRequestError = async (error, request, { routePath, routeType }) => {
  const { log } = await import("./lib/log");
  const digest = error && typeof error === "object" && "digest" in error ? String(error.digest) : undefined;
  // Never request.path: links contain tokens
  log.error("REQUEST_FAILED", { route: `${request.method} ${routePath}`, routeType, digest }, { perMinute: 5, about: routePath });
};
