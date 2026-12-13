import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  outDir: '../../dist/frontend',
  server: { host: '127.0.0.1' },
  vite: {
    build: { emptyOutDir: true },
    server: {
      strictPort: true,
      proxy: { '^/api(?:/|[?]|$)': 'http://127.0.0.1:4322' },
    },
    resolve: {
      alias: {
        '@frontend': fileURLToPath(new URL('./src', import.meta.url)),
        '@common': fileURLToPath(new URL('../common', import.meta.url)),
      },
    },
  },
});
