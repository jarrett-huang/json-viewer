import { serverSentryPrivacy } from "./sentry-server-privacy";

test("removes request content and credentials from server and Workers events", () => {
  const event = serverSentryPrivacy.beforeSend({
    request: {
      url: "https://jsonviewer.io/?json=PRIVATE&theme=dark",
      data: { key: "secret-license", email: "private@example.com" },
      query_string: "json=PRIVATE",
      cookies: { session: "secret" },
      headers: { authorization: "Bearer secret", "stripe-signature": "secret" },
    },
    user: { ip_address: "192.0.2.1" },
    exception: { values: [{ value: 'Invalid regular expression: /{"private":"data"}/' }] },
  });
  expect(event).toEqual({
    request: { url: "https://jsonviewer.io/?theme=dark" },
    exception: { values: [{ value: "Invalid regular expression [redacted]" }] },
  });
});
