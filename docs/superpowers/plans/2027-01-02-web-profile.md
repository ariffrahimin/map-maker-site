# The profile in the web editor: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A GM sees on every screen of the web editor whose account is open, and does everything about it there.

**Architecture:** The server gets three small additions (the joining date, changing the name, adding a login from a window). In the editor one object holds what is known about the person; the circle, its menu and the profile window listen to it. Logging out and deleting move into one place that also works with a map open.

**Tech Stack:** as it is: TypeScript, Cloudflare Pages Functions, D1, Vitest, Playwright. No new package.

**Spec:** `docs/superpowers/specs/2027-01-02-profile-and-desktop-login-design.md`, part A only. Pictures: the sheet "part-a-web" the owner has.

**Repositories:** SITE = `map-maker-site`, branch `profile`. APP = `roll20-map-maker`, a new branch `profile` from its main.

## Global Constraints

- The desktop app stays exactly as it is: everything here exists only when `startShell` gets an `account`.
- No database change. No profile picture, no email address, no new cookie.
- Editors that are open during the change go on working: answers only gain fields, and old messages keep their meaning.
- Names are put on the page as text, never as HTML.
- No prices, plans or costs in either repository. Nothing on the site about how pictures are made.
- Words on screen exactly as in the spec. Sizes of text multiply by `--text-scale`; colours come from the theme's variables.
- Tests first, each seen failing. One browser test run at a time.
- Nothing goes into a main branch or to Cloudflare without the owner's word.

## Review Focus

1. Logging out with a half-drawn wall or a name still being typed: it is saved before the login ends (Task 4).
2. The page closing itself after logging out must not write a copy of the work back into the browser (Task 4).
3. The answer to "delete my account" getting lost on the way: the editor finds out, and doesn't claim it failed (Task 4).
4. A name in two windows: changed in one, the other shows it, and its question before deleting asks for the new one (Tasks 2, 5).
5. A letter-less name: an emoji, a combined character, `<img src=x>` (Task 2).

---

### Task 1 (SITE): The server's side

**Files:** modify `functions/api/my/account.ts`, `functions/_lib/signIn.ts`, `src/login.ts`, `tools/site/account.mjs`; test `tests/unit/account.test.ts`, `tests/unit/signIn.test.ts`, `tests/accounts/login.spec.ts`.

**Interfaces, produces:**
- `GET /api/my/account` also has `joined: number` (ms).
- `PATCH /api/my/account` with `{ name: string }` → 200 `{ name }`, the cleaned name; 400 `bad` for an empty one or none.
- Goal `add-window` at `/api/login/<provider>?to=add-window`. It ends on `/login/done/`, or `/login/done/?problem=<word>`.

- [ ] **Step 1: Failing tests.** In `account.test.ts`, `joined: T0` joins the expected answer of "tells the account", and:
```ts
it('changes the name', async () => {
  const w = await world(), a = await w.join('a', 'Mira'), b = await w.join('b', 'Tom');
  const to = (name: unknown) => a('/api/my/account', { method: 'PATCH', body: { name } });
  expect(await answer(await to('  Mira \n of  Ash '))).toEqual([200, { name: 'Mira of Ash' }]);
  expect(await answer(await to('🐉'.repeat(90)))).toEqual([200, { name: '🐉'.repeat(80) }]);
  for (const bad of ['', '  ', 7, undefined]) expect((await to(bad)).status).toBe(400);
  expect((await (await a('/api/my/account')).json()).name).toBe('🐉'.repeat(80));
  expect((await (await b('/api/my/account')).json()).name).toBe('Tom');
});
```
In `signIn.test.ts`, beside the tests of `add`: with `add-window` a second login ends at `/login/done/`; one that belongs to somebody else at `/login/done/?problem=taken`; cancelled at `/login/done/?problem=cancelled`; stale at `/login/done/?problem=stale`; a later login keeps a changed name. In `login.spec.ts`: after `add-window` the other page hears `login`; with `?problem=taken` the heading is "That didn't work", the alert has the words of `PROBLEMS.taken`, and nothing is sent to other windows.
- [ ] **Step 2:** `npx vitest run tests/unit/account.test.ts tests/unit/signIn.test.ts` → FAIL.
- [ ] **Step 3: Implement.** `onRequestPatch` uses `cleanName(name, '')`. `add-window` joins `GOALS` and `PLACES`; `back.ts` treats it as `add`; `problem()` sends it to `/login/done/`, stale too. `startLogin` on the done page: with a known problem it shows that and stays silent; else it posts `login` as now.
- [ ] **Step 4:** the same command, and `npm run typecheck` → PASS. Accounts tests: `login.spec.ts` → PASS.
- [ ] **Step 5:** Commit "feat: the account knows its day, takes a new name, and adds a login from a window".

