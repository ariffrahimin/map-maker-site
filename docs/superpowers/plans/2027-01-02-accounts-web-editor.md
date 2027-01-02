# Accounts and the Web Editor: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** People continue with Google or Discord, and make, save and find their maps in the browser at `/editor/`.

**Architecture:** Cloudflare Pages Functions in the site repo sign people in and keep projects: a D1 database holds the lists, a private R2 bucket the files. The app repo gets an account side, switched on by a build setting, that saves projects without their shared pictures. The site's build takes the editor from a named commit of the app repo and puts it at `/editor/`.

**Tech Stack:** Cloudflare Pages Functions, D1, R2; TypeScript, Vite 8, Vitest 5, Playwright 1.63; wrangler 4.177.0 for tests only. Nothing new is added to what people download.

**Spec:** `docs/superpowers/specs/2027-01-02-accounts-web-editor-design.md`

**Where:** tasks marked **Site** are in `map-maker-site`, branch `accounts`. Tasks marked **App** are in `roll20-map-maker`, new branch `web-editor` from `origin/main`.

## Global Constraints

- Login by Google (`openid profile`) and Discord (`identify`) only. Kept for a person: provider, its number for them, shown name, joined, last came, plan. Never an email address, birthday or picture.
- A login is 32 random bytes in `__Host-` cookie, `HttpOnly; Secure; SameSite=Lax; Path=/`, 30 days from the last visit. The database holds only its SHA-256.
- Every call that changes something checks the `Origin`. Every look-up is by account and id together; someone else's answers exactly like one that isn't there.
- Limits of the plan `free`: 10 projects, 100 MB (100,000,000 bytes). A project file at most 10 MB, a picture at most 15 MB; PNG, WebP or JPEG. Deleted projects wait 30 days.
- Ceiling for all accounts together: 8 GB (`CEILING_GB`); a line to `DISCORD_REPORTS` at half and at the whole of it.
- A project saves 10 seconds after the last change, at the latest 30 seconds after the first unsaved one, and when the page is hidden. Never with half a drag in it.
- Words: **Saved**, **Saving…**, **Not online: kept on this computer**, **My maps**, **Open a file…**, **Download a copy…**, "This project was changed in another window.", **Open the newer one**, **Keep mine as a copy**.
- The desktop app, its files, `/api/update` and `/packs/` work as they do now.
- No prices or plans for paying in either repository. No secrets, `wrangler.toml` or `.dev.vars` in git.
- No text on the site about how pictures are made.

## Review Focus

1. Someone presses Cancel at Google or Discord, or starts logging in from two tabs: the login page says so in plain words, and the next try works. (Task 2)
2. A save arrives, but its answer is lost: the next save goes through, and no "changed in another window" appears. (Tasks 4, 9)
3. The browser keeps nothing (a private window, a full disk): saving online still works, and the GM is told once that there is no copy here. (Task 9)
4. Names in other scripts, with emoji, very long or empty: shown and kept right, cut at 80 characters, never in a header unencoded. (Tasks 2, 4)
5. Back pressed after logging out, or the page brought back by the browser: no maps show, the login page does. (Task 11)

## What is where

| Site | |
| --- | --- |
| `db/schema.sql` | tables and triggers |
| `functions/_lib/plans.ts` | limits by plan |
| `functions/_lib/sessions.ts` | the login cookie |
| `functions/_lib/signIn.ts` | Google and Discord |
| `functions/_lib/space.ts` | limits, ceiling, Discord lines |
| `functions/_lib/frame.ts` | a call's body of label and file |
| `functions/api/login/[provider]/index.ts`, `back.ts` | to the provider and back |
| `functions/api/my/**` | everything that needs a login |
| `content/privacy.md`, `content/terms.md`, `content/editor.json` | pages and the editor's commit |
| `src/login.ts`, `src/account.ts` | scripts of the two pages |
| `tools/build-editor.mjs` | puts the editor in `public/editor/` |
| `tests/server/`, `tests/accounts/` | the real functions on this computer, and the tests against them |

| App | |
| --- | --- |
| `src/account/api.ts` | the calls |
| `src/account/copies.ts` | copies in this browser |
| `src/account/thin.ts` | a project without its pictures, and getting them back |
| `src/account/saver.ts` | when and how a project saves |
| `src/account/platform.ts` | `WebPlatform`, with rooms and settings in the account |
| `src/account/home.ts` | joins these to the open project |
| `src/account/start.ts` | phone, login, and the start of the editor |
| `src/ui/myMaps.ts` | the start screen |

---

### Task 1 (Site): The database, and a login that lasts

**Files:** create `db/schema.sql`, `functions/_lib/plans.ts`, `functions/_lib/sessions.ts`, `tests/unit/fakeD1.ts`, `tests/unit/sessions.test.ts`, `tests/unit/schema.test.ts`; modify `functions/_lib/env.ts`, `tests/unit/fakeR2.ts`.

