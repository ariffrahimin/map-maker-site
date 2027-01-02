# Your profile in the editor, and logging in on the desktop

Two parts that go live one after the other: **A**, the profile in the web editor, and **B**, logging in on the desktop.
B is the third step of "web first" and now comes before the front page with the video. Waiting for the owner's review;
nothing of it is built.

## Why

The owner, on 2027-01-02: "my ick is when user is in the editor both desktop and web, there is no profile. even in the
web its just a drop down and when click account it goes to homepage account page."

The editor doesn't show whose it is. Today a name stands at the top of My maps only. It opens a small list, and Account
there leads out of the editor to a page of the website. While a map is open there is nothing at all, and the desktop app
doesn't know accounts.

## What Inkarnate does, and what we take

From the owner's three screenshots. They show Inkarnate's home and profile, not its map editor.

| Inkarnate | Cartogrim |
|---|---|
| A round person button, always at the bottom of the left bar | The same, and also while a map is open |
| It opens a grouped menu: you, help, log out | The same, with what we have |
| The profile opens inside the app, with the bar still there | A window over the map or over My maps |
| Edit Profile on the profile itself | Change name… on the profile itself |
| Home shows templates to start from | My maps shows finished maps to start from |
| Followers, a feed, a store, notifications | Left out: nothing stands behind them here |

## Goals

- On every screen of the editor a GM sees whose account is open, and reaches everything about it with two clicks.
- Nothing about the account leads out of the editor, except choosing a second way to log in, which Google and Discord
  only allow on their own pages.
- The desktop app logs in through the browser, and then shows and saves the same projects as the web.
- The desktop app without an account works exactly as it does today.

## Not in this part

Profile pictures, public profiles, sharing maps, notifications, removing a way to log in, pictures of the maps on the
cards in My maps, the front page, showing who is logged in on the website's other pages.

## What would make it a failure

- Losing work, or saving it to the wrong person's account.
- Somebody getting into an account by sending a GM a link.
- A GM who never wanted an account being pushed to make one, or losing sight of the files on their computer.

---

# Part A: the profile in the web editor

## Approaches

1. **A circle at the bottom of the left bar, a menu, and a window (recommended).** It is the same place on My maps and in
   an open map, it is where Inkarnate's users look, and the space is free. At small window heights the tools have to
   move closer together.
2. A circle at the top right, beside Export. Also common, but the bar there is the fullest place in the editor: project
   name, save status, undo, redo and export.
3. A whole page for the profile, as at Inkarnate. It has to leave the map to show a name and two numbers.

## What people see

**The circle.** At the very bottom of the left bar: the first letter of the name in a filled circle, the name below it,
cut off with dots when it is long. Its tooltip gives the whole name.

**The menu.** Opens upwards beside the circle.

```
 (M)  Mira
      3 of 10 projects · 12 of 100 MB
 ---------------------------
 Profile
 My maps
 Settings…
 ---------------------------
 How to use Cartogrim
 Report something…
 ---------------------------
 Log out
```

On My maps itself, the line "My maps" is left out. The numbers are those last heard; they are asked for again when the
menu opens and change in place. File, Help and the other menus at the top stay as they are.

**The profile.** A window like Settings.

```
 (M)  Mira                              [Change name…]
      Here since January 2027
 Your space
   Projects                                  3 of 10
   Maps, pictures and saved rooms       12 of 100 MB
 Ways to log in
   Google                                     In use
   Discord                                     [Add]
   A second way keeps your maps safe if you lose the first.
 [Log out] [Log out everywhere]   Delete my account…
                                              [Done]
```

- **Change name…** asks for one line, filled with the present name, 1 to 80 characters. It changes at once in the circle,
  the menu, the profile and other open windows. A later login with Google or Discord doesn't change it back (it doesn't
  today either).
- **Add** opens Google or Discord in a small window. When that closes, the profile shows the new way. If that login
  belongs to another account already, the small window says so and nothing changes.
- **Log out** does what it does today: what isn't online yet is sent first, and if something can't be sent the editor
  asks before it is deleted here. New is that it can be done while a map is open.
- **Log out everywhere** asks first: "This logs you out on every computer and browser, this one too." Then it does the
  same as Log out.
- **Delete my account…** asks for the name to be typed, as the website's account page does. It says what goes: all
  projects, pictures, saved rooms and logins, at once and for good.

