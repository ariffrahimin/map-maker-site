# Short pages and an art pack library: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the one long landing page with short pages, an art pack library and downloads open to anyone.

**Architecture:** Node scripts read `content/` and write finished HTML into `public/` (git-ignored), as the change log does
today. Vite then only bundles one script, `src/main.ts`, to `/site.js` and copies `public/`. Cloudflare functions keep three
jobs: the version, the two downloads and the pack files.

**Tech Stack:** Node 22, Vite 8, TypeScript, marked, Vitest, Playwright, Cloudflare Pages Functions. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-28-short-pages-design.md`. **Look:** the mockup of 2026-12-28 (its page, styles and script, without the pictures, are in `docs/mockup/short-pages/`).

## Global Constraints

- No page is longer than 3.2 screens at 1280 × 800 or 390 × 844 before anything is opened; nothing is wider than a 360 px screen.
- Header: Features, Maps, Art packs, Download. Footer adds Guide and Change log. "Coming soon", never "Coming later".
- Nothing about artists, selling, sharing income or AI on any page. Never "hand-painted" or "hand-drawn".
- `/packs/…` and `functions/packs/[file].ts` do not change. The library lives at `/art-packs/`.
- Text and links keep a contrast of at least 4.5 on the darkest paper. Buttons and links in the menus are 44 px high.
- Every page works without scripts. Nothing loads from another site.
- `GITHUB_TOKEN` and the Cloudflare settings stay as they are. No `wrangler.toml`.
- Exact failure words: "The downloads aren't ready right now. Please try again in a few minutes."
- App facts: 12 finished maps, 10 furnished rooms, 89 pieces, 12 grounds. Haunted Valley: 100 pieces, 2 maps, 5 rooms, 12.9 MB, needs 0.10.0.

## Review Focus

1. The script fails or is blocked: every map, room and piece is still on its page, and both downloads work. (Task 6)
2. A tester opens an old link (`/#gate`, `/guide`) or still has a session cookie: they land in the right place. (Tasks 1, 6)
3. GitHub doesn't answer: the download page still shows both buttons, and a click gives the failure words with a way back. (Tasks 1, 6)
4. A content file has a quote or `&` in a name, a missing picture or a wrong count: names show right, or the build stops and names the file. (Task 2)
5. The large map on a phone, by keyboard, and with the Back button: it closes without leaving the page or losing the place. (Task 6)

---

### Task 1: Downloads for anyone

**Files:** Modify `functions/api/version.ts`, `functions/api/download/[platform].ts`, `functions/_lib/pages.ts`, `functions/_lib/env.ts`, `tests/unit/api.test.ts`. Delete `functions/api/{unlock,session,lock}.ts`, `functions/_lib/{auth,codes,session,testers}.ts`, `tools/make-codes.mjs`, `tools/words.json`, `tests/unit/{codes,session,testers}.test.ts`, `tests/unit/fakeKv.ts`, and the `make-codes` script.

**Interfaces:** Produces `GET /api/version` → `{ version: string, files: { platform: 'mac' | 'windows', sizeBytes: number }[] }`, or 503 `{ error: 'not-ready' }`. `GET /api/download/mac|windows` → 302. `Env = { GITHUB_TOKEN: string; APP_REPO: string }`.

- [ ] **Step 1: Write the failing tests** in `api.test.ts`, replacing the gate's:
  - `gives the version and both sizes`: body equals `{ version: '0.1.0', files: [{ platform: 'mac', sizeBytes: 1000 }, { platform: 'windows', sizeBytes: 2000 }] }`
  - `sends anyone to the file, without a cookie`: 302, `Location` is the signed address, `Cache-Control: no-store`
  - `ignores an old session cookie`: same answer with `Cookie: mm_session=junk`
  - `says so when GitHub fails`: 503, the page holds the exact failure words and `href="/download/"`, the log doesn't hold the token
  - keep `answers 404 for another platform`, now with `href="/download/"`