**Interfaces, produces:**
```ts
// env.ts, added; all optional, so that the present functions run without them
DB?: D1Database; FILES?: R2Bucket; CEILING_GB?: string;
GOOGLE_ID?: string; GOOGLE_SECRET?: string; DISCORD_ID?: string; DISCORD_SECRET?: string;
/** Tests only: where a stand-in for Google and Discord is. */
SIGN_IN_AT?: string;
// plans.ts
export interface Plan { projects: number; bytes: number }
export const PLANS: Record<string, Plan>;            // free: 10, 100_000_000
export const planOf: (name: string) => Plan;         // an unknown name is 'free'
// sessions.ts
export interface Account { id: string; name: string; plan: string; joined: number; seen: number; bytes: number }
export const COOKIE = '__Host-mm', LASTS = 30 * 86_400_000;
export function newSession(db: D1Database, account: string, now: number): Promise<string>;   // the Set-Cookie value
export function readSession(db: D1Database, request: Request, now: number): Promise<{ account: Account; renew: string | null } | null>;
export function endSession(db: D1Database, request: Request, everywhere: boolean): Promise<string>; // a Set-Cookie that clears it
export const randomId: (bytes: number) => string;    // base64url
// tests
export function fakeD1(): D1Database;                 // node:sqlite in memory with db/schema.sql; prepare/bind/first/all/run/batch
export function fakeBucket(): R2Bucket & { files: Map<string, Uint8Array> }; // get, put with sha256, delete, list by prefix
```

`schema.sql`, all `STRICT`, times in ms:
```sql
accounts(id PRIMARY KEY, name, plan DEFAULT 'free', joined, seen, bytes DEFAULT 0)
logins(provider, subject, account → accounts ON DELETE CASCADE, PRIMARY KEY(provider, subject)), index on account
sessions(hash PRIMARY KEY, account → accounts ON DELETE CASCADE, until), index on account
projects(account → accounts ON DELETE CASCADE, id, name, maps, size, uses, revision, file, edited, deleted NULL, PRIMARY KEY(account, id))
pictures(account → …, hash, size, type, file, PRIMARY KEY(account, hash))
kept(account → …, key, size, revision, file, edited, PRIMARY KEY(account, key))
numbers(name PRIMARY KEY, value, at)
```
`uses` is a JSON list of picture hashes: one written row for each save, not one for each picture. Triggers on insert, on delete and on update of `size` in `projects`, `pictures` and `kept` keep `accounts.bytes`. `file` is the name in the bucket, `<account>/<random>`, new at every write, so that a late delete can't hit a newer file.

- [ ] **Step 1: Write the failing tests**
```ts
// schema.test.ts
it('adds up what an account holds') // insert a project of 5 and a picture of 7, set the project to 9, delete the picture → bytes 12, 16, 9
it('takes everything along when an account goes') // logins, sessions, projects, pictures, kept all empty
// sessions.test.ts
it('keeps a login for 30 days from the last visit') // day 29: an account, renew is a cookie; day 29 + 29: still there; 31 days after that: null, and the row is gone
it('keeps only a hash') // the cookie's value is in no column; the row's hash is its SHA-256 in hex
it('sets a cookie that scripts and other sites can\'t use') // matches /^__Host-mm=[\w-]{43}; Path=\/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax$/
it('renews at most once a day') // two visits an hour apart → renew is null the second time, and nothing is written
it('ends one login, or all') // two sessions; endSession(…, false) leaves the other, true leaves none
```
- [ ] **Step 2:** `npx vitest run tests/unit/schema.test.ts tests/unit/sessions.test.ts` → FAIL, modules not found.
- [ ] **Step 3:** Write the schema and the modules. `seen` changes together with a renewal.
- [ ] **Step 4:** The same command → PASS; `npm run typecheck` and `npm test` → clean.
- [ ] **Step 5:** Commit "feat: a database for accounts, and logins that last".

### Task 2 (Site): Continue with Google or Discord

**Files:** create `functions/_lib/signIn.ts`, `functions/api/login/[provider]/index.ts`, `functions/api/login/[provider]/back.ts`, `tests/unit/signIn.test.ts`.

**Interfaces, produces:**
```ts
export type Provider = 'google' | 'discord';
export function begin(env: Env, origin: string, provider: Provider, to: Goal): Promise<{ location: string; cookie: string }>;
export type Goal = 'editor' | 'account' | 'window' | 'add';
export interface Person { provider: Provider; subject: string; name: string }
export function finish(env: Env, request: Request, provider: Provider): Promise<{ person: Person; to: Goal }>; // throws SignInError
export class SignInError extends Error { kind: 'cancelled' | 'stale' | 'provider' }
```
Routes: `GET /api/login/<provider>?to=…`, `GET /api/login/<provider>/back`. Return address: `<origin>/api/login/<provider>/back`.

Cookie `__Host-mm-in`, 10 minutes: provider, `state`, PKCE verifier, goal. PKCE (`S256`) goes to both. If an `iss` comes back it must be the provider's. Google: read `sub` and `name` from the `id_token` that came straight from its token address, and check `aud`, `iss` and `exp`. Discord: `users/@me`, `global_name` or else `username`; its token is dropped after. Goals: `editor` → `/editor/`, `account` and `add` → `/account/`, `window` → `/login/done/`. Errors go to `/login/?problem=<kind>`, for `add` to `/account/?problem=<kind>`.

`add` with a login that belongs to another account changes nothing: `/account/?problem=taken`. Names are trimmed, cut to 80 characters without cutting an emoji in half, and "Game master" when empty.

