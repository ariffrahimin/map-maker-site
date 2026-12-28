# Map Maker site

The website of Map Maker, a battle-map painter in early access: https://map-maker-site.pages.dev. Its pages are plain
HTML, written by Node scripts from the files in `content/`, on a paper background. Cloudflare Pages Functions do the
rest: they send a download to the newest release of the app repo (`ariffrahimin/roll20-map-maker`), and hand out the art
packs. Anyone can download; there are no accounts or codes.

| Where | What |
|---|---|
| `content/maps.json` | The finished maps and furnished rooms, for `/maps/` |
| `content/art-packs/` | A file for each art pack, and `later.json` for the ones coming soon |
| `content/changelog/` | A file for each release |
| `content/guide.md`, `content/testing.md` | `/guide/`, and the testers' checklist at `/guide/testing/` |
| `tools/site/` | The page frame, the pages, and the reader of the content files |
| `tools/build-site.mjs` | Writes all pages to `public/`, where git ignores them |
| `src/` | The one script: filters, large maps, versions, old links. Every page works without it |
| `functions/` | `/api/version`, `/api/download/mac`, `/api/download/windows`, `/api/update`, `/api/report`, `/packs/…` |
| `docs/drafts/` | Drafts for later that are not on the site |

## Local development

Needs Node 22.

```sh
npm install
npm run dev          # the pages, without the functions; start it again after changing content/ or tools/
npm test             # unit tests (vitest)
npm run typecheck
npm run build        # writes the pages and builds dist/
npm run test:e2e     # Playwright; first run: npx playwright install chromium
```

To try the functions too, build and run Wrangler as a one-off (it is not a dependency):

```sh
npm run build
npx wrangler pages dev dist --r2 PACKS --binding APP_REPO=ariffrahimin/roll20-map-maker GITHUB_TOKEN=invalid
```

With an invalid token a download answers "The downloads aren't ready right now".

A map is added in `content/maps.json`; `tools/make-showcase.mjs` exports the app's own maps and `tools/make-pictures.py`
makes the site's pictures from the exports. `tools/make-paper.py` makes the parchment.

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
2. **Bind the art packs.** Pages project → **Settings → Bindings → Add → R2 bucket**, variable name `PACKS`, bucket
   `map-maker-packs`, for both Production and Preview. Redeploy afterwards. See Art packs.
3. **Make the GitHub token.** GitHub → Settings → Developer settings → Personal access tokens →
   Fine-grained tokens → Generate new token:
   - Resource owner: you; Repository access: **Only select repositories** → `roll20-map-maker`.
   - Permissions: Repository → **Contents: Read-only** (Metadata read-only is added automatically).
   - Expiration: choose a date and note it somewhere. When it expires the downloads say they
     aren't ready, and the app gets its updates from GitHub alone, until you make a new token and replace the secret.
4. **Add the secrets and variable.** Pages project → Settings → Variables and Secrets, for
   Production (and Preview, if you use preview deployments):
   - Secret `GITHUB_TOKEN`: the token from step 3.
   - Variable `APP_REPO`: `ariffrahimin/roll20-map-maker`.
   - Secret `DISCORD_REPORTS`: see Reports.

   Redeploy (Deployments → Retry deployment, or push a commit) so the bindings take effect.
5. **Publish the first release** (`v0.1.0`) in the app repo; see Releasing below.
6. **Check the live site.** Download each installer once (this confirms the GitHub redirect works on Cloudflare), and
   open an art pack's page.

Until December 2026 the downloads needed a tester code. The KV binding `TESTERS`, its namespace `map-maker-testers` and the
secret `SESSION_KEY` are left from that: nothing uses them, and they can be removed in the dashboard.

Do not add a `wrangler.toml`: it would override the bindings set in the dashboard.

## Updates for the app

From 0.10.1 the app asks `/api/update` for updates, and GitHub only when that fails. The answer is the newest release's
`latest.json`, with download addresses at `/api/update/<version>/windows` and `/mac`, which send the app on to GitHub's files.

