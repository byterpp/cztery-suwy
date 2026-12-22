import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'strip-local-redirect',
      apply: 'build',
      transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/<!-- build:remove -->[\s\S]*?<!-- \/build:remove -->/, '') },
    },
    // A single HTML file that also opens with a double click, no server needed.
    viteSingleFile(),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