- [ ] **Step 1: Write the failing tests**, with `fetch` stubbed:
```ts
it('sends people to Google with the least it can ask for') // scope 'openid profile', code_challenge_method S256, state of 43 characters, no 'email'
it('sends people to Discord with the least it can ask for') // scope 'identify'
it('makes an account at the first login and finds it at the second') // one account, seen later, session cookie, 302 to /editor/
it('gives two people of one name two accounts')
it('refuses a state that isn\'t this browser\'s') // no cookie, another state, another provider → /login/?problem=stale, no fetch, no session
it('says so when someone cancels') // ?error=access_denied → problem=cancelled, the __Host-mm-in cookie cleared
it('lets the later of two tabs in') // begin twice; the first tab's state → stale, the second's → in
it('refuses a Google answer meant for another app, or out of date') // aud, iss, exp → problem=provider
it('adds a second way to log in') // goal add with a session: two logins, one account
it('doesn\'t take a login from another account') // problem=taken, both accounts as before
it('keeps names in any script, cut at 80') // '龍のGM🐉', 200 × '🐉' → 80 whole ones, '  ' → 'Game master'
it('says nothing secret when a provider fails') // 500 and a network error → problem=provider; console.error holds neither code, secret nor token
```
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run, then the whole suite → PASS.
- [ ] **Step 5:** Commit "feat: continue with Google or Discord".

### Task 3 (Site): The gate, and the account's own calls

**Files:** create `functions/api/my/_middleware.ts`, `functions/api/my/account.ts`, `functions/api/my/logout.ts`, `functions/_lib/answers.ts`, `tests/unit/my.ts` (a helper that runs a route through the gate), `tests/unit/gate.test.ts`, `tests/unit/account.test.ts`.

**Interfaces, produces:** in every `/api/my` function, `data: { account: Account; now: number }`. `refuse(code: Code, more?: object): Response`, JSON `{ error: code, … }`:

| code | status | |
| --- | --- | --- |
| `login` | 401 | no login, or it ended |
| `origin`, `other-account` | 403 | |
| `not-found` | 404 | |
| `newer` | 409 | with `revision`, `edited` |
| `deleted` | 410 | |
| `large`, `kind` | 413, 415 | |
| `projects`, `space`, `ceiling` | 507 | a limit is reached |
| `down` | 503 | anything that threw; the log gets its message only |

The gate: no login → `login`. Method other than GET without `Origin` equal to the request's own origin → `origin`. Header `X-Account` that isn't this account → `other-account`. Every answer has `Cache-Control: no-store` unless the function set its own, `X-Editor: <version>` once Task 12 names one, and the renewed cookie when there is one.

`GET /api/my/account` → `{ id, name, plan, logins: Provider[], limits: Plan, used: { projects, bytes } }`. `DELETE` with `{ name }` that matches: files first (`list` by `<account>/`, 1,000 at a time), then the row, then the files once more, then the cookie. `POST /api/my/logout` with `{ everywhere?: true }`.

- [ ] **Step 1: Write the failing tests**
```ts
it('lets nobody in without a login') // each file under functions/api/my is listed from disk and called: all 401
it('refuses changes from another site') // Origin missing and other, for POST, PUT, PATCH, DELETE → 403 origin, nothing changed
it('refuses a window that belongs to another account') // X-Account → 403
it('hides what went wrong') // a database that throws 'secret detail' → 503 {error:'down'}
it('tells the account') // the whole object, used.projects without deleted ones
it('deletes an account whole') // wrong name → 400, nothing gone; right name: no row in any table, no file under its prefix, 1,500 files too, the other account untouched
it('can be asked again when deleting broke off') // the bucket throws once → 503, account still there; again → gone
```
- [ ] **Steps 2–4:** FAIL, implement, whole suite PASS.
- [ ] **Step 5:** Commit "feat: the account's own calls, behind one gate".

### Task 4 (Site): Projects on the server

**Files:** create `functions/_lib/frame.ts`, `functions/_lib/space.ts`, `functions/api/my/projects/index.ts`, `functions/api/my/projects/[id].ts`, `tests/unit/projects.test.ts`.

**Interfaces, produces:**
```ts
// frame.ts: a line of JSON, '\n', then the file's bytes
export function readFrame(request: Request, maxLabel: number, maxFile: number): Promise<{ label: any; file: Uint8Array }>;
// space.ts
export function room(env: Env, account: Account, want: { project?: boolean; bytes: number }, now: number): Promise<'projects' | 'space' | 'ceiling' | null>;
```
| Call | |
| --- | --- |
| `GET /api/my/projects` | `{ now, projects: [{ id, name, maps, size, edited, revision, deleted }] }`, newest first. First removes what was deleted more than 30 days ago, and pictures no project names |
| `GET /api/my/projects/<id>` | the file; `X-Revision`, and `X-Name` in `encodeURIComponent` |
| `PUT /api/my/projects/<id>` | frame: `{ from: string[], revision, name, maps, uses }`, then the file → `{ revision, edited, lacking: string[] }` |
| `PATCH /api/my/projects/<id>` | `{ name }` or `{ deleted: false }` → `{ revision }`; a rename gets a new revision |
| `DELETE /api/my/projects/<id>` | into Recently deleted; `?forever` removes it, only from there |

**Revisions are random names chosen by the one who saves** (22 characters of base64url). `from` lists every revision the save may follow: the last one known to be stored, and those sent since whose answers never came. Empty: a new project. So a lost answer never looks like another window, and a save that arrives late can't overwrite a newer one.

Order of a save: read the row; refuse what is clear; put the new file; `UPDATE … WHERE account = ? AND id = ? AND deleted IS NULL AND revision IN (SELECT value FROM json_each(?))` (or `INSERT … SELECT … WHERE` the count is under the limit) together in one `batch` with the query for `lacking`; then delete the old file, or the new one when no row changed. `id` is a UUID, `uses` at most 1,000 hashes of 64 hex digits, `maps` 1 to 999.

