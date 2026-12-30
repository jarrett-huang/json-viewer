# Pro licensing and billing

`pro/` contains proprietary Pro licensing and Stripe billing for jsonviewer.io,
with a one-time paid license. The open-core licensing split is described in
[LICENSE](LICENSE) and the root README's [Licensing section](../README.md#licensing).
The JSON editor, tree and toolbar do not import `pro/`; the navbar and Next.js
route adapters do import its licensing code.

## Purchase flow and code layout

- `/pro` uses `POST /api/checkout/create` to open a one-time Stripe Checkout
  session with Managed Payments enabled.
- `POST /api/stripe/webhook` verifies the Stripe signature against the raw request
  body. Completed and asynchronous-success checkout events retrieve the session,
  verify paid status, payment mode, quantity, price and product, then mint a key
  and email it through Resend. Missing Resend configuration and delivery errors
  return 500 so Stripe can retry.
- `/pro/thank-you?session_id=…` independently retrieves and verifies the purchase
  and checks Redis revocation before displaying the key. Missing or unavailable
  Redis withholds the key. It does not confirm email delivery.
- `/pro/lost-key` submits an email form to `POST /api/license/resend`. The endpoint
  queries Stripe customers using the as-entered and lowercased email, deduplicates
  matches, and scans the latest 1,000 completed checkout sessions for a
  case-insensitive `customer_details.email` match to cover guest checkouts without
  a Customer object. It re-checks paid status, deterministically re-mints the same
  key and re-sends it through the normal fulfillment path. Responses are generic
  to avoid disclosing account existence; requests share the resend rate-limit
  bucket of 5 requests per 10 minutes.

`pro/licensing/` holds the screens, checkout button, browser license state,
key signing/verification, validation handler and Stripe/Resend helpers.
`src/app/pro/**` supplies page adapters; `src/app/api/**` supplies checkout,
webhook and license endpoints. `src/lib/pro-config.ts` defines the displayed
price and development fallback Stripe product/price IDs.

## License keys

Keys are self-validating HMAC-SHA256 signatures. The payload contains a version
and an HMAC derived from `session_id|email`, without personal data or timestamps.
The same purchase re-mints the same key while the signing secret is unchanged;
there is no license database. `POST /api/license/validate` verifies the key.
`usePro` stores it in browser local storage and revalidates after 24 hours.
The response's `activations: 1` is an honor-system placeholder, not a measured
device count.

## Configuration and security

Server-only runtime variables are `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`,
`LICENSE_KEY_SECRET`, `RESEND_API_KEY`, `STRIPE_PRODUCT_ID` and `STRIPE_PRICE_ID`.
Catalog IDs are read at request time and override `pro-config` defaults. Both IDs
are required whenever `NODE_ENV=production` (including production-mode preview
builds); only local development/test can fall back to the existing sandbox IDs.
Select sandbox or live mode with the environment's matching Stripe key and catalog
IDs. Checkout requires Stripe, both production catalog IDs, the license signing
secret, Resend and a Redis URL/token pair before creating a session; the webhook
signing secret is required by the webhook, not checkout. Worker runtime secrets
are configured separately from build-time public flags. Rotating `LICENSE_KEY_SECRET`
invalidates issued keys. Never put a secret in a public `NEXT_PUBLIC_*` variable.

`NEXT_PUBLIC_PRO_ENABLED=true` enables the badge, `/pro` purchase/activation
screen and checkout creation. Unset means off. License validation remains
ungated; the thank-you and lost-key routes are also independent of this flag.

The thank-you `session_id` is a bearer purchase-confirmation credential: never
share the confirmation URL. Licensing and billing logs contain fixed codes only,
never emails, request bodies, keys or secrets. Validation is limited to 20
requests per 10 minutes per IP within each process on Vercel; outside Vercel,
requests share one bucket. Multi-instance limiting needs a shared store.

### Refunds and revocation

Recovery skips revoked keys and keeps searching.

Full refunds add the license key's SHA-256 hash to the Redis set
`pro:revoked-keys:v1`; validation checks this set and revoked keys are not
re-sent. Link an Upstash Redis store via the Vercel Marketplace and configure
`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (preferred), or
`KV_REST_API_URL` and `KV_REST_API_TOKEN` for integrations that inject the legacy
names. The client uses `@upstash/redis`, falling back to the legacy name for each
missing preferred variable. Missing Redis credentials or Redis write errors return
500 from the refund webhook so Stripe retries; logs use fixed codes. Validation
retains its existing signature-only behavior when Redis is unconfigured. Partial refunds do not
revoke licenses. The human issuing the refund enforces the 14-day window;
code does not enforce it. Fair use is a stated policy only.

## Current status and future work

The initial Pro launch is ad-free access for $19.99 USD one-time. Diff/compare
and the other previously listed future tools are included when they ship; they
are not available today. Production Pro remains disabled until Stripe live
checkout, fulfillment and refunds have been verified and launch is approved.
Carbon ads remain enabled for free users. Do not flip the flag as part of launch
preparation.

Reported sandbox verification on November 6, 2026: a sandbox purchase completed,
the webhook fired, the license email arrived and the key validated
on `/pro`.

## Future extension points (not built)

The proposed node-decoration and toolbar slots would add annotations beside tree
labels and new Pro actions after free toolbar actions, starting with diff/compare.
Extensions would receive a read-only JSON snapshot, avoid whole-document parsing
per node, preserve large-payload guards and keep JSON off the network. Only new
Pro actions would be license-gated. These slots are not implemented.
