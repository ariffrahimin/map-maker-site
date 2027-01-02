# Logging in on the desktop: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The desktop app logs in through the browser as Figma's does, and then shows and saves the account's projects beside the files on the computer.

**Architecture:** The website gives an app that proves it asked (secret and fingerprint) a login of its own kind. In the app only the Rust side holds that login; it makes every call to the account for the editor's page. In the editor each open project says where it lives, account or file, where today a whole run is one or the other.

**Tech Stack:** as it is: Cloudflare Pages Functions, D1, TypeScript, Tauri 2, Vitest, Playwright. New: `tauri-plugin-deep-link` 2.6.3, the feature `deep-link` of `tauri-plugin-single-instance` 2.5.5, and `reqwest`, `sha2`, `getrandom`, `base64` named directly, in versions that the lock file holds already.

**Spec:** `docs/superpowers/specs/2027-01-02-profile-and-desktop-login-design.md`, part B, approved by the owner on 2027-01-02.

**Repositories:** SITE = `map-maker-site`, APP = `roll20-map-maker`, both on a branch `desktop-login` from main. The app's version becomes 0.16.0.

## Global Constraints

- The web editor behaves exactly as it does now. Its tests pass unchanged, but for names of things that moved.
- The identifier `app.mapmaker.desktop`, the folder of the app's data and the names of the files in it stay: recent files, saved rooms, settings, art packs, the recovery copy.
- The app's login goes to `https://cartogrim.com/api/my/` and nowhere else, follows no redirect, and is in no log, no message and no answer to the page.
- Codes: 32 random bytes as 43 letters, good once, for 60 seconds, only with the secret. The database keeps hashes only.
- Every save names its account. A project of one person never goes to another's account.
- No file of the GM is changed, moved or deleted by logging in, logging out or "Put in my account".
- Apps up to 0.15.0 go on working and updating.
- Words on screen as in the spec. Names are put on pages as text. No prices or plans in either repository.
- Tests first, each seen failing. One browser test run at a time.
- Main branches, the live database, Cloudflare and releases only with the owner's word.

## Review Focus

1. The window after Log out: the page loads anew, and the close button must still close it (Tasks 6, 9).
2. Unsaved work in a file, left by a crash, while a project of the account is opened: the offer to restore is still there afterwards (Task 5).
3. Logging in again as somebody else with a map open: the map keeps its person, and nothing of it goes to the other (Task 6).
4. A large project over a slow line: as long as bytes arrive, the app doesn't give up (Task 4).
5. An update from 0.15.0 under its old name: one Cartogrim on the computer, with its shortcuts, and the link known, without a second start (Task 9).

---

### Task 1 (APP, branch `trial`, never merged): does the button open the app?

**Files:** create `trial/` (a Tauri app of one page: name "Cartogrim Trial", identifier `app.cartogrim.trial`, link `cartogrim-trial`), `.github/workflows/trial.yml`. On the SITE branch `trial` a page `public/trial/index.html`.

The app makes a `state`, opens the page with it, and shows "It worked" when `cartogrim-trial://login?code=…&state=…` comes back with the same one, else what came. The page has the one button, "Open the desktop app", and no login: what has to be learnt is what browsers and systems do with the link.

- [ ] **Step 1:** Build it with the two plugins as Task 4 will use them.
- [ ] **Step 2:** `trial.yml` on `windows-latest` and `macos-latest` installs the built app, starts it, sends it the link (`Start-Process` / `open`), and reads the app's trial log. Three cases: open, minimised, closed. Expected: the link arrives in all three, and only one app runs.
- [ ] **Step 3: STOP, the owner's part.** They get the two installers and a list of four things to look at, for each browser they have: does the browser ask, does the app come to the front, does "It worked" show, does it also work the second time. Needed are Windows with Chrome or Edge, and a Mac with Safari. Tasks 2 and 3 go on meanwhile, as both approaches need them.
- [ ] **Step 4:** If it fails somewhere, stop and bring approach 2 (an address on the same computer) to the owner with what was seen. Else note the result in the spec.

### Task 2 (SITE): logins of an app

