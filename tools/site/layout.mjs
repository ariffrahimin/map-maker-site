// The frame every page shares: head, header, footer. The Cloudflare functions use it too, so nothing here needs Node.

export const SITE = 'https://cartogrim.com';
/** Its older address. It has to go on working: desktop versions up to 0.15.0 get updates and art packs there. */
export const OLD_HOST = 'map-maker-site.pages.dev';

/** The header's links. Download is its button. */
export const NAV = [['/features/', 'Features'], ['/maps/', 'Maps'], ['/art-packs/', 'Art packs']];
const MORE = [...NAV, ['/download/', 'Download'], ['/guide/', 'Guide'], ['/changelog/', 'Change log'], ['/report/', 'Report something'], ['/privacy/', 'Privacy'], ['/terms/', 'Terms']];

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** @param {string} text */
export const escapeHtml = (text) => text.replace(/[&<>"']/g, (c) => ENTITIES[c]);

/** The sign of Cartogrim: a round tower seen from above, its open door makes it a C, with a light inside. */
const LOGO = '<svg class="logo" viewBox="-6 0 100 100" width="34" height="34" fill="currentColor" aria-hidden="true"><path d="M70.3 67.0L87.5 81.5A49 49 0 0 1 65.9 96.4L62.9 87.8A40 40 0 0 1 41.5 89.1L39.6 97.9A49 49 0 0 1 16.4 85.6L22.6 79.1A40 40 0 0 1 11.5 60.7L2.8 63.1A49 49 0 0 1 2.8 36.9L11.5 39.3A40 40 0 0 1 22.6 20.9L16.4 14.4A49 49 0 0 1 39.6 2.1L41.5 10.9A40 40 0 0 1 62.9 12.2L65.9 3.6A49 49 0 0 1 87.5 18.5L70.3 33.0A26.5 26.5 0 1 0 70.3 67.0z"/><path class="light" d="M50.0 32.0L54.2 45.8L68.0 50.0L54.2 54.2L50.0 68.0L45.8 54.2L32.0 50.0L45.8 45.8z"/></svg>';

/**
 * A whole page. `main` is trusted markup: callers escape any text they put in it.
 * @param {{ title: string, description: string, path: string, main: string, picture?: string }} page
 */
export function page({ title, description, path, main, picture = '/og.jpg' }) {
  const link = ([to, name]) => `<a href="${to}"${path.startsWith(to) ? ' aria-current="page"' : ''}>${name}</a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}${picture}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/site.css">
<script>document.documentElement.classList.add('js')</script>
<script type="module" src="/site.js" onerror="document.documentElement.classList.remove('js')"></script>
</head>
<body>
<header class="top">
<a class="brand" href="/">${LOGO}Cartogrim</a>
<details class="menu"><summary>Menu</summary></details>
<nav class="links" aria-label="Main">
${NAV.map(link).join('\n')}
</nav>
<a class="enter" href="/login/">Log in</a>
<a class="btn small" href="/download/">Download</a>
</header>

<main>
${main}
</main>

<footer class="foot"><div class="wide">
<div><span class="brand">${LOGO}Cartogrim</span><p>A battle-map painter in early access. Called Map Maker until January 2027. Not affiliated with Roll20.</p></div>
<nav aria-label="More">
${MORE.map(([to, name]) => `<a href="${to}">${name}</a>`).join('\n')}
</nav>
</div></footer>
</body>
</html>
`;
}