Limits hold for new projects and for bringing one back. Saving an existing one is never refused for space.

- [ ] **Step 1: Write the failing tests**
```ts
it('stores a project and gives it back') // bytes equal; list has name, maps, size
it('goes on from the last revision') // from [r1] → r2; the bucket holds one file
it('doesn\'t overwrite a newer one') // from [r1] when it is r2 → 409 with r2; file and row as before, no stray file
it('knows its own save whose answer was lost') // stored r2, client sends from [r1, r2] → r3
it('refuses a save that comes late') // r3 stored from [r1, r2]; then r2 from [r1] → 409
it('lets one of two saves at the same moment win') // both from [r1], the second row read before the first is written → one 200, one 409, one file
it('creates once when asked twice') // from [] and the same revision again → 200, one row
it('stops at ten projects') // the 11th → 507 projects; deleting one makes room; bringing it back → 507
it('still saves when the space is full') // bytes at the limit: PUT of an existing one 200, a new one 507 space
it('keeps a deleted one for 30 days') // day 29: listed with its date, GET 200; day 31: gone with its file; a save to it → 410
it('names the pictures it lacks')
it('removes pictures no project names') // used by a deleted project: stays; by none: gone with its file
it('answers for others\' projects like for none') // every method, same status and body as a random id
it('refuses what isn\'t a project') // id, label, uses, 10 MB + 1 → 400 or 413, nothing stored
it('keeps a name in any script') // X-Name decodes to '龍の城 🏯'; 200 characters → 80
it('tries again when the file was just replaced') // GET whose first bucket read is null
```
- [ ] **Steps 2–4:** FAIL, implement, whole suite PASS.
- [ ] **Step 5:** Commit "feat: projects kept in the account".

### Task 5 (Site): Pictures, rooms, settings and the ceiling

**Files:** create `functions/api/my/pictures/[hash].ts`, `functions/api/my/kept/index.ts`, `functions/api/my/kept/[key].ts`, `functions/_lib/pictures.ts`, `tests/unit/pictures.test.ts`, `tests/unit/kept.test.ts`, `tests/unit/space.test.ts`; modify `functions/_lib/space.ts`, `functions/api/report.ts` (its `pictureType` moves to `_lib/pictures.ts`; its webhook check and sending are shared).

