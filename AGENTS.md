# Agent Instructions

## Project Overview

JSON Viewer is a Next.js app for editing, validating, formatting, minifying, and exploring JSON. The main user experience is split between a Monaco-powered editor and an interactive tree viewer.

## Important Commands

Use these commands when validating changes:

```bash
npm run lint
npm run test:ci
npm run build
```

For focused UI/CUJ coverage:

```bash
npm run test:cuj
```

For browser coverage:

```bash
npm run test:e2e
```

For the Cloudflare Workers preview (Wrangler login required):

```bash
npm run build:cloudflare
npm run preview:cloudflare
npm run deploy:cloudflare:preview
PLAYWRIGHT_BASE_URL=https://json-viewer-preview.jarethuang.workers.dev npm run test:e2e -- --project=chromium
```

The default Wrangler config deploys `json-viewer-preview` on workers.dev.
The `production` environment deploys `json-viewer` on `jsonviewer.io` through a
Workers Custom Domain. Build production with `npm run build:cloudflare -- --env production`
and deploy with `npm run deploy:cloudflare:production` as a manual fallback.
Workers Builds was connected on Dec 30, 2026. Pushes to `main` automatically
build and deploy production. The build command injects the `NEXT_PUBLIC_*` ads
variables only on `main`; preview builds keep ads off and upload to
`json-viewer-preview`.
Keep Workers on the Free
tier; never enable Workers Paid without explicit approval. Pro stays disabled.
Rollback: remove the production Custom Domain and restore the DNS-only apex A
record to `76.76.21.21`. Preserve all email DNS records; no `www` record is configured.
Keep `minify: true` to reduce
startup work and `keep_names: false` for next-themes' serialized browser script.
Do not enable Workers Paid or change DNS as part of preview work.
Secrets are configured separately on the Worker; `.env.local` is not uploaded.
Sentry's browser DSN is baked in at build time; server reporting additionally
needs the `SENTRY_DSN` Worker secret. Workers uses the request-scoped wrapper in
`worker.ts`, with shared privacy controls in `src/sentry-server-privacy.ts`.
License throttling remains in-memory per isolate, not a global distributed limit.

Playwright may require installed browser binaries. If Firefox/WebKit are missing locally, Chromium-only checks can still be useful, but mention the limitation.

For manual performance benchmarking against a running app:

```bash
npm run benchmark -- --base-url=http://127.0.0.1:3000 --runs=10 --payloads=1,5,10
```

CI runs `npm run benchmark:ci` as a production smoke benchmark after `npm run build`. Keep that CI benchmark small and avoid strict timing budgets unless the user explicitly asks for performance gates; browser timings are hardware- and load-dependent.

## Repo Structure

```text
src/app/                         Next.js app routes, layout, API routes, and tests
src/components/json-viewer/      Main JSON editor, tree viewer, toolbar, workers, and utilities
src/components/nav-bar/          Navigation bar and app information overlay
src/components/theme/            Theme provider and light/dark/system mode toggle
src/components/notification/     User notification wrapper and styles
src/models/                      Shared app copy and descriptions
src/utils/                       Shared utility helpers
e2e/                             Playwright end-to-end coverage
```

## Implementation Notes

- Carbon Ads was approved Dec 30, 2026 by Roger Byrne for the jsonviewer.io cover
  zone (15390). Production enables ads; other environments default off.
  PR #84 (EthicalAds) is not used or merged.
- Copy the dashboard tag's `serve` value into
  `NEXT_PUBLIC_CARBON_ZONE_ID` (the name refers to the serve code, not a numeric
  legacy `zoneid`) and its `placement` value into `NEXT_PUBLIC_CARBON_PLACEMENT`.
  Both default to absent; either missing means no slot and no network request.
  The approved tag uses `serve=CWBIC5QE&placement=jsonviewerio&format=cover`.
  Keep `format=cover`. The BuySellAds dashboard tag originally instructed a
  280px minimum container height. Below 1024px, PR #96 previews a content-sized
  slot around 150px tall for a standard creative and targets at most 160px at
  375px and 390px widths. Longer creatives can grow the slot. Carbon confirmation
  for the shorter mobile container is open and should be obtained before merge.
  The desktop rail is 164 × 380px for a standard creative.
- `NEXT_PUBLIC_*` values are build-time settings: rebuild/redeploy after changing
  them. Roll back by setting `NEXT_PUBLIC_ADS_ENABLED=false` and redeploying.
  Production public values are also recorded in `wrangler.jsonc`; pass them in
  the build environment when running the production OpenNext build.
- The one static Carbon unit sits at the top right beside the editor at desktop
  widths >=1024px, preserving editor height and leaving its controls unobstructed.
  On narrower screens with an ad, the document snaps between the initial
  ad view and an editor workspace sized to 100dvh minus the sticky navbar.
  Edit/View snaps directly below the navbar. The ad stays in normal flow and
  its top must stay within 3x the viewport height from the page top. No ad
  refresh, other ad network, or hidden Carbon attribution. Confirm placement and the
  desktop unfilled-slot support banner with Carbon:
  https://www.carbonads.net/placement-policy (1366x768 initial visibility).
- The ad waits for saved-license restoration. Pro and cached-valid licenses
  (including those awaiting revalidation) load no ad code. Storage read failure
  suppresses ads conservatively. Existing requests made before a free user upgrades
  cannot be undone; upgrading removes the slot and cancels pending insertion.
