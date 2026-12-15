# Map Maker Site Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public, parchment-styled landing page for Map Maker whose tester gate hands the private Mac and Windows installers only to people holding a valid personal code.

**Architecture:** A static page built with Vite (`index.html`, `src/`, `public/`) plus Cloudflare Pages Functions under `functions/` for the gate. Codes, usage and failure counts live in one Workers KV namespace (`TESTERS`). The functions read the app repo's private GitHub releases with a read-only token and answer downloads with a 302 to GitHub's short-lived signed address.

**Tech Stack:** TypeScript, Vite 8, Vitest 5, Playwright 1.63.0, Cloudflare Pages Functions with `@cloudflare/workers-types`, `marked` (build time only), `@fontsource` fonts. Node 22, ESM (`"type": "module"`).

**Spec:** `docs/superpowers/specs/2026-12-15-landing-page-design.md`. The visual and copy reference is `docs/mockup/parchment-mockup-b.html` (mockup B); the guide text is `content/tester-guide.md`.

## Global Constraints

- Work on branch `landing-page` of `ariffrahimin/map-maker-site`; Task 9 works on branch `release-builds` of `ariffrahimin/roll20-map-maker`. Never commit to `main` in either repo.
- Commit as: `GIT_COMMITTER_NAME=Claude GIT_COMMITTER_EMAIL=noreply@anthropic.com git -c user.name="ariffrahimin" -c user.email="ariffrahimin@users.noreply.github.com" commit ...`. Every message ends with the two lines `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01RVSYaqn6wJW9fzXyDQh4nq`. No model names anywhere else.
- Never commit secrets, real tester codes, tokens or a `.dev.vars` file. No `wrangler.toml` (it would override the dashboard's bindings).
- Pin `@playwright/test` to `1.63.0` (the app repo's version; the browser in this environment matches it). Run Playwright with `--trace off`.
- Env bindings, exact names: KV `TESTERS`; secrets `GITHUB_TOKEN`, `SESSION_KEY`; variable `APP_REPO` (value `ariffrahimin/roll20-map-maker`).
- KV keys, exact: `code:<CODE>` → tester name (plain text); `use:<CODE>` → JSON `{"first": iso, "last": iso, "downloads": n}`; `fail:<ip>` → JSON `{"count": n, "until": epochSeconds}`.
- Code format after normalising: `^[A-Z]{2,12}-[A-Z]{2,12}-[0-9]{4}$`.
- Lockout: 10 or more failures from one `CF-Connecting-IP` within 10 minutes of the first → 429.
- Session cookie `mm_session`, `HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000` (30 days), value `<CODE>.<expiresAtMs>.<base64url HMAC-SHA-256 of "<CODE>.<expiresAtMs>" with SESSION_KEY>`.
- Release cache: 5 minutes. Download addresses are never cached.
- GitHub requests send `Authorization: Bearer <GITHUB_TOKEN>`, `User-Agent: map-maker-site`, `X-GitHub-Api-Version: 2022-11-28`.
- Every API response carries `Cache-Control: no-store`.
- Visitor-facing messages, exact: wrong code "That code isn't known here. Check it and try again."; lockout "Too many tries. Wait ten minutes and try again."; not ready "The downloads aren't ready yet. Please try again later."; no code "No code? Ask the game master who invited you."
- Footer, exact: "Map Maker, a battle-map painter in early testing." and "Not affiliated with Roll20." No Dungeons & Dragons names or logos; no invented stats, quotes or features.
- Palette: parchment #f6ecd4 / #eadbb8 / #d9c59a, ink #2b2118, secondary ink #4a3b2c, rubric red #8e2b1f (hover #5f1c14). Text contrast ≥ 4.5:1; touch targets ≥ 44 px. Fonts self-hosted, no requests to Google.
- The tester's name is untrusted text: insert it with `textContent`, never `innerHTML`.

## Review Focus

1. A tester whose code is deleted while their page is still open clicks Download → the 401 page, never a file (Task 4).
2. The newest release is still building (only the `.dmg` attached) → the previous complete release is served; with none complete, the not-ready message, not an error (Tasks 3 and 4).
3. A tampered, truncated or expired `mm_session` cookie, or one signed with an old `SESSION_KEY` → treated as locked, never a 500 (Task 2).
4. GitHub answers 401 or 5xx (expired token, outage) → 503 not-ready page, the reason logged with `console.error`, and the token never appears in any response body (Tasks 3 and 4).
5. A tester name containing markup such as `<img src=x onerror=alert(1)>` → shown as literal text in the welcome line (Task 7).

---

### Task 1: Project scaffold, code format and code generator

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `functions/_lib/codes.ts`, `tools/words.json`, `tools/make-codes.mjs`
- Test: `tests/unit/codes.test.ts`

**Interfaces:**
- Produces: `normalizeCode(input: string): string | null` in `functions/_lib/codes.ts`; npm scripts `test` (`vitest run`), `typecheck` (`tsc --noEmit`), `make-codes` (`node tools/make-codes.mjs`). Later tasks extend `test` and add `build`, `test:e2e`.

- [ ] **Step 1: Scaffold.** `package.json` with `"type": "module"`, `"private": true`, engines Node 22; devDependencies `typescript`, `vitest`, `vite`, `@cloudflare/workers-types`, `@playwright/test@1.63.0`. `tsconfig.json`: strict, `moduleResolution: "bundler"`, `types: ["@cloudflare/workers-types"]`, includes `functions`, `src`, `tests`, `tools`. `.gitignore`: `node_modules`, `dist`, `.wrangler`, `.dev.vars`, `test-results`, `playwright-report`, `functions/_lib/guide-html.ts`. Run `npm install`.

- [ ] **Step 2: Write the failing tests** in `tests/unit/codes.test.ts`:

```ts
expect(normalizeCode('EMBER-WYVERN-4821')).toBe('EMBER-WYVERN-4821');
expect(normalizeCode('  ember wyvern 4821\n')).toBe('EMBER-WYVERN-4821');
expect(normalizeCode('ember_wyvern__4821')).toBe('EMBER-WYVERN-4821');
expect(normalizeCode('Ember--Wyvern-4821')).toBe('EMBER-WYVERN-4821');
expect(normalizeCode('')).toBeNull();
expect(normalizeCode('EMBER-WYVERN-482')).toBeNull();
expect(normalizeCode('EMBER-4821')).toBeNull();
expect(normalizeCode('code:EMBER-WYVERN-4821')).toBeNull();
expect(normalizeCode('x'.repeat(500))).toBeNull();
```

and a test "make-codes prints the asked number of distinct valid codes from the word list": run `node tools/make-codes.mjs 25` with `execFileSync`, split lines, expect 25 distinct lines, each `normalizeCode(line) === line`, and both words of each in `tools/words.json`.

- [ ] **Step 3: Run** `npx vitest run tests/unit/codes.test.ts`. Expected: FAIL (module not found).

- [ ] **Step 4: Implement.** `normalizeCode`: trim, upper-case, runs of whitespace, `_` or `-` become one `-`, then the format regex; inputs over 64 characters → `null`. `tools/words.json`: about 200 short (3–7 letters), family-friendly, unambiguous fantasy words (EMBER, WYVERN, RAVEN, …), no duplicates. `make-codes.mjs <count=5>`: prints `WORD-WORD-NNNN` lines using `crypto.randomInt`, two different words, digits zero-padded, all lines distinct.

- [ ] **Step 5: Run** `npm test && npm run typecheck`. Expected: all pass, no type errors.

- [ ] **Step 6: Commit** "Site: scaffold, tester code format and code generator".

### Task 2: Sessions, tester lookup and failure counting

**Files:**
- Create: `functions/_lib/env.ts`, `functions/_lib/session.ts`, `functions/_lib/testers.ts`, `functions/_lib/auth.ts`, `tests/unit/fakeKv.ts`
- Test: `tests/unit/session.test.ts`, `tests/unit/testers.test.ts`

**Interfaces:**
- Consumes: `normalizeCode` (Task 1).
- Produces:
  - `interface Env { TESTERS: KVNamespace; GITHUB_TOKEN: string; SESSION_KEY: string; APP_REPO: string }` (`env.ts`).
  - `signSession(code: string, expiresAtMs: number, key: string): Promise<string>`; `verifySession(value: string, key: string, nowMs: number): Promise<string | null>` (returns the code); `sessionCookie(value: string): string`; `clearSessionCookie(): string`; `readCookie(request: Request, name: string): string | null`; `SESSION_DAYS = 30`.
  - `lookupTester(env: Env, code: string): Promise<string | null>` (the name); `isLockedOut(env: Env, ip: string, nowS: number): Promise<boolean>`; `recordFailure(env: Env, ip: string, nowS: number): Promise<void>`; `recordDownload(env: Env, code: string, now: Date): Promise<void>`.
  - `requireTester(request: Request, env: Env, nowMs: number): Promise<{ code: string; name: string } | null>` (`auth.ts`: cookie → `verifySession` → `lookupTester`).
  - `FakeKv` in `tests/unit/fakeKv.ts`: implements `get`, `put` (honours `expiration` and `expirationTtl` against an injectable clock), `delete`, and exposes its map for assertions.

- [ ] **Step 1: Write the failing tests.**
  - `session.test.ts`: a value from `signSession('EMBER-WYVERN-4821', T + 1000, 'k')` verifies to the code at `T`; returns `null` at `T + 1001`, with key `'other'`, with one character of the signature changed, with the code part changed to `RAVEN-WYVERN-4821`, for `''`, `'a.b'`, `'not-a-cookie'` and a value with four dot-separated parts. `sessionCookie(v)` contains `mm_session=`, `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, `Max-Age=2592000`; `clearSessionCookie()` has `Max-Age=0`. `readCookie` finds `mm_session` among several cookies and returns `null` when absent.
  - `testers.test.ts`: `lookupTester` → `'Sam'` for a stored `code:EMBER-WYVERN-4821`, `null` after it is deleted. Nine `recordFailure` calls leave `isLockedOut` false; the tenth makes it true; at first-failure + 601 s it is false again and the count restarts. `recordDownload` twice → `use:` JSON with `downloads: 2`, `first` from the first call, `last` from the second. `requireTester` → `{code, name}` for a valid cookie and stored code; `null` once the code is deleted (**Review Focus 3**: also `null`, not a throw, for a tampered or expired cookie).

- [ ] **Step 2: Run** `npx vitest run tests/unit/session.test.ts tests/unit/testers.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** with Web Crypto (`crypto.subtle` HMAC-SHA-256; compare with `crypto.subtle.verify`, not string equality). `fail:<ip>` stores `{count, until}` with KV `expiration = until` (first failure + 600 s); a read whose `until` has passed counts as empty.

- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: pass.

- [ ] **Step 5: Commit** "Site: signed sessions, tester lookup and lockout".

### Task 3: Releases from the app repo

**Files:**
- Create: `functions/_lib/releases.ts`
- Test: `tests/unit/releases.test.ts`

**Interfaces:**
- Consumes: `Env` (Task 2).
- Produces:
  - `interface Installer { id: number; name: string; size: number }`; `interface ReadyRelease { version: string; mac: Installer; windows: Installer }`.
  - `pickRelease(releases: GitHubRelease[]): ReadyRelease | null`, where `GitHubRelease` holds the API fields used: `tag_name`, `draft`, `prerelease`, `assets[{id, name, size}]`.
  - `getReadyRelease(env: Env, fetchImpl?: typeof fetch, nowMs?: number): Promise<ReadyRelease | null>` (5-minute cache; throws `ReleaseError` on GitHub failure).
  - `assetRedirect(env: Env, assetId: number, fetchImpl?: typeof fetch): Promise<string>` (GitHub's `Location`; throws `ReleaseError`).
  - `class ReleaseError extends Error`; `resetReleaseCache(): void` (tests only).

- [ ] **Step 1: Write the failing tests** with a fake `fetch` that records requests:
  - `pickRelease`: skips drafts and prereleases; picks the first (newest) release having an asset ending `.dmg` and one matching `/-setup\.exe$/i`; with the newest having only `Map Maker_0.1.1_universal.dmg`, returns 0.1.0 (**Review Focus 2**); returns `null` for `[]` and when no release is complete; `version` is the tag without a leading `v` (`v0.1.0` → `0.1.0`).
  - `getReadyRelease` requests `https://api.github.com/repos/ariffrahimin/roll20-map-maker/releases?per_page=10` with the three headers from Global Constraints; a second call within 5 minutes makes no request; at +301 s it requests again; GitHub 401 or 500 → `ReleaseError` whose message names the status and never contains the token (**Review Focus 4**).
  - `assetRedirect(env, 42)` requests `…/releases/assets/42` with `Accept: application/octet-stream` and `redirect: 'manual'`, returns the `Location` of a 302; a 404 or a 302 without `Location` → `ReleaseError`.

- [ ] **Step 2: Run** `npx vitest run tests/unit/releases.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.** Module-level cache `{ atMs, value }`; failures are not cached.

- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: pass.

- [ ] **Step 5: Commit** "Site: read installers from the app's GitHub releases".

### Task 4: API endpoints

**Files:**
- Create: `functions/_lib/pages.ts`, `functions/api/unlock.ts`, `functions/api/session.ts`, `functions/api/lock.ts`, `functions/api/version.ts`, `functions/api/download/[platform].ts`
- Test: `tests/unit/api.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces (Pages Functions file routing; each exports `onRequestPost` or `onRequestGet` taking `EventContext<Env, string, unknown>`):
  - `POST /api/unlock` body `{"code": string}` → 200 `GateBody` + `Set-Cookie`; 400 bad JSON; 401 `{"error":"unknown"}`; 429 `{"error":"locked"}`.
  - `GET /api/session` → 200 `GateBody` or 401 `{"error":"signed-out"}`.
  - `POST /api/lock` → 204 with `clearSessionCookie()`.
  - `GET /api/version` → 200 `{"version": "0.1.0"}` or 503 `{"error":"not-ready"}`.
  - `GET /api/download/mac|windows` → 302 to GitHub's address; 401 or 503 HTML page; 404 for any other platform.
  - `type GateBody = { name: string; version: string | null; files: { platform: 'mac' | 'windows'; sizeBytes: number }[] }` (empty `files` and `version: null` when no release is ready or GitHub fails).
  - `pages.ts`: `json(body: unknown, status?: number, headers?: HeadersInit): Response`; `htmlPage(title: string, bodyHtml: string, status: number): Response` (parchment page linking `/site.css`, with a link back to `/#gate`).

- [ ] **Step 1: Write the failing tests** calling the handlers with a fake context (`FakeKv`, fake `fetch` injected through a module-level setter or `globalThis.fetch` stub, `CF-Connecting-IP` header):
  - unlock with `" ember wyvern 4821 "` for stored `code:EMBER-WYVERN-4821` = `Sam` → 200, body `{name:'Sam', version:'0.1.0', files:[mac, windows]}`, a `Set-Cookie` that `verifySession` accepts.
  - unlock unknown code → 401 and `fail:` written; ten wrong tries → the tenth and later answers are 429 even for a valid code; bad JSON → 400.
  - unlock while GitHub fails → 200 with `files: []`, `version: null`.
  - session with the cookie → 200 same body; without, or after the code is deleted → 401.
  - lock → 204 and `Max-Age=0`.
  - version → `{version:'0.1.0'}`; with no complete release → 503.
  - download mac with session → 302 to the fake `Location`, `use:` updated; **Review Focus 1**: after deleting `code:` → 401 HTML, no request to the asset URL; no release → 503 HTML containing the not-ready message; GitHub 401 → 503 and `console.error` called, body free of the token (**Review Focus 4**); platform `linux` → 404.
  - every JSON answer has `Cache-Control: no-store`.

- [ ] **Step 2: Run** `npx vitest run tests/unit/api.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** the handlers and `pages.ts`.

- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: pass.

- [ ] **Step 5: Commit** "Site: gate API and download redirects".

### Task 5: The tester guide page

**Files:**
- Create: `tools/build-guide.mjs`, `functions/guide.ts`
- Modify: `package.json` (devDependency `marked`; `test` becomes `node tools/build-guide.mjs && vitest run`; `prebuild` runs `node tools/build-guide.mjs`)
- Test: `tests/unit/guide.test.ts`

**Interfaces:**
- Consumes: `requireTester`, `getReadyRelease`, `htmlPage` (Tasks 2–4).
- Produces: generated, git-ignored `functions/_lib/guide-html.ts` exporting `GUIDE_HTML: string`; `GET /guide` (`functions/guide.ts`, `onRequestGet`).

- [ ] **Step 1: Write the failing tests:** without a session `/guide` → 401 HTML with a link to `/#gate`; with one → 200 HTML containing "Map Maker tester guide", "Discord server", the release version in place of `{{version}}` (and "test build" when no release is ready), and task-list items rendered as checkboxes; `content/tester-guide.md` is not under `dist/` or `public/`.

- [ ] **Step 2: Run** `npm test -- tests/unit/guide.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.** `build-guide.mjs` renders the Markdown with `marked` (GFM on) and writes `export const GUIDE_HTML = <JSON string>;`. The handler wraps it with `htmlPage` and replaces `{{version}}`.

- [ ] **Step 4: Run** `npm test && npm run typecheck`. Expected: pass.

- [ ] **Step 5: Commit** "Site: tester guide behind the gate".

### Task 6: The landing page (look and content)

**Files:**
- Create: `index.html`, `public/site.css`, `public/fonts/*` (woff2 + `OFL.txt` per family), `public/favicon.svg`, `public/og.jpg`, `vite.config.ts`, `playwright.config.ts`
- Modify: `package.json` (devDependencies `@fontsource/im-fell-english`, `@fontsource/im-fell-english-sc`, `@fontsource/crimson-pro`, scripts `dev`, `build` = `vite build`, `test:e2e` = `playwright test --trace off`)
- Test: `tests/e2e/page.spec.ts`

**Interfaces:**
- Consumes: `public/img/showcase-map.webp`, `public/img/editor.webp`, mockup B.
- Produces, for Task 7: in `index.html`, `<section id="gate" data-state="loading">` containing `#gate-locked` (form `#gate-form` with `<input id="code" name="code" autocomplete="off">` labelled "Tester code", `<button id="unlock" type="submit">Break the seal</button>`, `<p id="gate-message" role="status">`), `#gate-unlocked` (`<span id="welcome-name">`, `<a data-download="mac" href="/api/download/mac">`, `<a data-download="windows" href="/api/download/windows">`, `<span data-size="mac">`, `<span data-size="windows">`, `<a href="/guide">Read the tester guide</a>`, `<button id="lock" type="button">Seal it again</button>`), and `#gate-not-ready`; CSS shows exactly the block matching `data-state` (`locked`, `wrong`, `throttled` → `#gate-locked`; `unlocked` → `#gate-unlocked`; `not-ready` → `#gate-unlocked` with `#gate-not-ready` replacing the download buttons; `loading` → `#gate-locked` with the button disabled). Hero version: `<span id="hero-version">test build</span>`.

- [ ] **Step 1: Write the failing e2e tests** against `vite preview` (Playwright `webServer`: `npm run build && npx vite preview --port 4174 --strictPort`), routing `/api/**` to 401 by default:
  - the page has the `<h1>` "Paint the battle map. Drop it into Roll20.", sections `#craft`, `#workshop`, `#gate`, both images with non-empty `alt`, and both footer lines exactly;
  - no request leaves the page's origin (fonts are self-hosted): record `page.on('request')` hosts;
  - at 390 × 844 `document.documentElement.scrollWidth <= 390`, and `#code` and `#unlock` are each ≥ 44 px tall;
  - the header links scroll to their sections (`href="#craft"`, `#workshop`, `#gate`).

- [ ] **Step 2: Run** `npm run test:e2e -- tests/e2e/page.spec.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** the page from mockup B: same order, copy, colours, type sizes and ornaments (double rule under the header, red drop capitals, the rotated "Plate I" frame, the wax-seal SVG). Fluid layout: `max-width: 1120px` container; craft columns `repeat(auto-fit, minmax(300px, 1fr))`; workshop and gate rows wrap. Fonts from the `@fontsource` packages' latin woff2 files copied into `public/fonts/` with their licences, declared in `site.css` with `font-display: swap`. Favicon: the wax-seal mark; `og.jpg`: a 1200 × 630 crop of the showcase map. Title "Map Maker — battle maps for Roll20", meta description, Open Graph tags.

- [ ] **Step 4: Run** `npm run test:e2e -- tests/e2e/page.spec.ts`. Expected: PASS. Take one full-page screenshot at 1440 wide and one at 390 wide (deviceScaleFactor 1) and compare them with the mockup by eye; fix clear differences.

- [ ] **Step 5: Commit** "Site: parchment landing page".

### Task 7: Gate behaviour in the page

**Files:**
- Create: `src/main.ts`, `src/format.ts`
- Modify: `index.html` (load `src/main.ts` as a module)
- Test: `tests/unit/format.test.ts`, `tests/e2e/gate.spec.ts`

**Interfaces:**
- Consumes: Task 4's endpoints and `GateBody`; Task 6's element ids and `data-state` values.
- Produces: `formatSize(bytes: number): string` (`Math.round(bytes / 1048576) + ' MB'`).

- [ ] **Step 1: Write the failing tests.**
  - `format.test.ts`: `formatSize(22769251)` → `'22 MB'`; `formatSize(21281846)` → `'20 MB'`; `formatSize(0)` → `'0 MB'`.
  - `gate.spec.ts`, with `/api/**` mocked per test:
    - session 401 → `data-state="locked"`; `/api/version` `{version:'0.1.0'}` → `#hero-version` reads "test build 0.1.0"; version 503 → "test build".
    - typing `ember wyvern 4821` and pressing Enter posts `{"code":"ember wyvern 4821"}` to `/api/unlock`; a 401 answer → `data-state="wrong"`, `#gate-message` shows the wrong-code message, the input keeps its text and focus; 429 → `throttled` and the lockout message.
    - a 200 `GateBody` → `unlocked`, "The seal is broken. Welcome, Sam.", both download links present, sizes "22 MB" and "20 MB", the guide link.
    - **Review Focus 5**: name `<img src=x onerror=alert(1)>` → that exact text in `#welcome-name` and no `img` inside it.
    - session 200 on load → opens `unlocked` without typing.
    - 200 with `files: []` → `not-ready` with the not-ready message and no download links.
    - "Seal it again" → `POST /api/lock`, then `locked` with an empty input.
    - a network failure on unlock → `#gate-message` shows the not-ready message, the state stays usable.

- [ ] **Step 2: Run** `npx vitest run tests/unit/format.test.ts` and `npm run test:e2e -- tests/e2e/gate.spec.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** `main.ts`: on load, fetch `/api/session` and `/api/version` in parallel; submit handler posts JSON with `credentials: 'same-origin'`; a single `render(state, body?)` sets `data-state`, texts (`textContent` only) and sizes; the unlock button is disabled while a request runs.

- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run test:e2e`. Expected: all pass.

- [ ] **Step 5: Commit** "Site: tester gate in the page".

### Task 8: README, CI and a local end-to-end check

**Files:**
- Create: `README.md`, `.github/workflows/ci.yml`

- [ ] **Step 1: Write `README.md`**: what the site is; local development (`npm install`, `npm run dev`, tests); the one-time Cloudflare setup exactly as the spec's "Setup the owner does once" (dashboard path for connecting the repo, build command `npm run build`, output `dist`, binding KV `TESTERS`, secrets `GITHUB_TOKEN` and `SESSION_KEY` with `openssl rand -base64 48` to make the key, variable `APP_REPO`); how to make the fine-grained token (only `roll20-map-maker`, Contents: read-only, an expiry date to note); managing testers (`npm run make-codes -- 5`, adding `code:<CODE>` keys with the friend's name, deleting to revoke, reading `use:` keys); releasing a new app version (Task 9's flow); what testers see.

- [ ] **Step 2: Write `.github/workflows/ci.yml`** mirroring the app repo's CI: on push and pull_request; Node 22 with npm cache; `npm ci`, `npm run typecheck`, `npm test`, `npx playwright install --with-deps chromium`, `npm run test:e2e` with `CI: 'true'`, upload `test-results/` on failure.

- [ ] **Step 3: Local check with Wrangler.** `npm run build`, then `npx wrangler pages dev dist --kv TESTERS --binding SESSION_KEY=local-test-key APP_REPO=ariffrahimin/roll20-map-maker GITHUB_TOKEN=invalid` (wrangler as a one-off `npx`, not a dependency). Seed `code:TEST-RAVEN-0001` = `Local` in that local KV (`npx wrangler kv key put --local --namespace-id TESTERS`, or this Wrangler version's equivalent; if seeding fails, report it rather than adding a test-only route). In a browser (Playwright script) unlock with `test raven 0001`, expect the welcome line and the not-ready message (the token is invalid), then `/guide` loads, then "Seal it again" locks. Expected: all as described. Record the result in the commit message; delete `.wrangler/`.

- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run test:e2e`. Expected: pass. Push the branch and confirm the CI run is green with `gh run list --branch landing-page`.

- [ ] **Step 5: Commit** "Site: README, CI and setup guide".

### Task 9: Release builds in the app repo

**Files (repo `ariffrahimin/roll20-map-maker`, branch `release-builds` from `main`):**
- Modify: `.github/workflows/build.yml`, `README.md` (the "Installing" paragraph about tags)

- [ ] **Step 1: Edit `build.yml`:** triggers `workflow_dispatch` and `release: types: [published]` (remove `push: tags`). The `tauri-action` step gets `releaseId: ${{ github.event_name == 'release' && github.event.release.id || '' }}` and loses `tagName`, `releaseName` and `releaseDraft`. The artifact upload step stays. README: replace the "Pushing a tag such as v0.1.0…" paragraph with the release flow (Releases → Draft a new release → new tag `vX.Y.Z` → Publish; installers are attached about 20 minutes later; the tester site serves them once both are there).

- [ ] **Step 2: Verify:** `python3 -c "import yaml,sys; w=yaml.safe_load(open('.github/workflows/build.yml')); on=w[True] if True in w else w['on']; assert set(on)=={'workflow_dispatch','release'}, on; assert on['release']['types']==['published']; s=[x for x in w['jobs']['build']['steps'] if 'tauri-action' in str(x.get('uses',''))][0]['with']; assert 'releaseId' in s and 'releaseDraft' not in s and 'tagName' not in s; print('ok')"`. Expected: `ok`. Then run the workflow by hand on the branch (`gh api -X POST repos/ariffrahimin/roll20-map-maker/actions/workflows/build.yml/dispatches -f ref=release-builds`) and confirm both jobs succeed (manual runs must still work).

- [ ] **Step 3: Commit** "Build installers when a release is published" and push `release-builds`. Do not merge; the owner merges it and tries the first real release.