- Pictures: `PUT` with the bytes → `{}`; one that is there already is not stored again. The type comes from the first bytes, never from the sender. The bucket checks the SHA-256 (`put(…, { sha256 })`), so it costs the function no computing time. `GET` with `Cache-Control: private, no-cache`, `ETag` and 304, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox`.
- Kept: keys `settings.json` and `room-<uuid>.battlemap` only. `GET /api/my/kept` → `{ items: [{ key, size, revision }] }`; `GET`, `PUT` and `DELETE` for one, at most 10 MB. The last write wins. Rooms are sent whole, with their pictures.
- Ceiling: the sum over all accounts is worked out at most every 10 minutes and kept in `numbers`. At half and at the whole of `CEILING_GB`, one line each goes to Discord, once, and again only after it had fallen below.

- [ ] **Step 1: Write the failing tests**
```ts
it('keeps a picture that is what its name says') // and the same again stores nothing
it('refuses one that isn\'t') // other bytes under that hash → 400 and no row; an SVG, a PNG name on text → 415; 15 MB + 1 → 413
it('refuses a new picture when the space is full, and serves the old ones')
it('asks again before showing a picture from the browser\'s store') // If-None-Match → 304 for its owner, 401 without a login, 404 for another
it('keeps rooms and settings, and no other names') // '../x', 'autosave.mapproject' → 404
it('refuses new things at the ceiling') // project, picture, room → 507 ceiling; saving an existing project → 200
it('tells the owner once at half and once at the whole') // 4.1 GB, 4.2, 8.1, 8.2, 3, 4.1 → three lines; the text has no account in it
it('goes on when Discord doesn\'t answer')
```
- [ ] **Steps 2–4:** FAIL, implement, whole suite PASS (`report.test.ts` unchanged).
- [ ] **Step 5:** Commit "feat: pictures, rooms and settings in the account, and a ceiling".

### Task 6 (Site): Login and account pages, on the real server

**Files:** create `tests/server/start.mjs`, `tests/server/providers.mjs`, `playwright.accounts.config.ts`, `tests/accounts/login.spec.ts`, `tests/accounts/account.spec.ts`, `content/privacy.md`, `content/terms.md`, `src/login.ts`, `src/account.ts`, `public/_headers`; modify `tools/site/layout.mjs`, `tools/site/pages.mjs`, `tools/build-site.mjs`, `src/main.ts`, `public/site.css`, `.gitignore`, `package.json`, `.github/workflows/ci.yml`.

`npm run serve:accounts` starts Cloudflare's own server with the built site, `db/schema.sql` and a fresh state folder, and the stand-in for Google and Discord (people Mira and Tom, and Cancel). Ports 4175 and 4176. Tried on 2027-01-02, these work here:
```sh
wrangler d1 execute DB --local --file db/schema.sql --config <temp>/wrangler.toml --persist-to <state>   # the config names binding DB, id "local"
wrangler pages dev dist --port 4175 --d1 DB=local --r2 FILES --binding SIGN_IN_AT=http://localhost:4176 … --persist-to <state>
```
The config is written into the system's temp folder, never into the repository.

Pages: `/login/` (two buttons, a line with privacy and terms; who is logged in goes on to `/editor/`; `?problem=` in words), `/login/done/` ("You're logged in. You can close this window.", and a `BroadcastChannel('map-maker')` message `login`), `/account/`, `/privacy/`, `/terms/`. The header gets **Log in** beside Download; the footer gets Privacy and Terms. `_headers`: `frame-ancestors 'none'` for `/login/*`, `/account/*` and `/editor/*`.

Account page: name, logins with **Add Google** or **Add Discord**, "3 of 10 projects · 12 of 100 MB", **Log out**, **Log out everywhere**, **Delete my account** (type the name). These three also clear what the browser keeps for the account: every key of the database `map-maker`, store `kv`, that begins `account:<id>:`. If a key `account:<id>:copy:…` is there, it first asks: "Some changes are only in this browser. Log out and lose them?"

- [ ] **Step 1: Write the failing tests**
```ts
// login.spec.ts
test('a new person is in after two clicks') // Continue with Google, Mira → address /editor/
test('Cancel leads back with words') // "You cancelled. Choose a way to log in."
test('someone who is logged in goes straight on')
test('the login page works on a phone') // 390 × 844, no sideways scrolling
// account.spec.ts
test('a second way to log in leads to the same account')
test('logging out ends it everywhere') // two contexts
test('logging out asks when something is only here') // a planted copy key: Cancel keeps both, Yes clears every account:<id>: key and leaves a pack's key
test('deleting needs the name') // then the same login makes a new, empty account
```
- [ ] **Step 2:** `npx playwright test -c playwright.accounts.config.ts --trace off` → FAIL.
- [ ] **Step 3:** Implement. Privacy and terms say what the spec's "Data and privacy" says, in plain words, with the Report page as the way to ask.
- [ ] **Step 4:** Both Playwright suites, unit tests and typecheck → PASS. Look at the five pages, wide and on a phone.
- [ ] **Step 5:** CI runs the accounts suite as a job of its own. Commit "feat: pages to log in and look after an account".

### Task 7 (App): A project without its pictures

**Files:** create `src/account/thin.ts`, `tests/unit/account/thin.test.ts`; modify `src/project/projectFile.ts`, `src/project/projectArchive.ts`, `src/project/session.ts`.

**Interfaces, produces:**
```ts
// assetEntries and saveProjectArchive get a last, optional argument. Without it they write what they write now.
export interface PictureChoice { with(id: AssetId): boolean; known: ReadonlyMap<AssetId, AssetMeta> } // one left out is still in the index
// LoadedArchive and ProjectSession: fileMetas: ReadonlyMap<AssetId, AssetMeta>, every picture the file's index names
// thin.ts
export function thinProject(s: ProjectSession, art: Map<AssetId, StoredAsset>): { zip: Uint8Array; copy: Uint8Array; uses: string[] };
//   zip: no pictures. copy: the GM's own, not the packs'. uses: hashes of all user pictures the project names, lacking ones too
export function bringPictures(loaded: LoadedArchive, from: {
  packs: Pick<ArtPacks, 'ready' | 'look' | 'rows' | 'download'>; library: Pick<AssetLibrary, 'get'>;
  picture(hash: string): Promise<Uint8Array>; say(words: string): void;
}): Promise<void>; // fills loaded.userAssets and takes what it found out of loaded.missing; never rejects
```
- [ ] **Step 1: Write the failing tests**
```ts
it('writes files as before when nothing is left out') // byte for byte, for the fixtures of projectArchive.test.ts
it('leaves every picture out and keeps its entry') // no assets/* but index.json; index equal to the full file's
it('keeps the entry of a picture that is missing here') // load thin, save thin: same index, same uses
it('puts only the GM\'s own pictures in the copy')
it('opens like the full file once the pictures are back') // docs deep-equal, userAssets bytes equal
it('downloads each pack a project needs once') // two packs, one kept already → one download
it('goes on when a pack or a picture can\'t be had') // stays in missing, the rest is there
it('asks for at most four pictures at a time')
```
- [ ] **Steps 2–4:** FAIL, implement, `npm test` and typecheck PASS.
- [ ] **Step 5:** Commit "feat: projects can be written without their pictures".

### Task 8 (App): The calls, and copies in this browser

**Files:** create `src/account/api.ts`, `src/account/copies.ts`, `tests/unit/account/api.test.ts`, `tests/unit/account/copies.test.ts`; modify `src/platform/web.ts` (its storage becomes functions others can use, with a rejected write when it is full).

**Interfaces, produces:**
```ts
export type Trouble = 'offline' | 'login' | 'other-account' | 'not-found' | 'newer' | 'deleted' | 'large' | 'kind' | 'projects' | 'space' | 'ceiling';
export class AccountError extends Error { constructor(readonly kind: Trouble, readonly more: { revision?: string } = {}) }
export class AccountApi {
  constructor(account: string | null, get?: typeof fetch);
  me(): Promise<Me>;
  projects(): Promise<{ now: number; projects: OnlineProject[] }>;
  open(id: string): Promise<{ file: Uint8Array; revision: string; name: string }>;
  save(id: string, label: SaveLabel, file: Uint8Array): Promise<{ revision: string; edited: number; lacking: string[] }>;
  rename(id: string, name: string): Promise<void>; remove(id: string, forever?: boolean): Promise<void>; bringBack(id: string): Promise<void>;
  picture(hash: string): Promise<Uint8Array>; sendPicture(hash: string, bytes: Uint8Array): Promise<void>;
  kept(): Promise<KeptItem[]>; readKept(key: string): Promise<Uint8Array>; writeKept(key: string, data: Uint8Array): Promise<string>; deleteKept(key: string): Promise<void>;
  logout(): Promise<void>;
  /** The editor's version the website names, once an answer named another than this one. */
  onNewVersion(cb: (version: string) => void): void;
}
// copies.ts: keys account:<account>:copy:<project>:<window>
export interface Copy { project: string; name: string; from: string[]; at: number; file: Uint8Array }
export class Copies { constructor(store, account: string, window: string); write(c: Copy): Promise<void>; drop(project: string): Promise<void>; left(): Promise<Copy[]> }
```
No answer, no JSON, 5xx other than 507, 429, or 30 seconds without a byte (120 for a picture or project) → `offline`. Every call sends `X-Account`. `left()` gives copies of windows that are closed: each open window holds the Web Lock `map-maker:<window>`, and `navigator.locks.query()` says which are alive; of two for one project, both come, the newer first.

- [ ] **Step 1: Write the failing tests**
```ts
it('turns every refusal into its kind') // the table of Task 3, plus an HTML page, a 502, a network error, a stall
it('frames a save as the server reads it') // label line, '\n', bytes
it('reads a name in any script')
it('hears of a new version once')
it('gives back only copies of closed windows')
it('keeps accounts apart') // account b sees none of a's
it('rejects when the browser can\'t keep it') // QuotaExceededError
```
- [ ] **Steps 2–4:** FAIL, implement, PASS. **Step 5:** Commit "feat: the account's calls and copies in the browser".

### Task 9 (App): When and how a project saves

**Files:** create `src/account/saver.ts`, `tests/unit/account/saver.test.ts`.

**Interfaces, produces:**
```ts
export interface Snapshot { zip: Uint8Array; copy: Uint8Array; uses: string[]; name: string; maps: number; revision: number; done(): void } // done: this state is saved
export interface Source { revision(): number; unsaved(): boolean; midway(): boolean; take(): Snapshot; picture(hash: string): Uint8Array | undefined }
export type SaveState =
  | { is: 'saved' } | { is: 'saving' } | { is: 'offline' }
  | { is: 'login' } | { is: 'other-account' }
  | { is: 'asks'; why: 'newer' | 'deleted' }
  | { is: 'refused'; why: 'projects' | 'space' | 'ceiling' | 'large' | 'kind'; picture?: string };
