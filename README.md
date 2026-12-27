# Map Maker site

The landing page for Map Maker, a battle-map painter in early testing. It is a parchment-styled
static page (Vite) plus Cloudflare Pages Functions that guard the downloads. The Mac and Windows
installers come from the GitHub releases of the app repo (`ariffrahimin/roll20-map-maker`).
A tester who enters a valid personal code gets a session cookie, and the site then redirects their
download to GitHub's short-lived signed address. The app repo is public, so its releases page also offers
the installers to anyone who finds it: the code gates this site, not the files.

## Local development

Needs Node 22.

```sh
npm install
npm run dev          # Vite dev server (the page only; the /api functions do not run here)
npm test             # unit tests (vitest)
npm run typecheck
npm run build        # builds dist/ (first generates functions/_lib/guide-html.ts from content/tester-guide.md)
npm run test:e2e     # Playwright; first run: npx playwright install chromium
```

To try the functions locally too, build and run Wrangler as a one-off (it is not a dependency):

```sh
npm run build
npx wrangler pages dev dist --kv TESTERS --r2 PACKS \
  --binding SESSION_KEY=local-test-key APP_REPO=ariffrahimin/roll20-map-maker GITHUB_TOKEN=invalid
```

With an invalid token the gate unlocks but shows "The downloads aren't ready yet". Local KV lives in
`.wrangler/` (git-ignored).

## One-time Cloudflare setup

1. **Create the Pages project.** Cloudflare dashboard (free account) → Workers & Pages →
   **Create application** → at the bottom of the page select the link to Cloudflare Pages (**Get
   started** or **Continue to Pages**) → **Import an existing Git repository** → GitHub → choose
   `map-maker-site`. (Cloudflare now suggests Workers for new Git projects; choose Pages, because
   this site uses Pages Functions.) Build settings:
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Node version: the `.node-version` file in this repo pins Node 22; Cloudflare's v3 build image
     honours `.node-version`.

   The site address starts as `<project>.pages.dev`. A custom domain is optional and can come later.
2. **Create the KV namespace.** Go to the **Workers KV** page → **Create instance** → name it
   `map-maker-testers` → Create. Then open the Pages project → **Settings → Bindings → Add → KV
   namespace**, variable name `TESTERS`, namespace `map-maker-testers`, for both Production and
   Preview. Redeploy afterwards.
   In the same place add **R2 bucket**, variable name `PACKS`, bucket `map-maker-packs`; see Art packs.
3. **Make the GitHub token.** GitHub → Settings → Developer settings → Personal access tokens →
   Fine-grained tokens → Generate new token:
   - Resource owner: you; Repository access: **Only select repositories** → `roll20-map-maker`.
   - Permissions: Repository → **Contents: Read-only** (Metadata read-only is added automatically).
   - Expiration: choose a date and note it somewhere. When it expires the downloads show "not ready"
     until you make a new token and replace the secret.
4. **Add the secrets and variable.** Pages project → Settings → Variables and Secrets, for
   Production (and Preview, if you use preview deployments):
   - Secret `GITHUB_TOKEN`: the token from step 3.
   - Secret `SESSION_KEY`: any long random string. Make one with `openssl rand -base64 48`.
     Changing it later signs every tester out.
   - Variable `APP_REPO`: `ariffrahimin/roll20-map-maker`.

   Redeploy (Deployments → Retry deployment, or push a commit) so the bindings take effect.
5. **Publish the first release** (`v0.1.0`) in the app repo; see Releasing below.
6. **Make codes and invite testers**; see Managing testers.
7. **Check the live site.** Do one real unlock with a code, download each installer once (this
   confirms the GitHub redirect works on Cloudflare), open `/guide`, and press Seal it again.

Do not add a `wrangler.toml`: it would override the bindings set in the dashboard.

## Managing testers

Make codes (default 5, or pass a count):

```sh
npm run make-codes -- 5
```

Each looks like `EMBER-WYVERN-4821`. Codes are matched ignoring case, spaces and dashes, so testers
can type `ember wyvern 4821`.

