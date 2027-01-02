# Cartogrim site

The website of Cartogrim, a battle-map painter in early access: https://cartogrim.com. Its pages are plain
HTML, written by Node scripts from the files in `content/`, on a paper background. At `/editor/` is Cartogrim itself, for
whoever has logged in with Google or Discord. Cloudflare Pages Functions do the rest: they keep the accounts and their
projects, send a download to the newest release of the app repo (`ariffrahimin/roll20-map-maker`), and hand out the art
packs. Downloading needs no account.

| Where | What |
|---|---|
| `content/maps.json` | The finished maps and furnished rooms, for `/maps/` |
| `content/art-packs/` | A file for each art pack, and `later.json` for the ones coming soon |
| `content/changelog/` | A file for each release |
| `content/editor.json` | Which version of the editor is online; see The editor |
| `content/privacy.md`, `content/terms.md` | `/privacy/` and `/terms/` |
| `content/guide.md`, `content/testing.md` | `/guide/`, and the testers' checklist at `/guide/testing/` |
| `tools/site/` | The page frame, the pages, and the reader of the content files |
| `tools/build-site.mjs` | Writes all pages to `public/`, where git ignores them |
| `tools/build-editor.mjs` | Fetches the editor from the app repo and builds it into `public/editor/` |
| `src/` | The one script: filters, large maps, versions, old links. Every page works without it |
| `functions/` | `/api/version`, `/api/download/mac`, `/api/download/windows`, `/api/update`, `/api/report`, `/packs/…`, and for accounts `/api/login/…` and `/api/my/…` |
| `db/schema.sql` | The accounts' database |
| `tests/accounts/`, `tests/server/` | Accounts and editor in a browser, on a local server with its own Google and Discord |
| `docs/drafts/` | Drafts for later that are not on the site |

## Local development

Needs Node 22.

```sh
npm install
npm run dev          # the pages, without the functions; start it again after changing content/ or tools/
npm test             # unit tests (vitest)
npm run typecheck
npm run build        # writes the pages and builds dist/
npm run test:e2e     # the pages in a browser; first run: npx playwright install chromium
npm run test:accounts   # logins, accounts and the whole editor in a browser
```

To try everything by hand, functions, logins and editor too:

```sh
npm run build
npm run serve:accounts   # http://localhost:4175/login/
```

That is Cloudflare's own server with an empty database, and a stand-in for Google and Discord that takes any name. Nothing
of it reaches the real site, and everything is gone when it stops. Downloads answer "The downloads aren't ready right now".
`EDITOR=skip npm run build` leaves the editor out, which is quicker for work on the other pages.

**Other browsers:** GitHub → Actions → **Browsers** → **Run workflow** goes through the same tests in Chrome, Edge, Firefox
and Safari's engine on a Mac. Run it before a large change to accounts or the editor goes live.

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

   The site address starts as `<project>.pages.dev`. Since January 2027 the
   site is at `cartogrim.com` (**Custom domains**; `www` leads there by a redirect rule of the domain). The first address must
   go on working: desktop versions up to 0.15.0 get updates and art packs there. Logging in there leads to `cartogrim.com`.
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

## The editor

`/editor/` is built from the app repo each time the site is built. `content/editor.json` says from which commits, by all 40
digits: `now` is the one that people get, and `before` the one before it (or `null`).

To put a new version online:

1. Merge the change into the app repo's `main`, once its full checks pass.
2. In `content/editor.json` move the commit in `now` to `before`, and put the new one in `now`.
3. Try it: `npm run build && npm run serve:accounts`, or let the checks on GitHub do it. With
   `EDITOR_DIR=<app checkout>` a folder on your computer takes the place of `now`.
4. Merge. Windows that are open stay on the version they have, whose files are still there as `before`. At their next
   save they offer to reload.

To go back, put the older commit in `now` and the one that failed in `before`. Going back is safe only if the older version can
read what the newer one saved.

While the app repo is public the build needs no key. Once it is private, the build must get one before it can fetch the
editor.

## Accounts

People log in with Google or Discord. The site keeps their number there, the name shown, two dates and their plan: no email
address and no password. What an account may hold is in `functions/_lib/plans.ts`. All accounts together may hold 8 GB;
a variable `CEILING_GB` changes that. At half and at the whole of it a line comes to the reports' channel.

Once, in Cloudflare (never in this repository):

1. **Databases and buckets.** D1 `map-maker` and `map-maker-preview`, each with `db/schema.sql` run in its console; private
   R2 buckets `map-maker-accounts` and `map-maker-accounts-preview`. In the Pages project → **Settings → Bindings**: `DB` and
   `FILES`, for Production the first of each, for Preview the second. So a branch never touches people's maps.
2. **Google.** [console.cloud.google.com](https://console.cloud.google.com/) → new project `Cartogrim` → **APIs & Services →
   OAuth consent screen**: External, the name, the site's address, its `/privacy/` and `/terms/`; only the scopes `openid` and
   `profile`. Then **Credentials → Create credentials → OAuth client ID → Web application**, with these under **Authorized
   redirect URIs**:
   - `https://cartogrim.com/api/login/google/back`
   - `https://accounts.map-maker-site.pages.dev/api/login/google/back` (the preview of the branch `accounts`)

   Publish the app on the consent screen; while it is in testing only the people you list can log in.
3. **Discord.** [discord.com/developers/applications](https://discord.com/developers/applications) → **New Application**
   `Cartogrim` → **OAuth2 → Redirects**, the same two with `discord` in place of `google`:
   - `https://cartogrim.com/api/login/discord/back`
   - `https://accounts.map-maker-site.pages.dev/api/login/discord/back`
4. **Secrets.** Pages project → **Settings → Variables and Secrets**, type **Secret**, for Production and Preview: `GOOGLE_ID`,
   `GOOGLE_SECRET`, `DISCORD_ID`, `DISCORD_SECRET`. Keep them out of chats too. Redeploy afterwards.

Without a provider's pair of secrets its button leads
back with "That didn't work", and the other one still works. Don't set `SIGN_IN_AT`: it is for the tests.

A mistaken delete can be undone for 30 days in **Recently deleted**. The database itself can be set back with D1's Time
Travel; files in the bucket can't.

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

Cartogrim is not affiliated with Roll20.