export class ProjectSaver {
  constructor(source: Source, place: { id: string; revision: string | null; from?: string[] }, api, copies, clock: { now(): number; after(ms: number, f: () => void): () => void });
  readonly state: SaveState; onState(cb: () => void): () => void;
  /** Something changed. */ changed(): void;
  /** Save, page hidden, closing, back online, logged in again. True once the account has it all. */ now(): Promise<boolean>;
  /** Another project from here on, with no revision. */ moveTo(id: string): void;
  /** Stops for good; what isn't online stays as a copy. */ stop(): Promise<void>;
}
```
Due at `min(last change + 10 s, first unsaved change + 30 s)`; while `midway()`, looked at again every 250 ms. One round: take; write the copy; `save` with `from` = last stored revision plus all sent and unanswered; send the lacking pictures, two at a time; `done()`; drop the copy unless something changed since. Changes during a round start the next by the same rule. `offline`: again after 30, 60, then every 120 seconds, and at `now()`. The other troubles wait for `now()` or `moveTo()`; changes meanwhile still go into the copy.

- [ ] **Step 1: Write the failing tests**, with a clock that the test moves and an API in memory that keeps Task 4's rules:
```ts
it('saves 10 seconds after the last change') // changes at 0, 5 → saved at 15, not at 10
it('saves after 30 seconds of steady work') // a change every 5 s → first save at 30
it('never takes half a drag') // midway from 9 to 21 → taken at the first look after 21
it('keeps a copy until the account has everything') // copy is there while saving, gone after
it('keeps the copy when a picture is still missing online') // picture refused 'space' → state refused, project stored, copy stays, not done()
it('goes on after a lost answer') // the store takes r2, the answer fails → next save from [r1, r2], never 'asks'
it('asks instead of overwriting') // newer online → 'asks', online unchanged, later changes only in the copy
it('moves to a new project when the GM keeps theirs') // moveTo(id) → from [], online both
it('comes back by itself') // offline at 15; online at 40 → saved at 45, state offline in between
it('waits at an ended login, and never saves to someone else')
it('saves online also when the browser keeps nothing') // copies.write rejects → saved; told once
it('puts a second press into the next round') // now() twice while one runs → both true, two saves
it('counts a change made while saving as unsaved') // state saving, then a second round
it('leaves the copy when it is stopped offline')
```
Then a run of 500 random orders of change, save, lost answer, late arrival, second window, offline and stop: after it, every state that was ever `done()` is online or was followed by a newer one of this window, and every state that wasn't is in a copy.
- [ ] **Steps 2–4:** FAIL, implement, PASS. **Step 5:** Commit "feat: projects save themselves, and never over a newer one".

### Task 10 (App): The open project and the account

**Files:** create `src/account/home.ts`, `tests/unit/account/home.test.ts`, `tests/e2e/accountSite.ts` (answers `/api/my/**` in the page, by Tasks 3 to 5), `tests/e2e/accountSaving.spec.ts`; modify `src/ui/projectActions.ts`, `src/ui/shell.ts`, `src/ui/topBar.ts`, `src/ui/settingsWindow.ts`, `src/app.ts`, `src/main.ts`, `src/site.ts`, `vite.config.ts`.

**Interfaces, produces:**
```ts
// vite.config.ts defines __EDITOR_VERSION__ from the environment's EDITOR_VERSION, '' without it
// site.ts: export const EDITOR: string — that version; in a test build it is 'test' when the page is under /editor/
// App: readonly midway: boolean (a button or finger is down on the map, or a name or note is being typed)
// home.ts
export interface ProjectHome {
  readonly state: SaveState; onState(cb: () => void): () => void;
  adopt(s: ProjectSession, place: { id: string; revision: string | null; from?: string[] } | null): void; // null: a new project
  save(): Promise<boolean>;
  /** Before another project opens. False only when neither account nor browser could keep it and the GM chose to stay. */
  leave(): Promise<boolean>;
}
// createProjectActions(app, ui, home?): without home, all as now
openOnline(id: string): Promise<void>; openCopy(c: Copy): Promise<void>; downloadCopy(): Promise<void>; // added to ProjectActions
```
With `home`: Save saves online; no question at leaving, since the work is online or kept here; the present `Autosaver` doesn't run. Menus: **Open a file…**, **Download a copy…**, **My maps** in place of Close project, no Check for updates…. Settings: no recovery copy, no update check. `SITE` is the page's own address, so packs, guide and report come from there.

The status says Saved, Saving… or Not online: kept on this computer. For the rest it says "Not saved online: kept on this computer", and one window tells why and what helps:

| | |
| --- | --- |
| `asks`, newer | "This project was changed in another window." **Open the newer one** / **Keep mine as a copy**. Esc leaves it; Save asks again |
| `asks`, deleted | "This project was deleted in another window." **Keep mine as a copy** |
| `login` | "You're logged out. Your work is kept on this computer." **Log in** opens `/login/?to=window` in a new window; then it saves |
| `other-account` | "You're logged in as Tom now. This project is Mira's, and nothing of it was saved to Tom's account." |
| `refused` | which limit, or which picture by name, and that the rest is saved |

A copy is called "<name> (copy)". When the version changed: a notice "A new version of Map Maker is ready." with **Reload**, which saves first.

- [ ] **Step 1: Write the failing tests** (`accountSaving.spec.ts`, page at `/editor/`)
```ts
test('a change is online ten seconds later, without a click') // and the status went Saving… → Saved
test('nothing half done is saved') // for Select, Ground, Rooms, Walls, Paths, Scatter and Lights: hold a drag for 35 s → no save, let go → one, and undo takes the whole drag back
test('typing a name doesn\'t save half a word, hiding the page saves it whole')
test('a second window asks') // both answers: online newer stays; the copy is a new project
test('offline work comes online by itself')
test('an ended login, then the same person, then another')
test('a full account says which picture didn\'t fit') // and the project is online
test('Download a copy… opens in the desktop\'s reader') // all pictures in it, project not marked saved by it
test('a new version offers to reload, and nothing is lost')
test('without the account everything is as before') // at /: old menus and words
```
- [ ] **Step 2:** FAIL. **Step 3:** Implement.
- [ ] **Step 4:** These, `projects.spec.ts`, `safety.spec.ts`, `updates.spec.ts`, `settings.spec.ts`, `packs.spec.ts`, unit tests and typecheck → PASS.
- [ ] **Step 5:** Commit "feat: the open project lives in the account".

### Task 11 (App): My maps, rooms and settings, phones, logging out

**Files:** create `src/ui/myMaps.ts`, `src/account/platform.ts`, `src/account/start.ts`, `tests/unit/account/platform.test.ts`, `tests/e2e/myMaps.spec.ts`; modify `src/main.ts`, `src/ui/shell.ts`, `src/ui/styles.css`.

`AccountPlatform extends WebPlatform`: packs stay under their present keys, for everyone at this browser. `settings.json` and `room-*` are read from a copy here (`account:<id>:kept:<key>`) that is brought up to date at the start, by revision, and written here first, then to the account. Without connection a write waits here and goes at the next start or when online. A room refused for space is not kept, and says why. All other keys are put under `account:<id>:`.

`start.ts`: no mouse or trackpad (`any-pointer: fine`), or a window under 700 pixels wide → "Map Maker needs a computer with a mouse or trackpad." with a link to the account. No login → `/login/`. No connection → words and **Try again**. A page the browser brings back (`pageshow`, `persisted`) asks for the account again.

My maps is the spec's sketch, in the start screen's present style: cards newest first, with Open by click or Enter and a menu of Rename…, Duplicate, Download a copy, Delete. Times come from the server's `now`. Copies of closed windows come first: "Changes that are only on this computer", **Go on with it** / **Discard**; one whose revision the account already has is dropped silently. Recently deleted, folded: days left, **Bring back**, **Delete for good**. The name's menu: Account, Log out (which first waits for rooms and settings, asks as in Task 6 if a copy is left, then clears every `account:<id>:` key).

- [ ] **Step 1: Write the failing tests**
```ts
// platform.test.ts
it('takes newer rooms from the account and drops deleted ones')
it('keeps a room saved offline, and sends it later')
it('takes back a room the account has no space for')
it('keeps packs for everyone and everything else apart')
// myMaps.spec.ts
test('a map made in one browser opens in another') // two contexts on one fake account: own picture and pack picture, screenshots equal
test('a pack the browser lacks is downloaded on the way')
test('rename, duplicate, download, delete, bring back, delete for good')
test('ten projects are enough') // New project and Duplicate say why, before anything is made
test('the tab closed in the middle of work') // closed offline; next visit offers it, and it goes online
test('a copy of an open window isn\'t offered')
test('logging out leaves nothing here') // no account: key, a pack still there; Back shows the login page
test('all of it by keyboard, and read right by a screen reader') // roles and names
test('a phone is told why') // 390 × 844 with touch
```
- [ ] **Steps 2–4:** FAIL, implement, PASS. Look at My maps with 0, 3 and 10 projects, light and dark.
- [ ] **Step 5:** Commit "feat: My maps". Push `web-editor` and start the full browser tests on it.

### Task 12 (Site): The editor at /editor/

**Files:** create `tools/build-editor.mjs`, `content/editor.json`, `tests/unit/editor.test.ts`; modify `package.json`, `functions/api/my/_middleware.ts`, `public/_headers`, `.gitignore`, `.github/workflows/ci.yml`, `playwright.config.ts`.

`editor.json`: `{ "now": "<40 hex>", "before": "<40 hex>" | null }`. A version is the first 10 digits. For each, the tool takes `https://codeload.github.com/ariffrahimin/roll20-map-maker/tar.gz/<commit>`, runs `npm ci` and `vite build --base /editor/<version>/` with `EDITOR_VERSION`, into `public/editor/<version>/`; the page of `now` is also `public/editor/index.html`. `EDITOR_DIR=<checkout>` takes a folder in place of `now`; `EDITOR=skip` builds none, for the tests of the pages. A failed build fails the site's build, so the live site stays as it is. Files under `/editor/*/assets/*` are `immutable`; the page is never kept.