**Files:** create `db/2027-01-desktop.sql`, `functions/_lib/apps.ts`, `functions/api/my/app.ts`, `functions/api/login/app.ts`, `tests/unit/apps.test.ts`; modify `db/schema.sql`, `functions/_lib/sessions.ts`, `functions/_lib/answers.ts`, `functions/api/my/_middleware.ts`, `tests/unit/sessions.test.ts`, `tests/unit/gate.test.ts`, `tests/unit/schema.test.ts`, `README.md`.

**Interfaces, produces:**
```sql
ALTER TABLE sessions ADD COLUMN kind TEXT NOT NULL DEFAULT 'web';   -- 'web' | 'app'
CREATE TABLE app_codes (
  fingerprint TEXT PRIMARY KEY, code TEXT NOT NULL,                 -- the code's hash; one code for each try
  account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, until INTEGER NOT NULL
) STRICT;
```
```ts
// apps.ts
const OLDEST_APP = '0.16.0', CODE_LASTS = 60_000;
isMark(x: unknown): x is string                                  // 43 letters of base64url
newCode(db, account: string, fingerprint: string, now: number): Promise<string>
useCode(db, code: string, secret: string, now: number): Promise<string | null>   // the account; the code is gone afterwards, right or wrong
// sessions.ts
newSession(db, account, now, kind = 'web'): Promise<{ secret: string; cookie: string }>
readSession(db, request, now): Promise<{ account: Account; kind: 'web' | 'app'; renew: string | null } | null>
```
- `POST /api/my/app` `{ fingerprint }` → `{ code }`; only with a browser's login, else 403 `origin`.
- `POST /api/login/app` `{ code, secret }` → `{ key, account: { id, name } }`, or 401 `login`.
- `/api/my/*` with `Authorization: Bearer <key>`: cookies and `Origin` are not looked at, no cookie is set, `X-Account` is required, and `X-App` older than `OLDEST_APP` or missing gives 426 `old-app`.

- [ ] **Step 1: Failing tests** in `apps.test.ts`:
```ts
const fingerprint = base64url(await sha256(secret));
it('lets the app in that asked')            // code → key → GET /api/my/account with Bearer, X-Account, X-App → 200 and no Set-Cookie
it('takes a code once')                     // the second time 401, also when both come at the same moment
it('takes it for 60 seconds')               // at 59_999 yes, at 60_000 no
it('refuses another secret, and the code is gone then') 
it('knows only the last code of a try')     // pressed twice: the first 401, the second good
it('log out everywhere ends waiting codes and apps too')
it('logging out of the app leaves the browser, and the other way round')
it.each(['', 'x', 'a'.repeat(44), 7, null])('refuses %s as a fingerprint, code or secret')
```
In `gate.test.ts`: a cookie's secret as a key → 401; a key as a cookie → 401; a wrong key beside a good cookie → 401; a key without `X-Account` → 403; `X-App: 0.15.9` → 426 `old-app`; a `POST` with a key and no `Origin` → passes; a key asking `/api/my/app` → 403. In `sessions.test.ts`: an app's login renews once a day and ends 30 days after its last use. In `schema.test.ts`: the schema before plus `2027-01-desktop.sql` has the same tables and columns as `schema.sql`, and keeps its rows.
- [ ] **Step 2:** `npx vitest run tests/unit/apps.test.ts tests/unit/gate.test.ts tests/unit/sessions.test.ts tests/unit/schema.test.ts` → FAIL.
- [ ] **Step 3: Implement.** `useCode` is one `DELETE … RETURNING` by the code's hash; only then are time and fingerprint compared. `endSession` with `everywhere` also deletes the account's `app_codes`. `GET /api/login/app` stays the 404 of an unknown provider.
- [ ] **Step 4:** PASS, all unit tests and `npm run typecheck`. **Step 5:** Commit "feat: an app can have a login of its own".

### Task 3 (SITE): the browser's two screens

**Files:** create `src/loginApp.ts`, `tests/accounts/app.spec.ts`; modify `tools/site/account.mjs`, `tools/build-site.mjs`, `functions/_lib/signIn.ts`, `functions/api/login/[provider]/index.ts`, `src/main.ts`, `public/site.css`, `tests/unit/signIn.test.ts`.

