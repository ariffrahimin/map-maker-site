# Short pages and an art pack library

## Why

The landing page holds everything: 9.5 screens on a computer, 11.4 on a phone. Art packs come fifth and the download
near the end. Map Maker is close to its first customers and an investor, so a visitor should find the app, the packs
and the way in without a long scroll, and see that a pack library is growing.

## Goals

- No page longer than about 3 screens on a 1280 × 800 computer or a 390 × 844 phone before anything is opened.
- Every main page is one tap away from every other, on a phone too.
- Anyone can download the app, without a code.
- A library of art packs, with a page for each pack, that a new pack joins by adding one content file.

## Not in this work

A page for artists, paid packs, accounts, uploads, ratings, search, a custom domain, making the repositories private, and
where the app looks for updates. Artists and paid packs are a direction for later (the owner, 2026-12-28): the draft of the
artists' page is kept in `docs/drafts/artists.html`, which nothing builds, links to or serves. The site says nothing about
selling packs or sharing income.

## Approaches

1. **Several static pages, built from content files (chosen).** Fast, works without scripts, each page has its own
   address to share and to be found by. The change log is already built this way.
2. One page with tabs. Quicker to make, but everything still loads at once and a pack has no address of its own.
3. A site framework. Useful once there are accounts; today it is a rewrite for nothing a visitor sees.

## Pages

All share one header (Features, Maps, Art packs, Download) and one footer, which adds the guide and the
change log. On a phone the header is the name, a Menu button and Download. The parchment look, its fonts and colours stay;
one dark band marks an art pack.

The parchment gets a real surface: paper grain with fibres, soft stains and darker edges round the whole sheet, from two
small repeating pictures (under 60 KB together) made by a script in `tools/`. The edges lie behind the content. Text and
links keep a contrast of at least 4.5 on the darkest stain.

| Address | Holds |
|---|---|
| `/` | The promise with one map, three reasons, the newest pack, a line on the newest release and one on the packs coming soon |
| `/features/` | The editor's picture and the six crafts, each with a picture |
| `/maps/` | The 12 finished maps, the packs' maps and all rooms, by kind. A map opens large, with next and previous |
| `/art-packs/` | A card for each pack, then the planned ones under "Coming soon" |
| `/art-packs/<id>/` | The pack's contents by group, size, version needed, and how to install it |
| `/download/` | Windows and Mac, what to do about each one's warning, and the last three releases |
| `/guide/` | A short guide for anyone: install, a first map, into Roll20, art packs, updates, and when something goes wrong |
| `/guide/testing/` | The testers' checklist that is `/guide` today, open to all and linked at the end of the guide |
| `/changelog/…` | As now, with the new header and paper |

`/packs/…` stays what it is: the address the app downloads packs from. It must not change, so the library is `/art-packs/`.

Old links keep working: `/#gate` goes to `/download/`, and `/#craft`, `/#maps`, `/#rooms` and `/#packs` to their pages.

## Content files

- `content/maps.json`: every map and room, with its name, line, size in squares, kind and, if it has one, its pack.
- `content/art-packs/<id>.json`: name, line, version needed, size, and its groups of pieces.
- `content/art-packs/later.json`: the planned packs, a name and a line each.

The build stops, naming the file, when a field or a picture is missing. Piece pictures are 150 px copies; the pack itself
is only ever downloaded by the app. The build does not ask the network for anything.

## Downloads for anyone

- `/api/version` and `/api/download/<platform>` stop asking for a session. They keep reading the newest release that has
  both installers, and keep the five-minute memory of it.
- The two buttons are plain links, so they work without scripts. A script fills in the version and sizes. The likely
  system comes first; both always show.
- If GitHub doesn't answer, the page says "The downloads aren't ready right now. Please try again in a few minutes."
- The tester gate, its code form, sessions and the code-making tool leave the site. The codes stored in Cloudflare are
  not touched; the owner can delete them later.
- GitHub's own download counts replace the counts per tester.

## Wording

- The app is "free" and in "early access". Packs are "free".
- The site doesn't bring up how the art was made (the owner, 2026-12-28), and never calls it hand-painted or hand-drawn
  either. The 0.1.0 change log says "Ten hand-painted textures"; "hand-painted" goes.
- No testimonials, user numbers or claims we can't show.

## Checks

- Unit: the content files' errors, each page builder and open downloads.
- Browser, at both sizes: every page's header, links and pictures, the 3-screen limit, the filters, the large map by mouse
  and keyboard, the phone menu, old links, and the main pages without scripts.
- Nothing loads from another site.
- On the live site afterwards: both installers download, and the app still finds and installs Haunted Valley.

## Calls made here

1. The planned packs show as names with one line, not pictures: jungle tombs, frozen north, grand city.
2. The six crafts lose their long texts and gain pictures.
3. The guide is split in two, because its checklist is written for testers and not for someone who just wants a map.

There is nothing for the owner to set up.
