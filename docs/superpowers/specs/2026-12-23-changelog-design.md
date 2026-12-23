# Change log: design

**Why.** Testers now get updates inside the app, and need one place that says what each release changed.
The owner asked for a release change log like Minecraft's, and approved this design on 2026-12-23.

**What it is**
- `/changelog/`: every release, newest first, with version, title, date and a one-line summary.
- `/changelog/<version>/`: one page per release: a short intro, then New, Changed and Fixed, with
  pictures where they help, and links to the older and newer release.
- Public, in the site's parchment look, with no scripts. Downloads stay behind the tester code.
- Linked from the landing page's top menu and footer.

**Approaches considered**
- *Files in this repo (chosen by the owner):* full notes with pictures, works when GitHub is down;
  each release needs a file added.
- *Read live from GitHub releases:* no work per release, but only as good as the release description,
  and it breaks when the GitHub token expires.

**How**
- `content/changelog/<version>.md`: front matter (`title`, `date`, `summary`), then Markdown. The file
  name is the version. The build fails on a missing field, a bad date or a bad version.
- `tools/changelog.mjs` parses and renders; `tools/build-changelog.mjs` writes `public/changelog/`
  (git-ignored), which Vite copies into `dist/`.

**Not included:** search, comments, RSS, release dates or notes fetched from GitHub.

**Companion fix (app repo):** the release build passes the release description to the updater file, so
the app's "What's new" shows it.
