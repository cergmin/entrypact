# EntryPact

EntryPact is a self-hosted sign-in and access management project. The infrastructure includes a static Astro build and an API readiness check backed by PostgreSQL. Application pages, authentication and the data model are still pending. See the [product and technical specs](memory-bank/README.md).

## Getting started

Install nvm and pnpm first. [.nvmrc](.nvmrc) and [package.json](package.json) pin the tool versions. The local database needs Docker with Compose. The image build uses Docker BuildKit.

```sh
nvm install
nvm use
pnpm install --frozen-lockfile
pnpm check
pnpm dev
```

## Development

| Command | What runs in the foreground |
| --- | --- |
| `pnpm dev` | Both watchers and the local database |
| `pnpm dev:frontend` | Astro at `http://127.0.0.1:4321` with an `/api` proxy to the local API |
| `pnpm dev:backend` | Node.js watch mode at `http://127.0.0.1:4322` |
| `pnpm dev:db` | PostgreSQL 19.0 via [Compose](compose.dev.yaml) on `127.0.0.1:54329` |

Use the combined command or run the individual commands in separate terminals. Press Ctrl+C to stop the services started by that command. Wait for Compose to remove the container and network. The local cluster survives restarts in `storage/postgres/`. Keep `storage/.db-password` with it. Both paths are ignored by Git and excluded from Docker builds.

Run `curl -i http://127.0.0.1:4321/api/ready` after startup. HTTP 204 confirms that Drizzle can query PostgreSQL. HTTP 503 means the database is unavailable. The root serves a static placeholder without client scripts.

The backend uses Drizzle ORM and Postgres.js. [Drizzle Kit](packages/backend/drizzle.config.ts) reads [schema.ts](packages/backend/src/schema.ts) and writes migrations under `packages/backend/drizzle/`. The schema is empty. Development startup never applies migrations. For Drizzle Kit commands that connect to a database, supply `DATABASE_URL` explicitly.

## Builds and checks

| Command | Purpose |
| --- | --- |
| `pnpm build:frontend` | Write static files to `dist/frontend/` |
| `pnpm build:backend` | Type-check and bundle the Node.js API into `dist/backend/server.mjs` |
| `pnpm build` | Build both artifacts inside Docker and tag the local production image `entrypact:local` |
| `pnpm scan:image` | Scan the local image with Trivy and save the report to `dist/trivy.json` |
| `pnpm check` | ESLint, BEM selectors in CSS and Astro, TypeScript for all packages, Astro diagnostics and tests |
| `pnpm lint` | Code quality and formatting without modifying files |
| `pnpm format` | Applies ESLint formatting fixes to JavaScript, TypeScript and scripts in Astro files |
| `pnpm run check:example` | Docker Compose configuration without starting containers |

The [deployment example](example/README.md) serves static files and the API on one HTTP port. It runs the image as UID/GID 65532 with a read-only filesystem. Supply a PostgreSQL connection string at runtime. Both host builds run independently of Docker.

### Continuous integration

