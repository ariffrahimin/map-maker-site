# Map Maker landing page and tester downloads: design

Date: 2026-12-15. Status: draft for the owner's review.

## Intent

Map Maker is a desktop battle-map painter (Mac and Windows) whose selling point is easy import into
Roll20. It lives in the private repo `ariffrahimin/roll20-map-maker`. Version 0.1.0 is about to go to
a small group of the owner's game-master friends for user acceptance testing.

This repo, `ariffrahimin/map-maker-site`, is the website for that test:

- a public landing page that shows the app off, in a fantasy "illuminated parchment" look;
- a **tester gate**: only people holding a personal tester code can download the installers and read
  the tester guide.

Why: the owner wants the test to feel like a real launch and keep the unfinished build away from
strangers, while knowing who has it and being able to cut one person off without disturbing anyone.

## Goals

1. A landing page anyone can open: what Map Maker is, how it works, a real map and the real editor.
2. One code per tester. A valid code unlocks the Mac and Windows downloads and the tester guide.
3. The installers are never public. They stay in the app repo's private GitHub releases and are
   handed out only after a code check on the server.
4. The owner manages testers without code changes: add a code, delete a code, see when each code
   was last used and how many downloads it made.
5. New app versions reach testers by publishing a GitHub release in the app repo; the site always
   offers the newest release that has both installers.
6. Works on phones and tablets as well as desktops (testers may open the link on a phone first).

## Non-goals

- Accounts, sign-up, email, payments, analytics or tracking scripts.
- An admin page. The owner manages codes in the Cloudflare dashboard.
- Automatic app updates.
- Hosting the installers anywhere but GitHub releases.

## Anti-goals (failure even if it "works")

- An installer that can be downloaded without a valid code, or by a code that has been deleted.
- Valid codes, the GitHub token, or the download addresses appearing in the page source or the repo.
- A download link that keeps working for long after it is shared.
- Anything that suggests the site is connected to Roll20, or that uses Dungeons & Dragons names,
  logos or trade dress. The look is generic fantasy; the footer says "Not affiliated with Roll20."
- Invented facts: no made-up stats, testimonials or features the app doesn't have.

## Constraints

- **Hosting: Cloudflare Pages** (free plan) with **Pages Functions** for the server side and one
  **Workers KV** namespace for codes and usage. The owner connects the repo in the Cloudflare
  dashboard; every push to `main` deploys.
- **GitHub access:** one fine-grained personal access token owned by the owner, scoped to
  `ariffrahimin/roll20-map-maker` only, permission **Contents: read-only**. Stored as a Cloudflare
  secret, never in the repo.
- **App repo is private.** The site reads releases through the GitHub REST API with that token.
- **Tooling:** TypeScript, Vite for the static page (same as the app), Vitest for unit tests,
  Playwright for browser tests. Node 22.
- **Fonts self-hosted** (no requests to Google from testers' browsers): IM Fell English, IM Fell
  English SC, Crimson Pro, via the `@fontsource` packages or downloaded files with their licences.
- **Commit identity and messages** follow the owner's rules for the app repo (author ariffrahimin,
  committer Claude), with the same trailers.

## Approaches considered

Gating (the owner chose 1):

1. **One code per tester, checked on the server (chosen).** A Pages Function checks the code against
   KV and hands out a short-lived GitHub download address. Per-tester revocation and usage, installers
   stay private. Needs a GitHub token and a few dashboard clicks.
2. **Cloudflare Access with email one-time PIN.** No code to write and strongest, but testers are
   identified by email rather than a code the owner hands out.
3. **Password checked only in the browser.** Simplest, but anyone reading the page source or holding
   the file link gets past it.

