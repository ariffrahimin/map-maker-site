import { defineConfig } from 'vite';
import { readReleases, renderLatest } from './tools/changelog.mjs';

const LATEST = '<!-- latest releases -->';

export default defineConfig({
  build: { outDir: 'dist', emptyOutDir: true },
  plugins: [{
    // The landing page's newest releases come from content/changelog, so they are never out of date.
    name: 'latest-releases',
    transformIndexHtml(html) {
      if (!html.includes(LATEST)) throw new Error(`index.html has no ${LATEST}`);
      return html.replace(LATEST, () => renderLatest(readReleases('content/changelog'), 3));
    },
  }],
});