**Interfaces, produces:** the page `/login/app/?check=<43>&state=<43>` (`check` is the fingerprint); goal `app`, which ends on `/login/app/` also when something went wrong; `?other` at `/api/login/<provider>` asks which person (Discord `prompt=consent`; Google asks always). `/login/*` has its rule against frames already.

- [ ] **Step 1: Failing tests** in `app.spec.ts`; the link is caught by a listener on the button's `href`, and the app's part is played with `page.request`:
```ts
test('not logged in: the two buttons, then "Log in as Mira", then the link')   // the link's code gives a key that reads Mira's account
test('logged in: "Log in as Mira" at once, and nothing opens before the press')
test('each press makes a new code; the words "You can close this tab" come and the button stays')
test('"Log in with another account" goes through the provider again, and the page then says Tom')
test('a name that looks like page code is shown as text')
test('without check or state, or with odd ones: "Start in the app: press Log in with browser there."') // no button
test('cancelled at Google: back here with the words, and the try goes on')
test('offline at the press: says so, and the button works again')
test('nobody can show it inside another page')                                   // the two headers
```
- [ ] **Step 2:** `npx playwright test -c playwright.accounts.config.ts app.spec.ts` → FAIL.
- [ ] **Step 3: Implement.** `check` and `state` go into `sessionStorage` and out of the address; the link is `cartogrim://login?code=<code>&state=<state>`, opened with `location.href`. The page reads `GET /api/my/account` for the name.
- [ ] **Step 4:** PASS, then all unit and accounts tests. **Step 5:** Commit "feat: open the desktop app from the browser". Run `browsers.yml` on the branch → all four green.

### Task 4 (APP, Rust): the key, and the calls with it

**Files:** create `src-tauri/src/login.rs`, `src-tauri/src/account.rs`; modify `src-tauri/src/lib.rs`, `Cargo.toml`, `tauri.conf.json` (link `cartogrim`), `capabilities/default.json`, `.github/workflows/build.yml`.

**Interfaces, produces (commands for the page):**
```rust
login_start(expect: Option<String>) -> Result<(), String>   // a new try, the one before is over; opens the browser
login_known() -> Option<String>                             // whose login is here: the account's id
login_forget() -> Result<(), String>
account_call(request) -> Response                           // headers method, path, account, type; raw body
//   answers one line of JSON {"status":200,"headers":{…}}, then the bytes; Err("offline") when there is no answer
// event "login" to the page: { ok: true, account: { id, name } } | { ok: false, why: "refused" | "offline" | "other" }
fn parse_link(url: &str) -> Option<(String, String)>        // code, state
fn good_path(path: &str) -> bool
```
- The key is kept as `.login` in the app's data folder: the app's own file commands refuse names with a dot in front already, and the file plugin gets a deny rule (`$APPDATA/.login`) and `forbid_file` at the start. Written beside and renamed, for this user only (mode 0600 on a Mac).
- `expect`: the account of the open map. When another logs in, the new login is ended at the website at once, the old one stays as it was, and the page hears `other`.
- The site's address is fixed when the app is built; `CARTOGRIM_SITE` at that moment makes one for the preview. Only headers on a list are handed to the page: `X-Revision`, `X-Name`, `ETag`, `X-Editor`, `Content-Type`.
- Gives up after 15 s without a connection or 30 s without a byte arriving; what is sent gets `max(120 s, 1 s for every 50 kB)`.

