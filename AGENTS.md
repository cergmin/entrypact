# EntryPact

Write all project text in English, including comments, README files, the memory bank, specs, examples, test descriptions and diagnostics. Keep this convention even when the discussion is in another language.

## Keep the memory bank current

1. At the start of every request, read the [index](memory-bank/README.md), [product brief](memory-bank/product.md) and [current state](memory-bank/active.md). Review relevant [decisions](memory-bank/decisions.md) and specs. Repeat after a break, a topic change or context compaction.
2. After each user request, clarification, answer or correction, update the relevant files in `memory-bank/` with new requirements, constraints and rationale. Do this even during discussions that involve no code changes. Reconcile older notes with the latest explicit user direction.
3. When requirements change, update the relevant spec and its acceptance criteria. Use the [template](memory-bank/specs/_template.md) for new specs and link them from the index. Distinguish user decisions from proposals. Mark superseded decisions with the date, reason and a link to their replacement.
4. Before each final response, verify the outcome against the files and checks. Update `active.md` with what changed, what remains unverified and any open questions. Skip empty updates when there are no new facts. Keep summaries concise and omit transcripts, personal data and secrets.

## Project boundaries

- Follow the scope of the current request. A spec alone does not authorize implementation.
- Use semicolons in TypeScript and JavaScript. ESLint owns formatting. Use `pnpm format` for layout fixes and `pnpm lint` to check style.
- `packages/frontend/` produces static Astro files without SSR. Start with HTML, forms and links. Keep core flows usable without JavaScript and justify each client script.
- Use PostCSS and BEM in the forms `blockName__elementName_modName_value` and `blockName__elementName_modName`. Never use Tailwind CSS or shadcn/ui.
- `packages/backend/` owns the API, sessions, authorization and configuration. Keep secrets and access decisions on the server.
- Keep one production HTTP port for static files and the `/api` namespace. Preserve the non-root user and read-only deployment with no Linux capabilities or privilege escalation. Run `pnpm scan:image` after rebuilding the production image and report findings.
- Use PostgreSQL with Drizzle. Keep local data and credentials in ignored `storage/`. Run dev services in the foreground and stop only processes and containers started by that invocation.
- When adding or updating dependencies, check the latest upstream releases across major versions, including container images and tooling. Pin exact versions and image digests. Follow the Better Auth beta channel and document any compatibility exceptions. Check existing data before changing database majors.
- Use [import aliases](README.md#import-aliases) for local modules. Keep `packages/common/` independent of both applications. Frontend and backend code should share types and utilities through `@common`.
- Keep `example/.env` safe to publish. When configuration changes, update the examples, checks and spec together.

## Verification

Use the Node.js version in `.nvmrc` and the pnpm version in `package.json`. Run `pnpm check` after installing dependencies. Check relevant artifacts with `pnpm build:frontend`, `pnpm build:backend` and `pnpm build`. For Compose changes, run `pnpm run check:example`. For lifecycle changes, verify startup and shutdown against the [infrastructure spec](memory-bank/specs/04-infrastructure.md). Report any gaps in verification.
