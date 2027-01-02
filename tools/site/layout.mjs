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
<link rel="stylesheet" href="/site.css">
<script>document.documentElement.classList.add('js')</script>
<script type="module" src="/site.js" onerror="document.documentElement.classList.remove('js')"></script>
</head>
<body>
<header class="top">
<a class="brand" href="/">Cartogrim</a>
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
<div><span class="brand">Cartogrim</span><p>A battle-map painter in early access. Called Map Maker until January 2027. Not affiliated with Roll20.</p></div>
<nav aria-label="More">
${MORE.map(([to, name]) => `<a href="${to}">${name}</a>`).join('\n')}
</nav>
</div></footer>
</body>
</html>
`;
}