- [ ] **Step 2:** Run `npx vitest run tests/unit/api.test.ts`. Expected: FAIL (401 instead of 302, no `files`).
- [ ] **Step 3: Implement**, remove the gate's code and files, and point `htmlPage`'s way back at `/download/` with the text "Back to the downloads".
- [ ] **Step 4:** Run `npm test && npm run typecheck`. Expected: PASS, apart from `guide.test.ts`, which Task 4 replaces; until then delete only its two 401 tests and call the guide without a session.
- [ ] **Step 5: Commit** "Let anyone download the app".

### Task 2: The content files

**Files:** Create `content/maps.json`, `content/art-packs/haunted-valley.json`, `content/art-packs/later.json`, `tools/site/content.mjs`, `tools/make-pictures.py`, `public/img/{maps,rooms,pieces/haunted-valley}/*.webp`, `tests/unit/content.test.ts`.

**Interfaces:** Produces, from `tools/site/content.mjs`:
- `readMaps(root): { maps: Map[], rooms: Room[] }`, `Map = { id, name, line, width, height, kind: 'buildings' | 'deep' | 'wilds', pack?: string }`, `Room = { id, name, pack?: string }`
- `readPacks(root): { packs: Pack[], soon: { name, line }[] }`, `Pack = { id, name, kind, line, needs, sizeMB, cover, groups: { name, pieces: { id, name }[] }[], maps: Map[], rooms: Room[], count: number }`

- [ ] **Step 1: Write the failing tests** with a small folder made in the test:
  - `reads a pack with its maps, rooms and count of pieces`
  - one test each that the error names the file: a missing field, an unknown kind, a map whose pack doesn't exist, a picture that doesn't exist, the same id twice, an id outside `^[a-z0-9-]+$`
  - on the real files: 12 maps and 10 rooms without a pack, 14 and 15 in all; Haunted Valley has `count` 100 in the groups Grounds 9, Graveyard 16, Castle 22, Crypt 14, Ritual 8, Village 17, Wilds 14; `soon` is Jungle tombs, Frozen north, Grand city
- [ ] **Step 2:** Run `npx vitest run tests/unit/content.test.ts`. Expected: FAIL, no such module.
- [ ] **Step 3: Make the pictures** with `tools/make-pictures.py <app checkout> <exports>`: maps 1200 px and 640 px wide, rooms 560 px, pieces 150 px, all WebP. The five maps not yet on the site are exported afresh with `make-showcase.mjs`, now for all twelve. Expected: 14 × 2 maps, 15 rooms, 100 pieces, under 6 MB together. Then write the JSON files and the reader.
- [ ] **Step 4:** Run the test again. Expected: PASS.
- [ ] **Step 5: Commit** "Describe the maps, rooms and art packs in content files".

### Task 3: One layout, on real paper

**Files:** Create `tools/site/layout.mjs`, `tools/make-paper.py`, `public/img/{paper,stains}.webp`, `tests/unit/layout.test.ts`. Rewrite `public/site.css` from the mockup's `site.css`. Modify `tools/changelog.mjs`, `functions/_lib/pages.ts`, `tests/unit/changelog.test.ts`.

**Interfaces:** Produces `page({ title, description, path, main, picture? }): string` and `escapeHtml(s)`. `path` is the page's address, such as `/maps/`; the menu entry it falls under gets `aria-current="page"`. `SITE = 'https://map-maker-site.pages.dev'`; `og:image` and `og:url` are full addresses. The head sets `class="js"` on `<html>` and loads `/site.js` as a module.

- [ ] **Step 1: Write the failing tests**: `marks where you are` (`/art-packs/haunted-valley/` marks Art packs), `escapes the title and description`, `gives full addresses for sharing`, `holds no word about artists`, and `every release page has the same header` through `renderRelease`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/layout.test.ts tests/unit/changelog.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Bring the mockup's styles over with the change log's own kept; the edges lie behind the content. The menu on a phone is a `<details>`, so that it opens without scripts. The page a failed download shows gets the same paper.
- [ ] **Step 4:** Run the tests again. Expected: PASS. Then look at `/changelog/` and one release at both sizes, light on the darkest stain.
- [ ] **Step 5: Commit** "Give every page one header and a real paper surface".

