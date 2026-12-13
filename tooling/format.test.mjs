import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ESLint } from 'eslint';

test('ESLint formats TypeScript statements in source files and Astro scripts', async () => {
  const eslint = new ESLint({ fix: true, fixTypes: ['layout'] });
  const input = 'const label:string="EntryPact"';
  const expected = 'const label: string = \'EntryPact\';';
  const astro = line => `---\n${line}\n---\n<p>{label}</p>\n<script>\n  ${line}\n  document.title = label;\n</script>\n`;

  for (const [filePath, source, formatted] of [
    ['packages/backend/src/example.ts', `export ${input}\n`, `export ${expected}\n`],
    ['packages/frontend/src/example.astro', astro(input), astro(expected)],
  ]) {
    const [result] = await eslint.lintText(source, { filePath });
    assert.deepEqual(result.messages, []);
    assert.equal(result.output, formatted);
  }
});
