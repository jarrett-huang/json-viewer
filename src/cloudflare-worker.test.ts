/** @jest-environment node */
const mockWithSentry = jest.fn((options: (env: { SENTRY_DSN?: string }) => unknown, handler: unknown) => handler);
jest.mock("@sentry/nextjs/cloudflare", () => ({
  withSentry: (...args: Parameters<typeof mockWithSentry>) => mockWithSentry(...args),
}));
jest.mock("../.open-next/worker.js", () => ({
  __esModule: true,
  default: { fetch: jest.fn() },
}), { virtual: true });

import { serverSentryPrivacy } from "./sentry-server-privacy";

test("wraps OpenNext with optional request-scoped Sentry and shared privacy hooks", async () => {
  const { default: worker } = await import("../worker");
  const [options, handler] = mockWithSentry.mock.calls[0];
  expect(worker).toBe(handler);
  expect(options({})).toMatchObject({ enabled: false, dataCollection: { userInfo: false, httpBodies: [] } });
  expect(options({ SENTRY_DSN: "https://public@example.com/1" })).toMatchObject({
    dsn: "https://public@example.com/1",
    enabled: true,
    ...serverSentryPrivacy,
  });
});
