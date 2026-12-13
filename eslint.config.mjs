import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import { defineConfig, globalIgnores } from 'eslint/config';
import tooling from './tooling/eslint.mjs';

export default defineConfig(
  globalIgnores(['**/dist/**', '**/.astro/**', '**/coverage/**', 'storage/**']),
  js.configs.recommended,
  tooling,
  stylistic.configs.customize({
    semi: true,
    indent: 2,
    quotes: 'single',
    jsx: false,
  }),
);
