# Short pages, an art pack library and a page for artists

## Why

The landing page holds everything: 9.5 screens on a computer, 11.4 on a phone. Art packs come fifth and the download
near the end. Map Maker is close to its first customers and an investor, so a visitor should find the app, the packs
and the way in without a long scroll, and see that packs can grow into a marketplace other artists earn from.

## Goals

- No page longer than about 3 screens on a 1280 × 800 computer or a 390 × 844 phone before anything is opened.
- Every main page is one tap away from every other, on a phone too.
- Anyone can download the app, without a code.
- A library of art packs, with a page for each pack, that a new pack joins by adding one content file.
- A page where an artist reads what we look for and leaves their details.

## Not in this work

Payments, accounts, uploads by artists, ratings, search, a custom domain, making the repositories private, and where
the app looks for updates. Selling packs gets its own design. Nothing on the site states a price, a share or a date.

## Approaches

1. **Several static pages, built from content files (chosen).** Fast, works without scripts, each page has its own
   address to share and to be found by. The change log is already built this way.
2. One page with tabs. Quicker to make, but everything still loads at once and a pack has no address of its own.
3. A site framework. Useful once there are accounts and payments; today it is a rewrite for nothing a visitor sees.

## Pages

All share one header (Features, Maps, Art packs, For artists, Download) and one footer, which adds the guide and the
change log. On a phone the header is the name, a Menu button and Download. The parchment look, its fonts and colours stay;
one dark band marks an art pack.

The parchment gets a real surface: paper grain with fibres, soft stains and darker edges round the whole sheet, from two
small repeating pictures (under 60 KB together) made by a script in `tools/`. The edges lie behind the content. Text and
links keep a contrast of at least 4.5 on the darkest stain.

| Address | Holds |
|---|---|
| `/` | The promise with one map, three reasons, the newest pack, a line for artists and one for the newest release |
| `/features/` | The editor's picture and the six crafts, each with a picture |
| `/maps/` | The 12 finished maps, the packs' maps and all rooms, by kind. A map opens large, with next and previous |
| `/art-packs/` | A card for each pack, then the planned ones under "Coming later" |
| `/art-packs/<id>/` | The pack's contents by group, size, version needed, how to install it, and how its art was made |
| `/artists/` | What a pack holds, how working together would go, getting paid, and the form |
| `/download/` | Windows and Mac, what to do about each one's warning, and the last three releases |
| `/guide`, `/changelog/…` | As now, with the new header. The guide opens for everyone |

`/packs/…` stays what it is: the address the app downloads packs from. It must not change, so the library is `/art-packs/`.

Old links keep working: `/#gate` goes to `/download/`, and `/#craft`, `/#maps`, `/#rooms` and `/#packs` to their pages.

## Content files

- `content/maps.json`: every map and room, with its name, line, size in squares, kind and, if it has one, its pack.
- `content/art-packs/<id>.json`: name, line, version needed, size, credit, how the art was made, and its groups of pieces.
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

## The artists' form

Name, email, a link to their work, and what they would like to make. All but the last are required. It is sent to
`/api/artists`, which posts it to a private Discord channel through a webhook kept as the secret `ARTISTS_WEBHOOK`.
The site itself stores no message.

- Checked on the server: same site only, 100 characters for name and email, 300 for the link (http or https only),
  1,000 for the text.
- The Discord message mentions nobody, whatever is typed into it.
- Against spam: a hidden field that people leave empty, and three messages a day from one address, counted in the
  existing store and forgotten after a day.
- If it can't be sent, the text stays in the form and the page says so. Until the secret is set, the page says the form
  isn't open yet instead of losing messages.
- Beside the button: "We only use this to reply to you. It goes to our private Discord."

## Honest wording

- The app is in "early access" and "free during early access".
- Packs are "free today". Selling is a plan; terms, rights included, are agreed in writing with each artist first.
- Each pack says how its art was made. Haunted Valley: "Art by Map Maker, made with AI image tools." The starter art gets
  the same line on the Features page.
- No testimonials, user numbers or claims we can't show.

## Checks

- Unit: the content files' errors, each page builder, open downloads, the form's limits, spam rules and failures.
- Browser, at both sizes: every page's header, links and pictures, the 3-screen limit, the filters, the large map by mouse
  and keyboard, the phone menu, old links, the form's success and failure, and the main pages without scripts.
- Nothing loads from another site.
- On the live site afterwards: both installers download, and the app still finds and installs Haunted Valley.

## Calls made here, for the owner to correct

1. The words "early access" and "free during early access".
2. Saying on the site that the art is made with AI.
3. The artists' messages go to Discord, not to a list on the site.
4. The planned packs show as names with one line, not pictures: jungle tombs, frozen north, grand city.
5. The six crafts lose their long texts and gain pictures.

## For the owner to do

Make a private Discord channel with a webhook, and save its address in Cloudflare as the secret `ARTISTS_WEBHOOK`. Never in
chat or in the repository.