- For eligible free users on desktop, a script error or five seconds without a
  creative collapses the rail and shows the donation banner, respecting saved
  dismissal. A creative takes precedence, including a late fill, and the tag is
  inserted once per page load. On mobile, an unfilled slot stays reserved and the
  banner stays hidden. With ads enabled, missing IDs and Pro also suppress the
  banner. Text-only footer links remain ordinary in-house links.
- Privacy copy discloses conditional Carbon loading and third-party page access;
  do not claim the script is sandboxed or that editor content is inaccessible.

- Sentry error reporting is optional. Set `SENTRY_DSN` at build time (for the browser bundle) and runtime (for server/edge reporting). It is a public ingestion DSN, not an auth token. Without it, SDK initialization is skipped. Tracing, replay, and source-map uploads are not enabled.
- Sentry uses `src/instrumentation.ts` for server/edge initialization and the native `src/instrumentation-client.ts` entry point in Next.js 15.3+, for browser initialization.

- Monaco editor setup lives in `src/components/json-viewer/json-viewer-editor/JsonViewerEditor.tsx`.
- Tree rendering lives in `src/components/json-viewer/json-viewer-tree/JsonViewerTree.tsx`.
- Large JSON performance thresholds live in `src/components/json-viewer/utils/jsonPerformanceUtils.ts`.
- JSON parsing is delegated to `src/components/json-viewer/workers/jsonParse.worker.ts` when workers are available.
- URL sharing is intentionally skipped for large payloads. Do not remove that guardrail casually.
- Large arrays are chunked into 100-item groups to keep tree expansion responsive.
- Expand-all is intentionally disabled for very large trees.

## Styling

- Use CSS pixel sizes for typography, spacing, radii, icons, and controls. The
  Tailwind sizing scales are converted to pixels in `tailwind.config.js`.
- Never tie the root font size or text sizes to viewport units. Use the 768px
  breakpoint for explicit mobile control adjustments instead of scaling the UI.
- Keep percentages, flex/grid fractions, and viewport heights for fluid layout;
  keep unitless line heights and font-relative tracking for typography. These
  express relationships rather than scaling the entire interface.
- Border radii live in `src/styles/radii.json`: `control` (8px) for buttons,
  inputs, focus outlines, and tree highlights; `surface` (12px) for cards and
  panels; `compact` (4px) for inline code and tooltips; `full`/`circle` for pills
  and circular shapes. Use semantic Tailwind utilities or CSS `theme()` lookups,
  and import the same tokens for inline styles and email HTML. Avoid breakpoint
  overrides and one-off radius values. SVG badge arcs follow their viewBox geometry.
- Editor and tree content fill the remaining space with flex layout. Do not
  duplicate toolbar sizes in height calculations.

## Testing Guidance

- Use Jest for utility, component, and CUJ regression tests.
- Use Playwright for browser-only behavior such as Monaco rendering, stacking order, keyboard focus, and real layout.
- If a change touches performance logic, add or update tests around `jsonPerformanceUtils` and lazy tree rendering.
- If a change touches the navbar overlay, verify it still appears above Monaco widgets such as the find widget.
- README-only changes do not need app tests unless they modify scripts, release instructions, or benchmark claims.

## Documentation Guidance

- Keep the README concise and user-facing.
- Put maintainer or agent process details in this `AGENTS.md` file instead of the README.
- Outside pull requests are not merged into `pro/`.
- Keep performance claims grounded in measured behavior or explicit implementation details.
- Update `CHANGELOG.md` when preparing a release, not for every ordinary commit.

## Release Management

This app is versioned with SemVer through `package.json`. The current baseline version is `2.0.0`.

Normal commits and pushes must not change the release version. A standard workflow like this does not create a release:

```bash
git add .
git commit -m "Some change"
git push
```

Only run a release script when the user explicitly wants to cut a release.

Before cutting a release:

1. Make the code changes.
2. Run checks:

```bash
npm run lint
npm run test:ci
npm run build
```

3. Update `CHANGELOG.md` with a new version section.
4. Commit the code changes and changelog entry.
5. Choose the correct version bump:

```bash
npm run release:patch   # bug fixes
npm run release:minor   # new features
npm run release:major   # breaking changes
```

Each release script expects a clean working tree, updates `package.json` and `package-lock.json`, creates a version commit, and tags it as `vX.Y.Z`.

Push the release commit and tag with:

```bash
git push --follow-tags
```

Pushing a `vX.Y.Z` tag triggers `.github/workflows/release.yml`, which validates the tag against `package.json`, runs lint/tests/build, and creates a GitHub Release.

## React 19 Compatibility

- `patches/react-notifications+1.7.4.patch` supplies DOM refs to notification transitions because React 19 removed `findDOMNode`. `npm ci` applies it through `postinstall`; retain the patch until the dependency supports React 19. Browser coverage verifies notification display and dismissal.

## PWA

- `npm run build` generates `public/sw.js` from `scripts/service-worker.js` and
  the build's static asset list. OpenNext uses that same build command. Do not
  commit the generated worker or register it in development.
- Cache only the clean root shell and the build-generated static allowlist.
  Never cache API, Carbon, Stripe, third-party requests, or shared JSON URLs.
- Each build gets a new worker/cache identity. Installation calls `skipWaiting`
  and activation calls `clients.claim`; one prior cache remains for open tabs.
  Do not force reload on activation because that would discard editor contents.
- Install suggestions require `beforeinstallprompt`; dismissal is remembered.
- CI runs production PWA offline coverage after the build. Locally, use
  `PLAYWRIGHT_PRODUCTION=true npm run test:e2e -- e2e/pwa.spec.ts --project=chromium`
  with a production server, or let Playwright start one on its default port.
