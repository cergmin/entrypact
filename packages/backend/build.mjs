import { cp } from 'node:fs/promises';
import { build } from 'esbuild';

await build({
  entryPoints: ['packages/backend/src/server.ts'],
  platform: 'node',
  target: 'node26',
  format: 'esm',
  bundle: true,
  minify: true,
  banner: { js: 'import { createRequire } from \'node:module\'; const require = createRequire(import.meta.url);' },
  outfile: 'dist/backend/server.mjs',
});
await cp('packages/backend/drizzle', 'dist/backend/drizzle', {
  recursive: true,
  filter: path => !path.endsWith('_snapshot.json'),
});
