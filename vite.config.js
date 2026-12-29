import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Builds the whole app into ONE self-contained HTML file (dist/index.html)
// so it can be opened by double-click / copied to a touch laptop and used offline.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 8000,
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
  },
  server: { host: true, port: 5173 },
});