### Task 2 (APP): What is known about the person

**Files:** create `src/account/person.ts`, `tests/unit/account/person.test.ts`; modify `src/account/api.ts`, `src/account/start.ts`, `tests/unit/account/api.test.ts`, `tests/e2e/accountSite.ts`.

**Interfaces, produces:**
```ts
interface Me { /* as now, and */ logins: ('google' | 'discord')[]; joined: number }
api.changeName(name: string): Promise<string>
api.logout(everywhere?: boolean): Promise<void>
api.deleteAccount(name: string): Promise<void>

class Person {
  constructor(me: Me, api: Pick<AccountApi, 'me' | 'changeName'>, windows: Pick<BroadcastChannel, 'postMessage'>)
  readonly me: Me; readonly loggedOut: boolean
  onChange(cb: () => void): () => void
  refresh(): Promise<void>            // never rejects
  changeName(name: string): Promise<void>
  ended(is: boolean): void            // from AccountHome's state
}
firstLetter(name: string): string     // first whole character, upper case
```
`Account` gets `person: Person`. Between windows there are two more words: `person` (something changed, ask again) and `deleted`.

- [ ] **Step 1: Failing tests.**
```ts
it.each([['mira', 'M'], ['élan', 'É'], ['👩‍🚀 Ada', '👩‍🚀'], ['龍', '龍'], ['<img src=x>', '<']])('%s has the letter %s', (name, letter) => expect(firstLetter(name)).toBe(letter));
```
And for `Person`: `refresh` takes new numbers and tells once; offline leaves everything as it was; `login` makes `loggedOut` true, and the next good answer false; `other-account` changes nothing; of two refreshes the later one counts; `changeName` shows the name that the server gave back and posts `person`; when it fails, it rejects and the old name stays.
- [ ] **Step 2:** `npx vitest run tests/unit/account` → FAIL. **Step 3:** implement; `firstLetter` with `Intl.Segmenter`. `AccountSite` learns `joined`, `PATCH` and `DELETE account`, and `logout` with `everywhere`. **Step 4:** PASS, with `npm run typecheck`.
- [ ] **Step 5:** Commit "feat: one place that knows the person".

### Task 3 (APP): The circle and its menu

**Files:** create `src/ui/person.ts`, `tests/e2e/person.spec.ts`; modify `src/ui/menu.ts`, `src/ui/icons.ts`, `src/ui/toolRail.ts`, `src/ui/shell.ts`, `src/ui/styles.css`.

**Interfaces:**
- Consumes: `Person`, `firstLetter`.
- Produces:
```ts
showMenu(at, items, anchor?, head?: HTMLElement)      // head stands above the items, is no item itself
MenuItem.icon?: IconName                              // new icons: person, gear, help, report, logout, packs
interface PersonActions { profile(): void; myMaps?(): void; settings(): void; page(name: 'guide' | 'report'): void; logOut(): void }
buildPersonButton(person: Person, actions: PersonActions): HTMLButtonElement   // button.rail-button.rail-person
buildToolRail(app: App, foot?: HTMLElement): HTMLElement                       // tools in div.rail-tools, foot below
```

- [ ] **Step 1: Failing tests** in `person.spec.ts`, with `openEditor` and `AccountSite`:
```ts
test('the circle tells whose account it is, and its menu has everything')
  // button "Mira, your account"; items in order: Profile, My maps, Settings…, How to use Cartogrim, Report something…, Log out
  // the head: "3 of 10 projects · 12 of 100 MB", and the new numbers after the site's change, without opening it again
test('by keyboard') // Tab reaches it after Grid; Enter opens; arrows, Esc back to the circle; the tool hasn't changed
test('any name') // '👩‍🚀 Ada', 80 letters, '<img src=x>': shown as text, button no wider than the rail, title is the whole name
test('a login that ended') // state login → the button is "Log in"; it opens the login window; 'login' from another window → Mira again, map still open
for (const size of [[1440, 900], [1366, 625], [1280, 585], [1024, 700]]) for (const text of ['normal', 'large'])
  test(`fits at ${size} with ${text} text`) // .rail-tools doesn't scroll, circle whole inside the window, every tool button ≥ 24 px high
test('lower still, the tools scroll and the circle stays') // 1280×420
```
And in `accountSaving.spec.ts`, "without an account everything is as it was" gets: no `.rail-person`.
- [ ] **Step 2:** run the file → FAIL. **Step 3:** implement. Measured in a trial: below 680 px of height buttons have padding `3px 2px 2px` and gap 1 px, the divider margin 3 px; below 600 px the words are hidden, which then have to stay as the buttons' names. Circle 30 px, menu 250 px wide, opened with `up` beside the rail. `shell.ts` passes `home.state.is === 'login'` on to `person.ended`, and refreshes on `login` and `person` from other windows.
- [ ] **Step 4:** PASS; then `layout`, `shortcuts`, `help`, `restyle`, `mapSwitcher` and `accountSaving` specs → PASS, since the rail's inside and the menu changed.
- [ ] **Step 5:** Commit "feat: whose account it is, at the bottom of the rail".