- [ ] **Step 1: Write the failing tests**
```ts
it('names two different commits, or one') // editor.json's form
it('tells every window the version') // X-Editor on answers and refusals
it('puts the page of the present version at /editor/') // from a small made-up checkout through EDITOR_DIR
```
- [ ] **Steps 2–4:** FAIL, implement, PASS; then a real build from GitHub with the head of `web-editor`; no file over 25 MB.
- [ ] **Step 5:** Commit "feat: the editor is part of the website".

### Task 13 (both): The whole, in four browsers

**Files:** create `tests/accounts/whole.spec.ts`, `.github/workflows/browsers.yml`; modify `README.md`, `content/guide.md`, `content/testing.md` (site), `docs/updates.md` and `README.md` (app).

- [ ] **Step 1:** Write `whole.spec.ts` against the real functions and the real editor, one test for each line of the spec's "Done when":
```ts
test('from the login page to a saved map') test('the same map in another browser, own and pack art') test('two windows')
test('the connection cut in the middle of a save, and the answer lost') test('a login that ended') test('a new version in the middle of work')
test('two accounts see nothing of each other') // every address the first used, asked for by the second
test('30 minutes of random work in two windows, one account') // shortened by a clock; ends with both windows' work online
```
- [ ] **Step 2:** Run → PASS here in Chromium. A failure is a finding: a test in the task it belongs to, then the fix.
- [ ] **Step 3:** `browsers.yml`, by hand only: `whole.spec.ts` in Chrome, Edge, Firefox (Linux) and Safari's engine (a Mac), over `https`. Where a browser has no 3D graphics there, say so in the report and leave it for real computers.
- [ ] **Step 4:** Measure on the real build: time and bytes from `/editor/` to My maps, and the time of one save on Stillfjord. Each function's work with a 10 MB project, as far as the local server tells. Write the numbers into the report.
- [ ] **Step 5:** README: accounts, the local server, a new editor version, and the owner's steps with the exact return addresses for Google and Discord. Guide: using it in the browser. Testing: what to try.
- [ ] **Step 6:** Full suites of both repositories; then one fresh reviewer over both branches, with this plan, the spec, and a look at logins, other people's data and lost work first. Fix what is important, each with a test.