[GitHub Actions](.github/workflows/ci.yml) checks each commit listed in a push and includes the tip once. Pull requests also check the proposed merge. Use **Actions → CI → Run workflow** to check a branch or tag manually. Pushes over the [256-entry matrix limit](https://docs.github.com/en/actions/reference/limits) fail during revision selection.

| Job | Checks |
| --- | --- |
| Quality | Frozen install, ESLint, Stylelint, TypeScript, Astro diagnostics, tests, both host builds, actionlint and ShellCheck |
| Security | Trivy secret scan of the checkout and `pnpm audit --audit-level high` including development dependencies |
| Production | Compose validation, Docker build checks, image build, Trivy image scan and a PostgreSQL smoke test |
| CI gate | Require all revisions and verification jobs to succeed before merge or publication |
| Publish | Push the tested images to GHCR after all checks pass on a push to `main` |

Any detected secret, High or Critical vulnerability or scanner error fails CI. The checkout scan reports file paths and rule identifiers. The image report stays on the runner.

After `pnpm build && pnpm scan:image`, run `bash tooling/smoke.sh` from the repository root with Docker Compose, OpenSSL, curl and jq. The [test override](tooling/compose.smoke.yaml) starts a separate PostgreSQL database without a host data mount or published database port. The app binds to a random loopback port. The script removes its Compose project and temporary volumes on exit.

### Reviewing external contributions

The repository requires maintainer approval for workflow runs from all external contributors. Review the exact revision in **Files changed** before authorizing a run. Check workflows, local actions, dependency and lockfile changes, lifecycle scripts, tests, Docker and Compose files. Treat job logs and artifacts from a PR as untrusted. Never run PR code in a privileged workflow or on a persistent runner.

Review the final diff again before squash merging. Check that the expected jobs ran and the `CI gate` passed. Approval to run tests is separate from approval to merge. The owner retains direct push access, so avoid bypassing reviews for outside contributions. Once merged, the code becomes a trusted build input.

CI uses fresh GitHub-hosted runners and [disables Actions cache access](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching#controlling-cache-access-with-cache-mode). BuildKit's package store stays in the job. The repository allows only the reviewed action commits in [actions.lock](.github/workflows/actions.lock). To update an action, check its upstream release and source, regenerate the lockfile with [gh actions-lock](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles), verify with `gh actions-lock --verify` and update the repository allowlist. Retire the old SHA after rollout.

### Development image

```sh
docker pull ghcr.io/cergmin/entrypact:development
```

Only pushes to `main` publish images. CI queues these runs and publishes each tested image in push order after all checks for the push pass. The last image carries the tip's SHA in the `org.opencontainers.image.revision` label. The workflow never writes `latest`. Pull requests, other branches, Git tags and manual runs only run checks.

Only the publisher has package write access. It runs in the main-only `ghcr-development` environment without checking out code. It verifies the current run's one-day artifacts, SHA-256 digests and image labels, then verifies the revision after pulling the final tag. Use **Re-run all jobs** to regenerate artifacts for a new attempt. Pull access follows the [package visibility settings](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry).

### Image scanning

Run `pnpm build && pnpm scan:image` to scan a fresh build. The [scanner](tooling/scan-image.mjs) exports a temporary image archive and mounts it read-only in a pinned [Trivy](https://trivy.dev/latest/docs/target/container_image/) container. Trivy downloads its vulnerability database into temporary storage. It receives no Docker socket. Keep the local report private because it can contain secret findings.

The command fails on High or Critical vulnerabilities, detected secrets or scan errors. Review lower and unknown severities in the JSON report. The image contains a bundled server with no package manifests. Review the locked JavaScript dependencies separately before release.

## Code style

ESLint Stylistic enforces semicolons, two-space indentation, single quotes and trailing commas in multiline lists. Run `pnpm format` to apply layout fixes or enable ESLint fixes on save in your editor. The project needs no separate Prettier step.

## Import aliases

| Alias | Source directory |
| --- | --- |
| `@backend` | [packages/backend/src/](packages/backend/src/) |
| `@common` | [packages/common/](packages/common/) |
| `@frontend` | [packages/frontend/src/](packages/frontend/src/) |

Each alias resolves to its directory's `index.ts`. Append a module path for a direct import, such as `import { isOneOf } from '@common/is-one-of';`. Share browser-safe types and utilities through `@common`. Keep server dependencies and secrets in the backend.

The [root TypeScript config](tsconfig.json) defines the aliases. [Astro](packages/frontend/astro.config.mjs) resolves frontend and shared imports during the build. For local TypeScript scripts, run `node --import tsx <file.ts>` from the repository root. The test command loads `tsx` automatically.

## Repository layout

- [packages/frontend/](packages/frontend/) contains Astro, PostCSS, Autoprefixer and Browserslist. The production server delivers the generated static files.
- [packages/backend/](packages/backend/) contains the Node.js API, PostgreSQL connection and Drizzle configuration. Better Auth beta is installed for future work.
- [packages/common/](packages/common/) holds shared utilities and types that work in both environments.
- [tooling/](tooling/) is a development-only workspace for lint configuration, Astro checks and tests. It [isolates TypeScript 6](memory-bank/decisions.md) for tools that still need it. Both application packages use TypeScript 7.
- [example/](example/) illustrates single-port deployment, environment variables, applications and roles.
- [memory-bank/](memory-bank/) records product context, decisions and specs. [AGENTS.md](AGENTS.md) explains how to keep them current.

Write all project text in English, including comments and documentation.
