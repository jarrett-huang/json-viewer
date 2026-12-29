export async function register() {
  // Workers owns its request-scoped client through withSentry in worker.ts.
  if (process.env.JSON_VIEWER_RUNTIME === 'cloudflare' || !process.env.SENTRY_DSN) return;

  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('../sentry.server.config');
  }
  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('../sentry.edge.config');
  }
}
