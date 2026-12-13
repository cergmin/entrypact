import astro from 'eslint-plugin-astro';
import tseslint from 'typescript-eslint';

export default [
  {
    files: ['**/*.{ts,mts,cts}'],
    extends: [tseslint.configs.recommended],
  },
  ...astro.configs.recommended,
  {
    files: ['**/*.astro'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
    processor: 'astro/client-side-ts',
  },
];