### Task 4 (APP): One way out

**Files:** create `src/account/leave.ts`, `tests/unit/account/leave.test.ts`; modify `src/ui/myMaps.ts` (its `logOut` goes), `src/ui/shell.ts`, `tests/e2e/person.spec.ts`.

**Interfaces, produces:**
```ts
createLeave(needs: { account: Pick<Account, 'api' | 'platform' | 'windows'>; home: Pick<AccountHome, 'saveNow' | 'giveUp'>;
  sure: () => Promise<boolean>; toLogin: () => void }): {
  logOut(everywhere?: boolean): Promise<boolean>;     // false: the person stayed. Rejects with an AccountError when the site can't be reached
  deleteAccount(name: string): Promise<void> }
```

- [ ] **Step 1: Failing tests** with a list of what was called:
```ts
it('logs out in this order') // saveNow, sendWaiting, logout, giveUp, forget, 'logout' to the windows, toLogin
it('asks when something is only here, and No changes nothing') // nothing after the question
it('not reached: nothing is deleted here') // logout rejects offline → no giveUp, no forget; the project goes on saving
it('a login that has ended already counts as out')
it('deletes: the server first, then here') // deleteAccount, giveUp, forget, 'deleted', toLogin
it('a lost answer is looked into') // deleteAccount offline, then me() says login → done as above; me() answers → rejects
it('a wrong name') // bad → rejects, nothing deleted here
```
In `person.spec.ts`: log out with a half-drawn wall and with a map's name being typed → both are in the saved project; log out while offline → the question, and No goes on with the map; after logging out, IndexedDB has no key of the account, also once the page is gone; a second window with a map open goes to the login page on `logout` after saving, and on `deleted` at once without leaving a copy.
- [ ] **Step 2:** FAIL. **Step 3:** implement. `saveNow()` finishes drawings and typing by itself. `giveUp()` comes before `forget()`, because the page saves once more when it closes. The server refuses saves after a deletion, so saving isn't stopped before the server has said yes: that way nothing is lost when it says no. **Step 4:** PASS, with all of `tests/unit/account` and `myMaps.spec.ts`.
- [ ] **Step 5:** Commit "feat: logging out with a map open".

### Task 5 (APP): The profile window

