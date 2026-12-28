# A place to report

Approved by the owner on 2026-12-28, in place of a public Discord invite.

**Why:** downloads are open to anyone, so people outside the Discord server need a way to say what is broken or missing.

**What visitors get:** `/report/`, linked in every footer, from the guide and from the testers' checklist. One form: what it is
(something is broken, an idea, something else), what they want to say, and, if they like, their system, app version, a
screenshot and how to reach them. Afterwards: "Thank you, it has arrived", or a plain message that it could not be sent, with
their words still there. It works without scripts too.

**Where it goes:** a private channel in the owner's Discord, through a webhook. Considered: GitHub issues (the repository is
public, so everyone could read reports and contact details) and storing them in Cloudflare (nothing tells the owner that one came).

**Rules**
- The webhook's address is the Pages secret `DISCORD_REPORTS`. It never reaches a page, a log or this repository.
- Limits: 2,500 characters, one PNG, JPEG or WebP of up to 8 MB, recognised by its contents rather than its name.
- Nobody can ping the server or hide a link behind other words in a report. Visitors' addresses (IP) are not passed on.
- A hidden field catches simple bots; they are told thank you and nothing is sent. Posts from other sites are refused.
- Nothing is stored on the site. The page says who reads a report.
- Turnstile is left out until there is real spam: it loads from another site and needs its own setup.

**Build:** `tools/site/report.mjs` (words, limits, page) → `functions/api/report.ts` (check, send) → `src/report.ts` (send
without leaving the page) → links, README. Each part starts with its failing test.