### Task 14: Going live: each step needs the owner's word

- [ ] **Step 1:** Ask for a yes, then make in Cloudflare: databases `map-maker` and `map-maker-preview` with `db/schema.sql`, private buckets `map-maker-accounts` and `map-maker-accounts-preview`, and the bindings `DB` and `FILES` for the live site and for previews. Nothing else in the account is touched.
- [ ] **Step 2:** The owner makes the Google login and the Discord application and saves `GOOGLE_ID`, `GOOGLE_SECRET`, `DISCORD_ID` and `DISCORD_SECRET` in Cloudflare, for live and previews. They decide on an own domain now: then the addresses are made for it, and it goes first.
- [ ] **Step 3:** On the preview of `accounts`: both logins for real, a map, a second browser, real Safari and Edge by the owner or a friend, account deleted.
- [ ] **Step 4:** The owner reads `/privacy/` and `/terms/`.
- [ ] **Step 5:** Ask for a yes, then: `web-editor` into the app's main once its full checks pass; that commit into `content/editor.json`; `accounts` into the site's main.
- [ ] **Step 6:** Live: log in, make, save, open again, delete. The desktop app 0.15.0 still finds its packs and updates. Numbers of requests, rows and errors after one day and after a week.
- [ ] **Step 7:** A change log page and a note for Discord.
