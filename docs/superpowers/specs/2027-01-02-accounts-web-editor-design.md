# Accounts and the web editor

Part 1 of "web first". The owner approved the outline on 2027-01-02. Work in two repositories: the server side and the
pages here, the editor's side in the app's.

## Why

The web version becomes the main way to use Map Maker and the desktop app the second. Someone should be making a map a
minute after hearing of it, find it again on any computer, and have an account that later plans can build on.

## The whole, in the order it goes live

1. **Accounts and the web editor** (this document).
2. The front page: a video on top, Register and Log in in place of Download.
3. The desktop app signs in through the browser and opens the same projects.
4. The video itself. It can be made alongside 2.

Each gets its own design. Until part 2, the front page and the Download page stay as they are, with a **Log in** button
in the header.

## Goals

- Continue with Google or Discord, and be in the editor with no form to fill in.
- Projects save themselves into the account and open on any computer.
- Nothing a GM does is lost by a broken connection, an ended login, a second window or a new version going live.
- Running costs stay at nothing for the first hundreds of people, and can't run away.

## Not in this part

Email and password, payment, sharing a map with others, working together, earlier versions of a project, trying the
editor without an account, the desktop app, editing on a phone.

## What would make it a failure

Lost work. One person seeing another's maps. A bill nobody expected. Installed desktop apps that stop working or stop
getting updates.

## Approaches

**Who checks the login**
1. **Our own sign-in with Google and Discord, on Cloudflare (chosen by the owner).** No passwords to keep, no monthly
   fee, no mail to send. Someone with neither account can't join.
2. Email and password too. Open to all, but mail needs an own domain and Cloudflare's paid plan, and passwords have to
   be kept safe. Can be added later to the same accounts.
3. A rented login service. Least to build, but one more company holds the accounts, and it costs as they grow.

**Where the editor lives**
1. **In this website, at `/editor/` (chosen).** One address, so one login cookie covers both.
2. A Pages project of its own. Two `pages.dev` addresses can't share a login, so it would need keys in the page.

**What is stored of a project**
1. **The map without its pictures, and the GM's own pictures once each (chosen).** Measured on six finished pack maps:
   the file is 6.0 to 9.2 MB, of which about 0.1 MB is the map. The rest is pack pictures every GM has alike.
2. The whole `.mapproject` at every save. Simplest, but some 75 times the storage and a slow save.

## What people see

**Login, `/login/`.** Two buttons, "Continue with Google" and "Continue with Discord", and a line with the privacy page
and the terms. The same buttons register a new person and log in a known one. Logged in, they land in the editor.

**My maps.** The editor's start screen, in place of Recent:

    Map Maker                                        Mira ▾
    My maps                       [New project] [Open a file…]
    ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
    │  Stillfjord  │ │ Curse night  │ │  Untitled    │
    │  2 maps      │ │  5 maps      │ │  1 map       │
    │  today 21:04 │ │  28 December │ │  3 December  │
    └──────────────┘ └──────────────┘ └──────────────┘
    3 of 10 projects · 12 of 100 MB

Each has Open, Rename, Duplicate, Download a copy and Delete. A deleted one waits 30 days under "Recently deleted"; it
needs space until then, and can be deleted for good sooner.
"Open a file…" takes a `.mapproject` or `.battlemap` from the computer into the account.

**In the editor.** Everything works as in the app. In place of "unsaved" the top bar says **Saved**, **Saving…** or
**Not online: kept on this computer**. Save saves at once; Save as… becomes **Download a copy…**, a full `.mapproject`
with its pictures that the desktop app opens. Exports go to the downloads, as in a browser today.

**Account, `/account/`.** The name, the ways to log in (a second one can be added, so that losing one doesn't lose the
maps), space used, Log out, Log out everywhere, Delete my account. Deleting asks for the name to be typed, and removes
the projects, pictures and login at once.

**On a phone** the editor says that it needs a computer with a mouse or trackpad; the account page works.

## Rules that matter

**Saving**
- A project saves 10 seconds after the last change, at the latest every 30 seconds while changes go on, and when the
  page is hidden or closed. What is half done, like a drag, is never in it; the present rules for taking a save hold.
- The recovery copy in the browser stays, one for each account and project. Opening My maps offers it when it is newer.
- Every save names the revision it started from, and knows its own earlier saves whose answers were lost. If the account has a newer one, nothing is overwritten. The editor asks:
  "This project was changed in another window." **Open the newer one** or **Keep mine as a copy**.