### Task 4: Home, features, download and the guide

**Files:** Create `tools/site/pages.mjs`, `tools/build-site.mjs`, `content/guide.md`, `tests/unit/pages.test.ts`. Rename `content/tester-guide.md` to `content/testing.md`. Modify `package.json`, `vite.config.ts`, `.gitignore`, `src/main.ts` (reduced to the version lines). Delete `index.html`, `functions/guide.ts`, `tools/build-guide.mjs`, `tools/build-changelog.mjs`, `tests/unit/guide.test.ts`, `tests/e2e/gate.spec.ts`.

**Interfaces:** Consumes Tasks 2 and 3. Produces `renderHome(site)`, `renderFeatures(site)`, `renderDownload(site)`, `renderGuide(markdown, site)`, with `site = { releases, maps, rooms, packs, soon }`; `node tools/build-site.mjs` writes every page. `predev`, `prebuild`, `typecheck` and `test` call it alone.

- [ ] **Step 1: Write the failing tests**:
  - `home names the newest release and the newest pack`, `home lists what is coming soon`
  - `download links work as plain links`: `href="/api/download/windows"` and `href="/api/download/mac"`, and the help for each system's warning
  - `download shows the last three releases`
  - `the guide shows the newest version`, and holds no `{{version}}`
  - `no page asks for a code`: no "tester gate", "Break the seal" or `#gate` in any of them
- [ ] **Step 2:** Run `npx vitest run tests/unit/pages.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** with the mockup's words. `content/guide.md` holds: Install (both systems' warnings), Your first map (start from a finished map, change a room, furnish it, light it), Into Roll20 (today's three steps), Art packs, Updates, When something goes wrong (recovery copy, Discord), and a link to `/guide/testing/`. In `testing.md`, "tester page" becomes "website" and "or your code" goes. Take "hand-" out of the 0.1.0 change log.
- [ ] **Step 4: Vite** builds only the script: `rolldownOptions: { input: 'src/main.ts', output: { entryFileNames: 'site.js' } }`, `appType: 'mpa'`. In dev, a small plugin sends `/site.js` to `/src/main.ts` and `/x/` to `/x/index.html`. (Tried on 2026-12-28: build, preview and dev all work.)
- [ ] **Step 5:** Run `npm test && npm run typecheck && npm run build`, and look at the four pages at both sizes beside the mockup. Expected: PASS; `dist/` holds `index.html`, `features/`, `download/`, `guide/`, `guide/testing/`, `changelog/` and `site.js`.
- [ ] **Step 6: Commit** "Split the landing page into short pages".

### Task 5: The maps and the art pack library

**Files:** Modify `tools/site/pages.mjs`, `tools/build-site.mjs`, `tests/unit/pages.test.ts`.

**Interfaces:** Produces `renderMaps(site)`, `renderPackList(site)`, `renderPack(pack, site)`. For the script: a filtered area is `[data-filter]` holding sections `[data-group="<label>"]`, or cards `[data-kind]`; a map's card is `<a href="/img/maps/<id>.webp" data-map data-name data-line>`.

- [ ] **Step 1: Write the failing tests**:
  - `lists all 14 maps and 15 rooms, and says which come with a pack`
  - `the library has a card for each pack and the coming ones`
  - `a pack's page shows every piece under its group, with counts`: 100 pieces, "Graveyard (16)"
  - `a pack's page tells how to get it`: "Art packs…", "Download", 12.9 MB, "Map Maker 0.10.0 or newer"
  - `a name with an apostrophe or & shows right`
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement** as in the mockup. Pictures below the first screen load lazily and carry their width and height.
- [ ] **Step 4:** Run `npm test && npm run build`. Expected: PASS; `dist/maps/`, `dist/art-packs/` and `dist/art-packs/haunted-valley/` exist.
- [ ] **Step 5: Commit** "Add the maps gallery and the art pack library".

