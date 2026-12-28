import { defineConfig } from 'vite';

// tools/build-site.mjs writes the pages to public/, so Vite only bundles their script, as /site.js.
export default defineConfig({
  appType: 'mpa',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rolldownOptions: { input: 'src/main.ts', output: { entryFileNames: 'site.js' } },
  },
  plugins: [{
    name: 'pages-in-dev',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/site.js') {
          res.writeHead(302, { Location: '/src/main.ts' }).end();
          return;
        }
        if (req.url?.endsWith('/')) req.url += 'index.html';
        next();
      });
    },
  }],
});