- [ ] **Step 1: Failing tests** (`cargo test`): `parse_link` takes the one form and refuses another scheme, host, path, a third part, a missing or doubled part, 42 and 44 letters, a fragment; `good_path` takes `projects/<id>?forever` and refuses `..`, `//`, `\`, `@`, `%2e`, an empty one; a link with another state, one without a try, and one a second time are refused; the fingerprint of a known secret is the known one; the key's file has mode 0600 and is replaced whole. Against a small server in the test: the key goes along, a redirect isn't followed, a slow but steady answer arrives whole, a silent one ends, and headers off the list stay out. With `tauri::test` and the real capabilities: `plugin:fs|read_file`, `exists`, `write_file` and `save_app_data`, `delete_app_data` on `.login` are all refused, and `list_app_data("")` doesn't name it.
- [ ] **Step 2:** `cargo test --manifest-path src-tauri/Cargo.toml` → FAIL. **Step 3:** implement; single-instance stays first and brings the window forward for every link. **Step 4:** PASS here; `build.yml` runs `cargo test` on Windows and Mac too.
- [ ] **Step 5:** Commit "feat: the app keeps a login that the page never sees".

### Task 5 (APP): every open project has its own home

The piece where work could get lost: built and tested before any page shows it.

**Files:** modify `src/ui/projectActions.ts`, `src/ui/shell.ts`, `src/account/home.ts`, `src/ui/dialogs.ts`, `src/settings/settings.ts`; test `tests/unit/ui/projectActions.test.ts`, `tests/unit/account/home.test.ts`.

**Interfaces, produces:**
```ts
type Where = 'account' | 'computer';
interface ActionsHome { /* as now, and */ files: boolean }       // projects may also be files: true on the desktop, false on the web
actions.where: Where | null                                       // of the open project; null when none is open
actions.newProject(): Promise<void>                               // with `files` the window asks where, and settings.newProjectsIn remembers it ('account' at first)
actions.fromFinished(id?: string): Promise<void>                  // the same question
actions.leave(): Promise<boolean>                                 // before the window closes or the login ends: a file asks Save, Don't save, Cancel; an account's project is sent or kept as a copy
```
Rules, each with its test:
1. A project from a file is never given to the home, and one from the account never goes into the recovery copy or the recent files.
2. From an account's project to a file: `home.leave()`, then the file, then `home.adopt(null)`. If the file can't be read, the project before stays open and goes on saving.
3. From a file to an account's project: the question about unsaved changes first; Cancel, or a save that failed, leaves everything as it was.
4. The recovery copy is cleared only when a file's project was saved, given up or replaced by a file's; before a file's project takes its place, today's question comes. Opening a project of the account doesn't touch it.
5. Save, Save as… and Download a copy… go by `where`.
6. With `files: false` nothing differs from today.

- [ ] **Step 1: Failing tests:** one for each rule, for all four ways between account and file, each with saved work, unsaved work, Cancel, and a file that can't be read; and a save under way while the other project is opened.
- [ ] **Step 2:** `npx vitest run tests/unit/ui tests/unit/account` → FAIL. **Step 3:** implement: `online` is asked through one function `inAccount()` and no longer through its being there. **Step 4:** PASS; then `projects`, `safety`, `updates`, `accountSaving` and `myMaps` specs → PASS unchanged.
- [ ] **Step 5:** Commit "refactor: each project knows where it lives".

### Task 6 (APP): the app starts with a login

**Files:** create `src/desktop/start.ts`, `src/desktop/accountFetch.ts`, `src/desktop/store.ts`, `src/ui/loginPage.ts`, `tests/e2e/desktopApp.ts`, `tests/e2e/desktopLogin.spec.ts`, `tests/unit/desktop/*.test.ts`; modify `src/main.ts`, `src/account/api.ts`, `src/account/start.ts`, `src/account/leave.ts`, `src/site.ts`, `src/ui/updateNotice.ts`, `src/ui/homeWindow.ts`, `src/ui/styles.css`.

**Interfaces:**
- Consumes: Task 4's commands, `ActionsHome.files`.
- Produces:
```ts
openDesktop(root: HTMLElement, platform: TauriPlatform): Promise<Account>   // shows the login page until there is a login
accountFetch: typeof fetch                                                  // through account_call
new AccountApi(account, get, version, { patient: true })                    // no clock of its own: the Rust side has one
store(platform): Pick<Platform, 'appDataRead' | …>                          // ':' in names becomes '.', and back
interface Keeps { sendWaiting(): Promise<void>; waiting(): Promise<boolean>; hasCopies(): Promise<boolean>; forget(): Promise<void> }
Account.keeps: Keeps                                                        // the web's AccountPlatform is one; the desktop's knows only copies
Trouble: also 'old-app' → "Update Cartogrim to open and save online."
class DesktopApp                                                            // tests: stands in for Tauri (files, dialogs, links, updates) over AccountSite, and outlives a reload
```
The last known `Me` is kept as `account.json`, for starts without internet.

- [ ] **Step 1: Failing tests** in `desktopLogin.spec.ts`:
```ts
test('the first start: one button, then "Waiting for your browser…", then My maps as Mira')
test('"Create one" and "Open it again" begin the same way, and only the last try counts')
test('a link nobody asked for changes nothing')           // event without a try: the page stays
test('"refused" and "offline" say what to do, and the button is back')
test('a new version shows on the login page, and can be installed there')
test('without internet: the first start asks for it; a later one opens My maps, and files work')
test('a login that has ended: the login page, at the next start with internet only')
test('log out: unsent work first, a file asks Save, Don\'t save, Cancel; then the login page, whose window closes') 
test('logging out deletes copies of the account, and no file, room, setting, pack or recent entry')
test('a login that ends with a map open: the circle says Log in; the same person goes on saving')
test('… and somebody else: "You logged in to another account. Log in as Mira to go on saving this project.", the map stays Mira\'s')
test('the circle, the menu and the profile are there; Add opens the account page in the browser')
```
Unit: `accountFetch` (status, headers, bytes, bytes as a list of numbers, `offline`); `store` (names of copies pass the app's `is_plain_name`, and come back as they were).
- [ ] **Step 2:** FAIL. **Step 3:** implement. `guardClose` is set on the login page too, since the page before had set one. The update check runs before the login page, with a runner that has nothing to save. Nothing of `startScreen.ts` is removed: the tests of the editor itself start there.
- [ ] **Step 4:** PASS, with the accounts' specs. **Step 5:** Commit "feat: the desktop app logs in through the browser".

### Task 7 (APP): My maps with two lists

**Files:** create `src/ui/recentFiles.ts` (the recent list and the offer to restore, out of `startScreen.ts`), `src/account/put.ts`, `tests/e2e/desktopMaps.spec.ts`, `tests/unit/account/put.test.ts`; modify `src/ui/myMaps.ts`, `src/ui/startScreen.ts`, `src/ui/topBar.ts`, `src/ui/homeWindow.ts`, `src/ui/dialogs.ts`, `src/ui/styles.css`.

**Interfaces, produces:**
```ts
buildRecentFiles(app, actions, more?: (e: RecentEntry) => MenuItem[]): { el: HTMLElement; refresh(): void }
putInAccount(api, loaded: LoadedArchive, name: string): Promise<void>     // pictures first, then the project; the same account error as a save
saveWords(home, desktop = false)                                         // desktop: "Saved in your account"; a file: "Saved on this computer"
```
- [ ] **Step 1: Failing tests:**
```ts
test('"In your account" and "On this computer", with what each has; the restore offer on top')
test('a file opens as a file, and Save writes the file; a card opens as the account\'s, and saves itself')
test('the status and the File menu say which it is')
test('New project asks where, and remembers it; so does a finished map')
test('Put in my account makes a copy, with own pictures and all floors, and the file is byte for byte as before')
test('… and says so when the account is full, offline, or a picture is too large; nothing half stays behind')
test('the account\'s list can\'t be reached: it says so, and the files are there')
test('changed on the web meanwhile: "This project was changed somewhere else.", both answers')
test('a project from a newer version: not opened, and not written over')
test('fits at 1024×700 with large text, light and dark')
```
- [ ] **Step 2:** FAIL. **Step 3:** implement. On the web no word changes, "in another window" included. **Step 4:** PASS, with `myMaps`, `projects`, `layout`, `restyle`. **Step 5:** Commit "feat: My maps on the desktop".

### Task 8 (APP): nothing is lost

**Files:** create `tests/e2e/desktopSafety.spec.ts`; modify what it shows to be wrong, and `src/ui/shell.ts` (`guardClose`, the updater and Cmd+Q all go through `actions.leave()`).

- [ ] **Step 1: Tests, each ending with a look at what the account, the files and the copies hold:**
```ts
test('the line breaks off in the middle of a save: sent again, once, and no second project')
test('closed while offline: the window closes after the copy is written; the next start offers "Go on with it" and sends it')
test('closed while the disk is full and offline: asks, and staying keeps the work')
test('a half-drawn wall and a name being typed are in what is kept, at closing, logging out and updating')
test('ten times from account to file and back, with a change each: every change is in its own place')
test('updating with an account\'s project open: sent or kept first, then installed')
test('a crash with a file open, then a project of the account opened: the restore offer is still there')
test('the computer slept: the first save afterwards goes through, or is kept')
```
- [ ] **Step 2:** run; those that pass at once are proven by breaking the code they guard. **Step 3:** fix what fails. **Step 4:** PASS, then all specs. **Step 5:** Commit "test: work is safe between account, files and a broken line".

### Task 9 (APP): the new name on the computer, and a real run on both systems

**Files:** create `src-tauri/windows/hooks.nsh`, `tools/release/try-installed.ps1`, `tools/release/try-installed.sh`, `.github/workflows/installed.yml`; modify `tauri.conf.json` (`productName` "Cartogrim", `installerHooks`, version), `Cargo.toml`, `package.json`, `docs/updates.md`, `README.md`.

On Windows the installer knows an app by its name, so a new name is a new app in a new folder. The hook after installing finds the old "Map Maker" of this user, runs its uninstaller silently and keeps the data. The Mac's updater puts the new app in the old one's place.

- [ ] **Step 1: The check first.** `installed.yml` (by dispatch) on both systems installs the released 0.15.0, starts it once, puts a recent file, a saved room and a setting into the app's data folder, then installs the new build the way the updater does (`/P /UPDATE` on Windows, the packed app over the old one on a Mac). Expected then: one Cartogrim among the installed programs; shortcuts on the desktop and in the Start menu, none to the old one; the three files as they were; the link `cartogrim://` reaches the open, the minimised and the closed app; the window closes from the login page, also after a reload; `.login` isn't there before a login. Without the hook it fails on Windows.
- [ ] **Step 2:** Write the hook. If a Mac doesn't learn the link from an update, the app registers itself at its start, and the check says so.
- [ ] **Step 3:** `installed.yml` → green on both. The website's `releases.ts` and `updates.ts` find the new file names by their endings already; a unit test there gets the new names.
- [ ] **Step 4:** Commit "feat: it is called Cartogrim on the computer too".

### Task 10 (SITE): the words that change with this version

**Files:** modify `tools/site/pages.mjs` (download), `content/privacy.md`, `content/terms.md`, `content/guide.md`, `content/changelog/0.16.0.md` (new), `content/testing.md`, `content/editor.json`, `tests/unit/site.test.ts`. On a branch of its own, `desktop-words`, which goes live only once the release is out.

- [ ] **Step 1: Failing tests:** no page says "without an account" or "needs no account"; the download page says "Free, with an account"; the change log's first line says that a login is needed once and that files stay where they are; no page says that the app is still called Map Maker.
- [ ] **Step 2:** Write them. The privacy page's section on the app says: it needs an account; the login is kept in a file on this computer; projects from the account go to the website, files don't; it asks for new versions and art packs. The terms: "…and open it with any account, also a new one."
- [ ] **Step 3:** PASS, and the pages looked at on phone and computer. Commit "docs: the desktop app and the account".

### Task 11: the whole, and going live

- [ ] **Step 1:** All tests of both repositories, `browsers.yml`, `installed.yml`, the speed tests.
- [ ] **Step 2:** One fresh reviewer, on the most capable model, reads both branches with a mind to break the login, with the Review Focus and the spec's "Done when". Critical and important points are fixed, each with a test that failed first.
- [ ] **Step 3:** With the owner's yes: `db/2027-01-desktop.sql` on the preview database, the branch on the preview address, and an app built for it. The owner or a tester goes through the four screens, opens a project made on the web, changes it, and finds the change on the web; on Windows, and on a Mac if somebody has one.
- [ ] **Step 4:** With the owner's yes, in this order: the change of the live database (the present site goes on working with it), the SITE branch into main, the APP branch into main once its checks are green.
- [ ] **Step 5:** The owner publishes the release v0.16.0. After the installers are attached: `desktop-words` into the site's main, one login with the released app, then the note for the testers. Its first line says that the app asks for a login once, and that their files stay.

## Calls made in this plan, for the owner to check

1. **Add** in the desktop's profile (a second way to log in) opens the website's account page in the browser, since the app's login isn't the browser's.
2. Logging in as somebody else while a map is open isn't taken: the app asks for the right person. To change accounts, log out first.
3. Logging out needs internet, as on the web.
4. The next version also brings the new name on the computer, in the same update as the login.
5. The trial has a made-up link name of its own and no real login, so that it can't get in the way of the real app.