### Task 6: The script, and the site in a real browser

**Files:** Create `src/{links,filters,largeMap,version}.ts`, `tests/unit/links.test.ts`, `tests/e2e/{pages,gallery,download}.spec.ts`. Modify `src/main.ts`, `tests/e2e/changelog.spec.ts`. Delete `tests/e2e/page.spec.ts` once its checks live on in `pages.spec.ts`.

**Interfaces:** Produces `oldLink(hash: string): string | null`: `#gate` → `/download/`, `#craft` and `#workshop` → `/features/`, `#maps` and `#rooms` → `/maps/`, `#packs` → `/art-packs/`, `#latest` → `/changelog/`, anything else `null`. It applies on `/` only.

- [ ] **Step 1: Write the failing tests.** Unit: `oldLink` as above. Browser, at 1280 × 800 and 390 × 844:
  - every page: one `h1`, the header, every picture loads, no request to another host, no script error, at most 3.2 screens, not wider than the screen (also at 360 px)
  - every internal link on every page answers 200
  - the phone menu opens and leads to each page
  - filters: "Caves and crypts" shows 3 maps, "Rooms" 15, "Graveyard (16)" 16 pieces; the pressed button says so to a screen reader
  - large map: opens by click and Enter, next and previous by button and arrow key, closes by button, Escape, a click outside and the Back button; focus returns to its card and the page hasn't moved
  - download: version and sizes from `/api/version` ("22 MB"); with 503 both buttons stay and no empty brackets show; the likely system is first
  - without scripts: 14 maps, 15 rooms and 100 pieces are visible, and the phone menu works
  - `/#gate` arrives at `/download/`
- [ ] **Step 2:** Run `npx vitest run tests/unit/links.test.ts` and `npm run test:e2e`. Expected: FAIL.
- [ ] **Step 3: Implement.** `.js [data-group]` hides all but the first group from the start, so nothing jumps. The large map is a `<dialog>`; opening it adds a history entry that closing takes away. `main.ts` starts each part on its own, so that one failing doesn't stop the others.
- [ ] **Step 4:** Run both again. Expected: PASS.
- [ ] **Step 5: Commit** "Filter the galleries, show maps large and keep old links working".

### Task 7: Words, instructions and the last check

**Files:** Modify `README.md`, `docs/drafts/artists.html` (only if a check picks it up). Delete the pictures no page uses.

- [ ] **Step 1: Write the failing test** `every picture in public/img is used` and `no page mentions artists, AI, selling or a tester code` over all built pages except `/guide/testing/` and the change log.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL, naming the unused pictures. Remove them; run again. Expected: PASS.
- [ ] **Step 3: README**: what the site is, the content files, how to add a pack to the library, how to add a map, the release steps (home and download update themselves from the change log; the guide and features are read through by hand). The codes, their KV and the session key go; say that the old `TESTERS` binding and `SESSION_KEY` are unused and can be removed in the dashboard.
- [ ] **Step 4: The whole check**: `npm run typecheck`, `npm test`, `npm run test:e2e`; the functions in the local Cloudflare runtime (`npx wrangler pages dev dist`): the version with a bad token gives 503, a download gives the failure page, `/packs/nope.json` 404. Measure the contrast on the darkest paper on every page: at least 4.5.
- [ ] **Step 5: Commit** "Explain the new site and drop what it no longer uses", push `short-pages`, and wait for its checks.
- [ ] **Step 6:** Cloudflare's preview of the branch, if its address is reachable from here: open every page, and both downloads up to the redirect.

## After the merge (needs the owner's yes)

On the live site: every page, both downloads start, `node tools/check-packs.mjs` passes, and 0.10.0 still finds and installs Haunted Valley.