- A release counts once its `latest.json` has Windows and both kinds of Mac. Until then the one before it is offered.
- Whatever goes wrong must be answered with an error status. After a 200 that is no update file the app doesn't ask GitHub.
- When the app's repository is private, GitHub answers only this site's token. Check first that the token is valid and covers it.

## Art packs

The app downloads its art packs from `/packs/`. The files are in the private R2 bucket `map-maker-packs`, not in this
public repository; `functions/packs/[file].ts` hands them out. Anyone who knows an address can still download a pack.

To put a pack online (how one is made is in the app repository's `docs/packs.md`):

1. Cloudflare dashboard → **Storage & databases → R2 → map-maker-packs → Upload**: first the zip and its picture, and
   `packs.json` last, because the app offers a pack as soon as the list names it.
2. `node tools/check-packs.mjs` downloads everything the list names and compares sizes and checksums.

The app needs nothing merged or deployed for that. A new version has a new file name; leave the previous zip there for a week.
Each download counts towards the account's 100,000 free function requests a day, which all its projects share.

To show a pack in the library on the site (`/art-packs/`):

1. Write `content/art-packs/<id>.json`, like `haunted-valley.json`: its name, words, size, the app version it needs, the
   maps for its two pictures, and its groups of pieces. The newest `date` is the one the front page shows.
2. Add its maps and rooms to `content/maps.json` with `"pack": "<id>"`, and take its line out of
   `content/art-packs/later.json`, which lists the packs that are coming soon.
3. Make the pictures: `python3 tools/make-pictures.py <app checkout> <folder of exports>`; see the notes in that file.

The build stops and names the file when a picture or a field is missing. Merge it once the pack can be downloaded.

## Reports

`/report/` sends what visitors write to a private Discord channel, through a webhook. The site keeps no copy.

1. Discord → your server → make a private channel, for example `#reports` → **Edit Channel → Integrations → Webhooks →
   New Webhook → Copy Webhook URL**.
2. Cloudflare → the Pages project → **Settings → Variables and Secrets → Add**: type **Secret**, name `DISCORD_REPORTS`, value
   the copied address, for Production (and Preview, to try it there). Redeploy afterwards.

Anyone who has the address can post to the channel, so keep it out of this repository and out of chats. If it gets out, delete
the webhook in Discord, make a new one and replace the secret. Without the secret the page tells visitors that their report
couldn't be sent, and the function's log says why.

## Releasing a new app version

The app repo's build workflow runs when a release is published and attaches the installers to it.

1. First bump the version in `tauri.conf.json` and `package.json` in the app repo and merge it to
   `main`, so the installers carry the same version as the tag.
2. GitHub → `roll20-map-maker` → Releases → Draft a new release → new tag `vX.Y.Z` (for example
   `v0.1.1`) → Publish release.
3. The workflow builds both installers (about 20 minutes) and attaches the `.dmg` and the
   `-setup.exe` to that release.
4. The site offers a release only once it has both installers. Until then it keeps serving the
   previous complete release (or says the downloads aren't ready if there is none). Release lookups are
   cached for up to 5 minutes, so the new version appears within about 5 minutes of the second
   installer landing. The download page shows the version and sizes that are really there.
5. Add the release to the change log: `content/changelog/X.Y.Z.md`, with `title`, `date`
   (YYYY-MM-DD) and `summary` between `---` lines, then the notes under **New**, **Changed** and
   **Fixed**. Merge it to `main` once the release is out. A picture on its own line,
   `![what it shows](/img/name.webp "Caption")`, is framed as a plate. The front page, the download page and
   the testers' checklist name the newest release from these files by themselves.
6. When a release changes what the app can do, read through `tools/site/pages.mjs` (home, features and the
   `APP` numbers at its top), `content/guide.md` and `content/testing.md`: their words are written by hand.

Draft and pre-release entries are ignored. `workflow_dispatch` runs of the build only produce
workflow artifacts and are never offered.

Map Maker is not affiliated with Roll20.