**When the login has ended.** The circle turns into a dashed outline with a person in it and the words "Log in". A click
opens the login window that exists today. The open map stays, and its changes stay on this computer until then.

**My maps.** The same left bar: My maps, Art packs, Settings, and the circle at the bottom. The name at the top right and
the Settings button at the bottom go. Below the projects comes a new row, **Start from a finished map**, with four maps
and "All finished maps…". A click on one makes a project with that map, named after it, and opens it. "All finished
maps…" opens the New map window as it is, art packs' maps included, and makes the project from what is chosen there.

**The website's account page** stays, for phones and for links that exist. It gets Change name… too, so that both say the
same.

## Rules that matter

- **The circle always fits.** Tried in the real editor: the eight tools, Grid and the circle fit without scrolling in
  windows of 1440×900, 1366×625, 1280×585 and 1024×700, and the first two also with large text. Below 680 px of height
  the buttons move closer together, and below 600 px they lose their words and keep their tooltips. If it is lower
  still, the tools scroll and the circle stays in place.
- **The name can be anything.** The circle shows the first whole character, so that an emoji or an accented letter isn't
  cut in two. The name is shown as text, never as page code.
- **Keys.** The circle is reached with Tab, after the tools. Arrow keys move in the menu and Esc closes it. The editor's
  own shortcuts do nothing while the profile is open. Screen readers hear "Mira, your account".
- **Whose work is open.** If somebody else logs in in another tab, this window keeps showing the person whose project is
  open, with today's message. The circle never changes to another person under an open map.
- **Before deleting the account,** saving stops, and the copies on this computer are deleted after the server has said
  yes. If the server can't be reached, nothing is deleted anywhere.

## How it is built

**Server, goes live first.** Old editors keep working with it.

- `GET /api/my/account` also gives `joined`, which the database holds already.
- `PATCH /api/my/account` with `{ name }`. It uses `cleanName`, and refuses an empty name. The checks for changes that
  exist (own origin, `X-Account`) cover it.
- A new goal for logins, `add-window`: as `add`, but it ends on `/login/done/`, also when something went wrong, which is
  then said there. That page already tells the other windows.

**Editor.**

- `src/ui/person.ts`: the circle, and its menu through `showMenu`, which gets room for a head and icons.
- `src/ui/profileWindow.ts`: built as `settingsWindow.ts` is.
- `src/ui/sideBar.ts`: the left bar of My maps, with the look of the tool rail.
- `logOut` moves from `myMaps.ts` to `src/account/leave.ts`, so that the menu, the profile, log out everywhere and delete
  all use one way out. With an open project it lands typing and finishes the drawing in hand before it saves.
- The person's state (name, numbers, logged in or not) lives in one place that the circle, the menu and the profile
  listen to. It gets "login ended" from `AccountHome`'s states.

## Done when

- Each thing in the pictures works in Chromium, Firefox and WebKit, in light and dark, also with the sizes above.
- Tests show: a name of 80 characters, an emoji name, a name that looks like page code; a second login added with a map
  open; logging out with unsaved work, online and offline; a login that ended with a map open; deleting the account with
  a map open and with a second window open.
- The accounts' present tests still pass, and the owner has tried it on the preview address.

---

# Part B: logging in on the desktop

## Approaches

