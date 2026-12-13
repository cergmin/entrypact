# Decisions

## 2026-12-13 · Production privileges and image scans

**Owner requirement.** Run the application as a non-root user on a read-only filesystem. Scan the built image with Trivy.

**Implementation choice.** Use a non-root Distroless runtime and restrict Node.js filesystem access. Enforce the read-only root filesystem in Compose. Run Trivy separately with a read-only image archive and no Docker socket. Fail the scan on High or Critical vulnerabilities, secret findings or scan errors. See the [production checks](specs/04-infrastructure.md#acceptance-checks).

## 2026-12-13 · One production HTTP port

**Owner requirement.** The production image must serve static files and route `/api` and its descendants to the backend on one exposed port. The [single-service deployment](../example/README.md) supersedes the original two-service example.

**Implementation choice.** Keep the existing Node.js HTTP listener on container port 3000. Dispatch API requests directly to the backend handler and serve the Astro output for other paths. This preserves static rendering and the non-root runtime without a second process.

## 2026-12-13 · Database and build lifecycle

**Owner requirement.** Use PostgreSQL and Drizzle. Keep local database data under the ignored `storage/` directory. Support standalone frontend, backend and database development commands and one foreground command that shuts down all of its services on exit. Build static files and the API into `dist/frontend/` and `dist/backend/`. The top-level build produces a minimal production Docker image.

## 2026-12-13 · Registration policy

**Owner requirement.** Operators choose open, invitation-only or disabled registration in `settings.json`. The default is invitation-only. The [configuration spec](specs/03-configuration.md) uses `registrationMode` for this setting. The first admin grant applies only after the registration policy allows account creation.

## 2026-12-13 · TypeScript formatting

**Owner requirement.** Require semicolons in TypeScript. Use ESLint for both code quality and automatic formatting so contributors can check and fix style through the same tool.

**Setup choice.** ESLint Stylistic applies the same rules to JavaScript, TypeScript and scripts in Astro files. Preserve the existing two-space indentation, single quotes and multiline trailing commas. The `pnpm format` command limits fixes to layout rules. The `pnpm lint` command reports missing semicolons and formatting errors without editing files.

## 2026-12-13 · Project language

**Owner requirement.** Write all project text in English, including source comments, READMEs, specs and memory bank entries. Apply this across the repository regardless of the language of a request.

## 2026-12-13 · Application boundaries

**Owner requirement.** Keep shared types and utilities in `packages/common/`. Use the aliases `@backend`, `@frontend` and `@common`. Both applications may import shared code. Keep shared modules independent of either application and safe for browser use.

**Owner clarification, 2026-12-13.** The [workspace layout](../README.md#repository-layout) now groups frontend, backend and common under `packages/`. This replaces the original top-level source directory. Keep package-local source directories unchanged. Development tools and deployment examples stay at the repository root.

**Owner requirement.** EntryPact consists of a static Astro site and a separate API. No pages are rendered on demand. The [production image](specs/04-infrastructure.md) serves both on one port. Static assets remain independently deployable. See [frontend](specs/01-frontend.md) and [API](specs/02-auth.md).

## 2026-12-13 · Access configuration

**Owner clarification, 2026-12-13.** The [configuration contract](specs/03-configuration.md) supersedes the initial example. Operators edit application grants in `roles.json`. Account membership stays outside the file. The built-in roles `admin` and `user` always exist. Only the first successful registration receives `admin` automatically, as specified in [authentication](specs/02-auth.md).

Use `settings.json` for instance settings. Each `apps/<slug>.json` filename defines the slug once. A single application can protect multiple hosts through `forwardAuth.hosts`.

## 2026-12-13 · Development tools

**Owner clarification, 2026-12-13.** Check all direct dependencies and images against the latest upstream releases, including new major versions. Use stable releases unless a channel is specified, as with Better Auth's `beta` channel. Verify registry migrations and compatibility before pinning. Use pnpm, Astro, PostCSS and Browserslist. The [frontend spec](specs/01-frontend.md) defines class naming and prohibited libraries.

**Setup choice.** Pin versions for reproducible installs. For upgrades, check [Node.js releases](https://nodejs.org/dist/index.json) and npm distribution tags, then update manifests and the lockfile together. Node.js 27 was only available as an alpha at setup time.

TypeScript 7 checks both application packages. The `tooling/` workspace isolates TypeScript 6 because the current peer dependency ranges of `typescript-eslint` and `@astrojs/check` exclude version 7. Remove the workaround once both tools support the main compiler, then rerun the TypeScript and Astro checks.