**Files:** create `src/ui/profileWindow.ts`, `tests/e2e/profile.spec.ts`; modify `src/ui/shell.ts`, `src/ui/styles.css`, `src/account/when.ts` (`sinceWords(ms): string`, "January 2027", by the computer's time zone).

**Interfaces:** consumes `Person`, `createLeave`, `showRenameDialog`, `troubleWords`. Produces `openProfileWindow(app: App, person: Person, leave: ReturnType<typeof createLeave>): void`, a `dialog.modal.profile` built as `settingsWindow.ts` builds its own.

- [ ] **Step 1: Failing tests:**
```ts
test('shows the person over the map') // heading Mira; "Here since January 2027"; 3 of 10; 12 of 100 MB; Google "In use", Discord "Add"; the map is the same after Done
test('a new name is everywhere at once') // circle, menu, profile, and a second window; empty or cancelled changes nothing; offline says so and keeps the old one
test('a second login, without leaving the map') // Add opens /api/login/discord?to=add-window in a window; after 'login' Discord is "In use" and the hint is gone
test('log out everywhere asks first') // "This logs you out on every computer and browser, this one too."
test('deleting needs the name') // button off until the name is typed; the words name projects, pictures, saved rooms and logins; then the login page
test('a name changed elsewhere in the meantime') // bad → the profile shows the new name and asks for that
test('the editor’s keys rest') // B and Delete do nothing to the map while it is open; Esc closes; focus returns to the circle
```
Look at it in light and dark, and with large text at 1280×585: everything can be reached by scrolling.
- [ ] **Step 2:** FAIL. **Step 3:** implement. The bars are decoration for screen readers, the numbers say it. **Step 4:** PASS. **Step 5:** Commit "feat: the profile, over the map".

### Task 6 (APP): My maps with the same bar

**Files:** create `src/ui/sideBar.ts`; modify `src/ui/myMaps.ts`, `src/ui/projectActions.ts`, `src/ui/styles.css`, `tests/e2e/myMaps.spec.ts`, `tests/unit/ui/projectActions.test.ts`.

**Interfaces:**
- Consumes: `buildPersonButton` (without `myMaps`), `openPacksWindow`, `openSettingsWindow`, `TEMPLATES`, `templateThumb`, `floorsFromChoice`.
- Produces: `buildSideBar(app: App, foot: HTMLElement): HTMLElement` (`nav.side-rail`, "Cartogrim"), and `ProjectActions.fromFinished(id?: string): Promise<void>`. With an id it makes a project with that map's floors, named after the map. Without one it asks with the New map window first; the project gets the name typed there.

- [ ] **Step 1: Failing tests.** Unit: `fromFinished('crossing-inn')` gives a project "The Crossing Inn" with three floors, the ground floor open; with a full account it says so and makes nothing; cancelling the window makes nothing. Browser:
```ts
test('the bar and the finished maps') // My maps (aria-current="page"), Art packs, Settings, circle; four maps with pictures; one click → open, named, saved online
test('All finished maps… has the art packs’ maps too')
```
The present tests find the person by "Mira, your account" from now on, and "all of it by keyboard" goes through the bar. At 700 px of width nothing lies on top of anything.
- [ ] **Step 2:** FAIL. **Step 3:** implement. The four: The Crossing Inn, The Sunken Crypt, Alder Bridge, Greywatch Keep. The name at the top right and the Settings button at the bottom go; the numbers at the bottom stay. **Step 4:** PASS, with `templates`, `projects` and `packsWindow` specs. **Step 5:** Commit "feat: My maps with the bar, and finished maps to start from".

### Task 7 (SITE): The account page, the words, and the whole together

**Files:** modify `tools/site/account.mjs`, `src/account.ts`, `content/privacy.md`, `content/guide.md`, `content/testing.md`, `content/editor.json`, `tests/accounts/account.spec.ts`, `tests/accounts/whole.spec.ts`.

- [ ] **Step 1: Failing tests.** `account.spec.ts`: "Change name…" opens a question with the present name; the new one is the heading, and an open editor shows it. `whole.spec.ts`, with the real server and the real editor: change the name, add Discord with a map open and log in with it in another browser, log out with unsaved work and find it after logging in again, delete the account from the editor with a second window open, after which nothing of it is in the database, the bucket or the browser.
- [ ] **Step 2:** FAIL. **Step 3:** implement. The page posts `person` after a change and `deleted` after deleting. Privacy: "**The name they show for you**, or the one you choose, so that you see whose account is open." and its date. Guide and testing: the circle, the profile, finished maps. Push APP's branch and put its commit into `content/editor.json`, the live one as `before`.
- [ ] **Step 4:** Full suites: APP unit, typecheck and the full browser tests on GitHub (by dispatch on `profile`); SITE unit, `test:e2e`, accounts, and `browsers.yml` by dispatch for Firefox and Safari's engine → all green.
- [ ] **Step 5:** Commit "feat: the profile on the website, and the editor that has it". One fresh reviewer over both branches, with this plan, the spec and the Review Focus. Fix what is important, each with a test that failed first.

### Task 8: Going live, each step with the owner's word

- [ ] **Step 1:** Push SITE's `profile` to the branch `accounts` too: only that preview address and the live one are registered with Google and Discord. The owner tries it there with their own login.
- [ ] **Step 2:** After their yes: APP's `profile` into its main, then SITE's `profile` into its main.
- [ ] **Step 3:** Live: all pages answer, the editor has the new version, both logins lead to Google and Discord. The owner logs in once and opens the profile. The desktop app 0.15.0 still finds its packs and updates.
- [ ] **Step 4:** The change log and the note for Discord, together with those of the web version that are still to come.

## Spec coverage

Circle, sizes, names, keys: 2, 3. Menu: 3. Profile, name, adding a login, deleting: 1, 5. Logging out: 4. Ended login, somebody else's login: 2, 3. My maps: 6. Account page, privacy: 7. Going live: 8. Part B has its own plan later.
