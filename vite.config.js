import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5180 },
  css: { postcss: {} }, // no PostCSS here: stops Vite searching parent folders for a config
});