- No connection, or an ended login: work goes on, copies stay in the browser, and it tries again. An ended login offers
  to log in in a new window and then saves. If another account logs in there, nothing is saved into it.
- A save is whole or not at all: the new file is written first, the list turns to it, and then the old one goes.

**Pictures**
- Pictures from packs aren't sent. Opening a project downloads the packs it needs when the browser hasn't got them.
  If one can't be had, the editor says which and saves nothing in place of what is there.
- The GM's own pictures go up once each, named by their SHA-256, which the server checks. PNG, WebP and JPEG, at most
  15 MB each. One that no project uses any more is deleted.
- "Download a copy…" puts all pictures back in.

**Also in the account:** the settings, and saved rooms. A room is sent whole, with its pictures, and counts towards the
space: one made with pack art is about 1 MB (0.2 to 2.4 measured). It then opens anywhere without its pack. Downloaded
packs stay in the browser. Folders of own art must be chosen again on a new visit, as browsers don't allow more; what a
map uses is in the account.

**Logging out** removes that account's recovery copies, rooms and settings from the browser, after everything is saved
or the GM says it may go.

**Limits:** 10 projects and 100 MB for an account. A full account still opens, edits, downloads and deletes; only a new
project or a new picture is refused, with the reason. The limits belong to a plan, in one table, and each account names
its plan, so other plans can come without a change to the accounts.

**A ceiling on cost:** once all accounts together hold 8 GB, new pictures and new projects are refused with a plain
message. At 4 and at 8 GB the owner gets a line in the private Discord channel. Raising it is one setting.

**A new version going live** must not break an open window. Each version's files lie under `/editor/<version>/`, and the
one before stays online. A window finds out at its next save and offers to reload.

## Data and privacy

Kept for a person: Google's or Discord's number for them, the name they show, when they joined and last came, and their
plan. No email address, no birthday, no picture. Ask Google for `openid profile` and Discord for `identify` only.

New pages: `/privacy/`, which Google's sign-in asks for, and `/terms/`. Both in plain words, both read by the owner
before going live. The terms say that maps belong to the people who make them, that they can always be downloaded, and
that paid plans may come later. The guide and the front page say nothing of plans.

## How it is built

- **Cloudflare Pages Functions** here, as now. A **D1** database `map-maker` for accounts, logins, the list of projects
  and which pictures each uses. A private **R2** bucket `map-maker-accounts` for the files. A second pair for previews,
  so that a branch never touches people's maps.
- **Login:** the code flow, with PKCE where the provider offers it, and a `state` bound to the browser. Our login is 32 random bytes in a `__Host-`
  cookie (`HttpOnly`, `Secure`, `SameSite=Lax`), 30 days from the last visit; the database holds only its SHA-256.
- **Every call** that changes something checks the `Origin`. Every look-up is by account and project together; someone
  else's answers like one that isn't there.
- The server never unpacks a project: it stores up to 10 MB as it comes, which also keeps within the free plan's 10 ms.
- Nothing is removed by a timer. What is past its 30 days goes when its owner opens My maps.
- **The app** gets an account side beside `WebPlatform`. The desktop app and the tests keep the ones they have. Projects
  without pictures use the present format, with the missing pictures' names in the index.
- **Which editor is online** is one line in `content/editor.json`: a commit of the app's repository. The website's build
  fetches and builds it, and keeps the one before. No GitHub release is needed, and `/api/update` stays as it is.
- Browsers: today's Chrome, Edge, Firefox and Safari. All four are tried before going live.

## What the owner has to do

1. Make a Google login and a Discord application, with the addresses I write down, and save their four values as secrets
   in Cloudflare. Never in chat.
2. Say yes to the database and the buckets, which I then make.
3. Read the privacy page and the terms.
4. Better before going live than after: an own domain. Recovery copies and links stay behind at the old address.

## Done when

- A new person goes from `/login/` to a saved map without reading anything, in each of the four browsers.
- A map made in one browser opens in another with the same picture, own art and pack art included.
- Two windows, a cut connection, an ended login and a new version have each been tried in the middle of work, and
  nothing was lost.
- With two accounts, every address of one answers "not found" to the other.
- The desktop app 0.15.0 still works, updates and gets its packs.

## Left to the builder

Names of tables and addresses, the look of the cards within the present style, the exact wording, how tests stand in for
Google and Discord.