**Where the GM logs in.** In their own browser. A login page inside the app's window isn't possible: Google refuses it
([their notice](https://developers.googleblog.com/2021/06/upcoming-security-changes-to-googles-oauth-2.0-authorization-endpoint.html)),
and in the browser they are often logged in already.

**How the login gets back to the app**

1. **The browser hands it to an address on the same computer (recommended).** While it waits, the app listens at
   `127.0.0.1` on a free port, which only programs on that computer can reach. Nothing has to be installed or registered,
   and the login can only ever arrive on the computer whose browser said yes. The weak point: a browser or a virus
   scanner might get in the way one day. Microsoft says it has no plans to restrict this kind of step in Edge, and also
   that a fault in an early version once did
   ([source](https://learn.microsoft.com/en-us/deployedge/ms-edge-local-network-access)).
2. A link of our own, `cartogrim://`. It brings the app to the front by itself. But it has to be registered by each
   installer, works only for the installed app ([Tauri's notes](https://v2.tauri.app/plugin/deep-linking/)), and is one
   more plugin. It is the way to fall back on if 1 fails its trial.
3. A short code to compare or type. Works everywhere. But a stranger can send a GM such a code with a story, and the
   stranger's app is then logged in. Not chosen, and not offered as a way out either, for that reason.

**What the desktop shows once logged in**

1. **Both, side by side (recommended):** the account's projects, and the files on this computer.
2. Only the account's. Simpler, but a GM's files would seem to be gone.
3. Keep every file and its online copy in step. That means settling conflicts between two places, for little gain.

## What people see

**Before.** The app starts as it does now, with no question about an account. The start page takes the shape of My maps:
the left bar, "On this computer" with the recent files, and the finished maps. The offer to restore unsaved work stays
at the top. At the bottom of the bar: a dashed circle, "Log in".

**Logging in.**

1. A click on it opens a small window in the app: "Your browser is open. Log in there, then come back." with **Open it
   again** and **Cancel**. Meanwhile the browser shows the website.
2. If the GM isn't logged in there, the usual two buttons come first.
3. Then the website asks: **"Log in the app?** The Cartogrim app on this computer wants to open Mira's account: your
   maps, and saving to them." **Yes, log in the app**, or **No**. Below: "Say yes only if you just pressed Log in in the
   app yourself. Not Mira? Log in as somebody else."
4. The page then says "You're logged in. Go back to the app." The app comes to the front where the system allows it, and
   the circle shows the M.

After ten minutes, or with Cancel, the app stops waiting. Logging in again is always possible. An open map stays open
all the while.

**After.** The circle, the menu and the profile are those of part A. My maps has two lists:

- **In your account:** the same cards as on the web.
- **On this computer:** the recent files, as now. Each has in its menu **Put in my account**, which makes a copy there.
  The file stays as it is, and the app says so.

**New project** asks where: **In my account** or **On this computer**. It remembers the last answer. Without an account
it doesn't ask. A finished map asks the same. **Open a file…** opens the file itself, as now, and saving goes to the
file; on the web it goes on making a project in the account.

**While working.** A project from the account saves itself, and the top bar says "Saved" as on the web. A project from a
file is saved with Save, as now. File has **Download a copy…** for the first and Save and Save as… for the second. The
status at the top always says which of the two it is. If the same project is changed on the web meanwhile, today's
question comes, with its words made right for two computers: "This project was changed somewhere else." **Keep mine as a
copy**, or **Open the newer one**.

**Without internet.** Files work as always. The account's list says that the website can't be reached. A project of the
account that is open goes on, its changes are kept on this computer, and they are sent when the connection is back or at
the next start.

**Logging out** sends what waits, asks if something can't be sent, closes a project of the account, and leaves every file
and a project from a file alone.

## Rules that matter

- **Only the app that asked gets in.** The app makes up a secret for each try and sends only its fingerprint along
  (SHA-256). The code that comes back through the browser works once, for 60 seconds, and only together with the secret.
  Whoever sees the code alone can do nothing with it.
- **The website only ever sends the code to `127.0.0.1`.** It takes a port number from the app, never an address.
- **A link from a stranger can't help them.** The code goes to the GM's own computer, where no app waits for it. A
  stranger's code sent to the GM's app is refused too, because it doesn't belong to that app's try.
- **A yes needs a click,** on a page that can't be shown inside another page, and that names the account.
- **The app's login is its own.** It isn't the browser's. Logging out in one leaves the other; Log out everywhere ends
  all. It ends 30 days after its last use, as on the web.
- **The editor's page never sees the key.** Only the Rust side holds it, and sends it to
  `https://cartogrim.com/api/my/` and to nowhere else. It is never written to a log.
- **Where the key is kept:** in a file of its own that only this user of the computer can read. The system's keychain
  would be the better place, but without a paid signature a Mac would ask for permission again after each update. When the
  app is signed, it moves there. A program that runs as the GM could read the file, as it could read much else of theirs.
- **Never to the wrong account.** Every save names the account it is for, as on the web. If a project is open and
  somebody else logs in, it isn't saved to theirs.
- **Older apps and a newer website.** The app says its version with each call. If the website can't serve it any more, it
  says "Update Cartogrim to open and save online", and files go on working. A project that a newer version has made
  isn't opened, and never overwritten.

## Limits of the first version

- **Saved rooms and settings stay on each computer.** On the web they are in the account. Bringing the two together
  needs answers to what happens with two rooms of one name, and it can follow once the login has proved itself.
- **No work on a project of the account that wasn't opened while online.** Who wants that saves it as a file.

## Data and privacy

Nothing new is learnt about anyone. The database gets one table for the codes, deleted when used or run out, and a mark
on each login saying whether it is a browser or an app.

The privacy page needs two changes. With part A: the name is the one Google or Discord shows, "or the one you choose".
With part B: what logging in on the desktop does and keeps. Both go in the change log, as the page promises.

## How it is built

**A trial first.** Before anything else, a throwaway app that only logs in, on Windows, a Mac and Linux, with the usual
browser of each. The owner or testers run it. If the way back to the app is blocked anywhere, approach 2 takes its place
and the rest of this design stays.

**Server.**

- `/login/app/?port=…&check=…&state=…`: the page with the question. It takes only a port from 1024 to 65535, and 43
  letters each for the other two. They wait in the tab while the GM logs in with Google or Discord (a new goal, `app`).
- `POST /api/my/app` with the fingerprint: called by Yes, gives a code. The page then goes to
  `http://127.0.0.1:<port>/?code=…&state=…`.
- `POST /api/login/app` with code and secret: gives the app's key, 32 random bytes. The database keeps only its hash.
- `/api/my/*` also accepts `Authorization: Bearer <key>`. Such a call is judged by the key alone: cookies are ignored,
  and it needs no `Origin`, since a browser never adds such a key by itself. A browser's login doesn't work as a key, nor
  the other way round.
- `sessions` gets a column `kind`, `web` or `app`; a new table `app_codes`. The change is tried on the preview database
  first.

**App, Rust side.**

- `login_start`, `login_cancel`, `login_end`, and `account_call` for everything under `/api/my/`. It uses `reqwest`,
  which the updater brings in already.
- The listener binds to `127.0.0.1` with a port the system picks. It answers only the request with the right `state`,
  sends the browser on to `/login/done/`, so that the code doesn't stay in the address bar, and closes.
- The editor's page may read the app's data folder today. The key's file is shut out of that by a deny rule, and a test
  shows that the page can't read it.

**App, editor side.**

- `AccountApi` takes its `fetch` from outside already. On the desktop it gets one that goes through `account_call`.
- Today a run of the editor is either all account or all files. On the desktop each open project brings its own home.
  This is the largest piece of the work, and where work could get lost, so it is built and tested before the pages.
- Copies of unsent work use names with a colon, which the desktop refuses in file names. There they get names that are
  valid on Windows, a Mac and Linux.

**The next desktop version** brings this together with the new name, the new icon, and the step that removes the old
"Map Maker" on Windows. Apps from before keep working and updating as now.

## What the owner has to do

- Part A: look at the preview, then say yes to going live.
- Part B: run the trial app on a computer. Say yes to the change of the live database, to the merges, and create the
  release as always. Nothing has to be changed at Google or Discord: the app's login goes through the website's.

## Done when

- A GM without an account sees no difference but the new start page, and all present desktop tests pass.
- On Windows and a Mac, a GM logs in, opens a project made on the web, changes it, and finds the change on the web.
- Tests show that each of these is refused: a code used twice, after 60 seconds, with a wrong secret or a wrong `state`;
  another address in place of the port; a browser's login used as a key; a key used as a cookie.
- Tests show that no work is lost: the connection breaking off in a save, the app being closed while offline, the login
  ending with a map open, a project changed on the web meanwhile, and switching between a file and a project of the
  account.
- A fresh reviewer has looked at the login with a mind to break it.

## Calls made here, for the owner to check

1. The circle stands at the bottom left, not at the top right.
2. It shows a letter, not the photo from Google or Discord. The privacy page promises that we keep none.
3. The profile is a window over the map, not a page of its own.
4. The website's account page stays, for phones.
5. My maps gets a row of finished maps to start from.
6. The desktop app never demands an account.
7. New project on the desktop asks where to keep it.
8. Saved rooms and settings on the desktop stay on the computer at first.
9. Part A goes live by itself, before part B is built.

## Left to the builder

The exact spacing of the bar at each height, and how the heights are measured with large text. Icons, and the words of
small messages in the voice of the present ones. Which four finished maps are shown. File names of the copies on the
desktop. How the address `127.0.0.1` is stood in for in tests.