Adding a tester: **Workers KV** page → `map-maker-testers` → add an entry. Key `code:EMBER-WYVERN-4821`,
value the friend's name (plain text; it is shown in their welcome line). Then send them the site
address and their code.

Revoking: delete that `code:` entry. Workers KV is eventually consistent, so a deleted code can keep
working for up to about a minute. After that the tester's open page gets the 401 page, never a file,
even if they already have a session cookie.

Usage counters are best-effort. The free plan allows 1,000 KV writes a day; once that is spent,
downloads still work but usage is not recorded, and wrong codes are no longer counted toward the
lockout until the allowance resets.

Seeing usage: open the `use:<CODE>` key, for example `use:EMBER-WYVERN-4821`. Its value is JSON:
`{"first": "<iso time>", "last": "<iso time>", "downloads": 3}`. `fail:<ip>` keys hold the wrong-code
counter for an address (`{"count": n, "until": epochSeconds}`); ten wrong codes from one address
within ten minutes lock it out for the rest of that window. Delete a `fail:` key to lift a lockout early.

## Art packs

The app downloads its art packs from `/packs/`. The files are in the private R2 bucket `map-maker-packs`, not in this
public repository; `functions/packs/[file].ts` hands them out. Anyone who knows an address can still download a pack.

To put a pack online (how one is made is in the app repository's `docs/packs.md`):

1. Cloudflare dashboard → **Storage & databases → R2 → map-maker-packs → Upload**: first the zip and its picture, and
   `packs.json` last, because the app offers a pack as soon as the list names it.
2. `node tools/check-packs.mjs` downloads everything the list names and compares sizes and checksums.

Nothing has to be merged or deployed. A new version has a new file name; leave the previous zip there for a week.
Each download counts towards the account's 100,000 free function requests a day, which all its projects share.

## Releasing a new app version

The app repo's build workflow runs when a release is published and attaches the installers to it.

1. First bump the version in `tauri.conf.json` and `package.json` in the app repo and merge it to
   `main`, so the installers carry the same version as the tag.
2. GitHub → `roll20-map-maker` → Releases → Draft a new release → new tag `vX.Y.Z` (for example
   `v0.1.1`) → Publish release.
3. The workflow builds both installers (about 20 minutes) and attaches the `.dmg` and the
   `-setup.exe` to that release.
4. The site offers a release only once it has both installers. Until then it keeps serving the
   previous complete release (or "not ready" if there is none). Release lookups are cached for up to
   5 minutes, so the new version appears within about 5 minutes of the second installer landing. The
   page and the guide show the version from the release tag.
5. Add the release to the change log: `content/changelog/X.Y.Z.md`, with `title`, `date`
   (YYYY-MM-DD) and `summary` between `---` lines, then the notes under **New**, **Changed** and
   **Fixed**. Merge it to `main` once the release is out. A picture on its own line,
   `![what it shows](/img/name.webp "Caption")`, is framed like the plates on the landing page.
   The landing page's "Lately Added" shows the three newest releases from these files by itself.
6. When a release changes what the app can do, read through `index.html` and `content/tester-guide.md`
   too: their words and counts are written by hand. `tools/make-showcase.mjs` makes the pictures again.

Draft and pre-release entries are ignored. `workflow_dispatch` runs of the build only produce
workflow artifacts and are never offered to testers.

## What testers see

A parchment page with a "Break the seal" box. Typing a valid code shows "Welcome, <name>" with
Download for Mac and Download for Windows buttons (sizes shown) and a link to the tester guide
(`/guide`, also code-protected). "Seal it again" signs out. A wrong code shows "That code isn't
known here. Check it and try again."; too many wrong tries shows "Too many tries. Wait ten minutes
and try again."; if the installers are not available the page says "The downloads aren't ready yet.
Please try again later." Without a code they are told to ask the game master who invited them.
The session cookie lasts 30 days.

Map Maker is not affiliated with Roll20.