Look (the owner chose B from three mockups: A candlelit tome, B illuminated parchment,
C cartographer's table). The approved mockup is artboard B in
https://claude.ai/artifact/LE8H7sfGYVmJJLEkJLAfva and is the visual reference for the build.

## What visitors see

One page, top to bottom (copy as in mockup B, which is the source of truth for wording):

1. **Header bar:** "Map Maker" wordmark (IM Fell English SC); links: The Craft, The Workshop,
   Tester Gate; a double rule under it.
2. **Hero:** small red line "Here beginneth a new tool for game masters"; headline "Paint the battle
   map. Drop it into Roll20."; italic subline; red button "Enter the tester gate" (scrolls to the gate)
   and "For Mac & Windows · test build 0.1.0" (the version comes from `GET /api/version`, below;
   the line reads "For Mac & Windows · test build" if that fails);
   the showcase map as "Plate I", slightly rotated, in a double-ruled frame.
3. **Of the Craft:** three columns (the land / the furnishing / the sending) with red drop capitals.
4. **Of the Workshop:** short text beside the editor screenshot.
5. **The Tester Gate:** a parchment letter with a red wax seal (inline SVG).
   - Locked: "Tester code" field, "Break the seal" button, "No code? Ask the game master who
     invited you."
   - Wrong code: the field stays, with "That code isn't known here. Check it and try again."
     Too many tries: "Too many tries. Wait ten minutes and try again."
   - Unlocked: "The seal is broken. Welcome, <tester name>." Buttons "Download for Mac" and
     "Download for Windows", a line with version and sizes, a "Read the tester guide" link, and
     "Seal it again" (signs out on this browser).
   - Already unlocked on this browser (cookie still valid and code still in KV): the page opens with
     the gate unlocked.
6. **Footer:** "Map Maker, a battle-map painter in early testing." and "Not affiliated with Roll20."

Palette (from the mockup): parchment #f6ecd4 / #eadbb8 / #d9c59a, ink #2b2118, secondary ink #4a3b2c,
rubric red #8e2b1f (hover #5f1c14). All text meets 4.5:1 on its background. Touch targets ≥ 44 px.
At phone width the header links wrap, the craft columns stack, and the gate field and button stack.

The **tester guide** is its own page, `/guide`, in the same look, only reachable with a valid session
(below). Its content is `content/tester-guide.md` in this repo (copied from the owner's "Map Maker 0.1.0 —
tester guide" doc), rendered at build time or by the function. Two placeholders are filled in when it
is served: `{{version}}` (the release tag without the `v`) and `{{reportTo}}`, which comes from the
Pages variable `REPORT_TO` (open question 1). The Markdown must not be in the public `dist` output.

**Source material in this repo:** `docs/mockup/parchment-mockup-b.html` is mockup B's source (layout,
copy, colours, sizes); `public/img/` holds the two images; `content/tester-guide.md` the guide.

## How the gate works

### Codes

- Format: two words and four digits, `WORD-WORD-NNNN`, upper case (for example
  `EMBER-WYVERN-4821`), from a fixed list of about 200 short, unambiguous fantasy words. Roughly
  200 × 200 × 10 000 = 400 million combinations.
- Input is forgiving: trimmed, upper-cased, and spaces or underscores turned into hyphens before
  checking.
- A script, `npm run make-codes -- <count>`, prints new codes. Codes are never committed.

### KV layout (namespace bound as `TESTERS`)

| Key | Value | Written by |
|---|---|---|
| `code:<CODE>` | The tester's name, plain text, e.g. `Sam` | The owner, in the dashboard |
| `use:<CODE>` | JSON `{"first": iso, "last": iso, "downloads": n}` | The function |
| `fail:<ip>` | Count of wrong codes, expires 10 minutes after the first | The function |

Adding a tester = add a `code:` key. Removing = delete it; the tester's next page load, guide view or
download fails at once.

### Session

- `POST /api/unlock` with `{ "code": "..." }`:
  - 10 or more failures from this IP in the last 10 minutes → 429 (10, not 5, because testers on
    one home network or phone carrier share an address), gate shows "Too many tries";
  - code not in KV → 401, `fail:<ip>` incremented;
  - code in KV → 200 with `{ name, version, files: [{ platform: "mac"|"windows", sizeBytes }] }`
    and a cookie `mm_session` = code + expiry, signed with HMAC-SHA-256 using the secret
    `SESSION_KEY`; `HttpOnly`, `Secure`, `SameSite=Lax`, 30 days.
- `GET /api/version` (public, no session) → `{ "version": "0.1.0" }` for the release the downloads
  would serve, or 503. Cached with the release lookup (5 minutes), so a visit costs no GitHub call
  most of the time; it reveals only the version string.
- `GET /api/session` → the same 200 body if the cookie is valid and the code is still in KV,
  otherwise 401 (page shows the locked gate).
- `POST /api/lock` → clears the cookie.
- Every endpoint that needs a session re-checks the code in KV, so deleting a code works at once.

### Downloads

- `GET /api/download/mac` and `GET /api/download/windows`, plain links, session cookie required
  (401 page otherwise, in the site's look, with a link back to the gate).
- The function finds the newest **published** release of `APP_REPO` (not draft, not prerelease) that
  has both a `.dmg` asset and a Windows setup `.exe` asset (Tauri's NSIS installer, which installs
  per user without an administrator prompt). If the newest release lacks them (still building), it
  falls back to the next newest that has both.
- It asks GitHub for the asset with `Accept: application/octet-stream` and `redirect: "manual"`,
  and answers the browser with a 302 to the `Location` GitHub returns: a signed address that expires
  within minutes. The token never leaves the function.
- It records the download in `use:<CODE>`.
- Release lookups may be cached in memory or in KV for up to 5 minutes; download addresses are never
  cached.

### Errors

- GitHub unreachable, token missing or rejected, or no release with both installers: the gate shows
  "The downloads aren't ready yet. Please try again later." and the function logs the reason
  (visible in Cloudflare's logs); never a stack trace to the visitor.

## Releasing a new app version (change in the app repo, part of this work)

This build also changes `roll20-map-maker/.github/workflows/build.yml`, on its own branch in that repo:
it gains a `release: types: [published]` trigger and drops the `push: tags` trigger (no `v*` tag has
ever been pushed, so nothing depends on it). On a release event, `tauri-action` uploads to that
release by `releaseId: ${{ github.event.release.id }}` and creates no release of its own
(`releaseDraft` and the tag-push `tagName`/`releaseName` logic go). Manual runs
(`workflow_dispatch`) still only upload workflow artifacts. The owner's flow becomes:

1. GitHub → roll20-map-maker → Releases → Draft a new release → new tag `v0.1.1` → Publish.
2. The workflow builds both installers (about 20 minutes) and attaches them to that release.
3. The site starts offering them as soon as both are attached.

`workflow_dispatch` stays for test builds that are not released. The tester guide's version line and the
page's version come from the release tag.

## Images

- `public/img/showcase-map.webp`: "The Crossing Inn", a 24 × 16 map painted in the app's test build
  with the starter art and exported at 100 px per square, scaled to 1680 × 1120.
- `public/img/editor.webp`: the editor at 1440 × 900 with that map open.
- Both are in `public/img/`; `tools/make-showcase.mjs` makes them again from a checkout of the app
  repo (its header says how).
- Open Graph image and favicon: a crop of the map and the wax-seal mark.

## Testing

- **Unit (Vitest):** code normalising; unlock success, unknown code, revoked code; the failure counter
  and its 10-minute window; cookie signing and rejection of a tampered or expired cookie; release
  selection (newest complete release, fallback, none); the download redirect (302 to GitHub's
  `Location`, usage recorded); error answers when GitHub fails. KV and `fetch` are faked.
- **Browser (Playwright):** with the API mocked by route interception, the locked, wrong-code,
  too-many-tries and unlocked gate states; "Seal it again"; the page opening already unlocked; phone
  width (390 px) layout without horizontal scrolling; the guide page refusing without a session.
- **CI:** GitHub Actions runs both on every push.
- **By hand after first deploy:** one real unlock and download of each installer on the live site.

## Setup the owner does once (documented step by step in the README)

1. Cloudflare account (free) → Workers & Pages → Create → Pages → connect `map-maker-site`;
   build command `npm run build`, output folder `dist`.
2. Create a KV namespace and bind it to the project as `TESTERS`.
3. Make the GitHub token (fine-grained, only `roll20-map-maker`, Contents read-only) and add it as
   the secret `GITHUB_TOKEN`; add `SESSION_KEY` (any long random string; the README gives a command
   to make one) and the variables `APP_REPO` = `ariffrahimin/roll20-map-maker` and `REPORT_TO` (where testers send
   reports, as it should read in the guide).
4. Publish the `v0.1.0` release in the app repo (see Releasing).
5. Make codes with `npm run make-codes`, add them as `code:` keys with each friend's name, and send
   each friend the site address and their code.

The site address is `<project>.pages.dev` to start; a custom domain is optional and later.

## Left to the builder

- File layout, function routing and how the guide Markdown is rendered.
- The word list for codes (short, unambiguous, family-friendly fantasy words).
- Exact responsive breakpoints and small visual refinements that stay true to mockup B.
- Whether release lookups are cached in memory or KV.

## Calls made by the designer (the owner can overrule)

- Public `GET /api/version` so the hero shows the real version without a deploy per release.
- Lockout after 10 wrong codes per address in 10 minutes, not 5.
- The app-repo workflow change is in scope and uses the release's id.
- Windows testers get the setup `.exe`, not the `.msi`.

## Open questions for the owner

1. Where testers send reports (Discord channel, chat or form): goes into the tester guide through
   `REPORT_TO`.
