import * as Sentry from "@sentry/nextjs/cloudflare";
import { serverSentryPrivacy } from "./src/sentry-server-privacy";
// @ts-ignore OpenNext generates this module during build:cloudflare.
import handler from "./.open-next/worker.js";

export default Sentry.withSentry(
  (env: { SENTRY_DSN?: string }) => ({
    dsn: env.SENTRY_DSN,
    enabled: Boolean(env.SENTRY_DSN),
    ...serverSentryPrivacy,
  }),
  handler,
);
