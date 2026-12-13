# 01 · Static frontend

Owner requirements recorded on 2026-12-13. The build generates a script-free [placeholder](../../packages/frontend/src/pages/index.astro) for testing static delivery. Product pages are pending.

## Scenario and product requirements

A user can open a direct link, sign in through the standard flow and navigate with scripts disabled. When JavaScript is enabled, internal transitions should be smooth and avoid full reloads. A page should only load code for features it uses.

## Technical requirements

- `pnpm build:frontend` generates static Astro HTML and assets in `dist/frontend/` at the repository root. No SSR, server adapter or Node.js runtime is required to serve files.
- The static build must resolve `@frontend` and `@common` imports, including subpaths, without shipping a runtime alias resolver.
- Use real links and native HTML forms. The [API](02-auth.md) must support form submissions and browser redirects without client-side `fetch` calls.
- Add navigation scripts only where useful. Preserve browser history and focus, and respect `prefers-reduced-motion`. [Astro view transitions](https://docs.astro.build/en/guides/view-transitions/) are one option. The router is undecided.
- PostCSS runs Autoprefixer against Browserslist. The initial target is `defaults`. Tailwind CSS and shadcn/ui are prohibited.
- Use BEM with camelCase parts. The supported patterns are `blockName__elementName_modName` and `blockName__elementName_modName_value`.

| Class | Purpose |
| --- | --- |
| `signInForm` | Block |
| `signInForm__submitButton` | Element |
| `signInForm__submitButton_isBusy` | Boolean modifier |
| `signInForm__submitButton_size_large` | Modifier with a value |

## Acceptance criteria for future pages

1. A static server can serve a deep link and refresh it without Astro running.
2. With JavaScript disabled, links, form submissions, error handling and sign-in retries work.
3. With JavaScript enabled, internal navigation preserves history, avoids a full reload and respects reduced motion.
4. Network requests contain no client code for unused features. Pages without enhancements ship no JavaScript. No secrets or private user data appear in static assets.

## Open questions

How should static pages and redirects convey individual errors and personalized information? Which screens are needed first? The [API spec](02-auth.md) covers the passkey constraint.
