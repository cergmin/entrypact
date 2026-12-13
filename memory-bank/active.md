# Current state · 2026-12-13

**Scope.** Development and deployment infrastructure. All repository text must be in English. Product pages, authentication, role enforcement, application tables and the JSON loader remain pending.

**Workspace.** [Frontend](../packages/frontend/), [backend](../packages/backend/) and [common](../packages/common/) live in `packages/` and share [import aliases](../README.md#import-aliases). After the move, both watchers reloaded successfully and the proxied readiness check returned 204. ESLint owns formatting and requires semicolons. Use `pnpm format` for layout fixes.

**Continuous integration.** [GitHub Actions](../.github/workflows/ci.yml) checks pushed commits individually, pull request merges and manual runs. [All jobs passed on GitHub](https://github.com/cergmin/entrypact/actions/runs/49058131263) after pinning BuildKit. The [smoke test](../tooling/smoke.sh) confirmed HTTP 204 with PostgreSQL. Trivy reported 48 findings, none High or Critical, and no secrets. Multi-commit pushes and pull requests still need hosted verification.

**CI security.** [Trust boundaries](specs/04-infrastructure.md#ci-trust-boundaries) preserve the owner's direct pushes and require reviewed squash PRs for others. GitHub enforces external run approvals, an action allowlist and main-only publication through the deployment environment. Local checks covered the lockfile, event revision selection, the gate and eight invalid artifact cases. A live external PR remains untested.

**Development image.** Only pushes to `main` publish [the tested images](../README.md#development-image) to GHCR under `development`. The publisher never updates `latest`. The [first publication](https://github.com/cergmin/entrypact/actions/runs/49058767586/job/150905463419) verified revision `aea4f89` and matching push and pull digests. Three-commit ordering and stale rerun protection were tested locally with simulated events.

**Development.** [The foreground supervisor](../tooling/dev.mjs) manages Astro, Node.js watch mode and PostgreSQL 19.0 via Compose. Drizzle and Postgres.js power `GET /api/ready`. The development cluster and its generated password persist under ignored `storage/`. The previous empty PostgreSQL 18 cluster was preserved in `storage/postgres-18-backup/`. The schema is intentionally empty.

**Dependency review.** Checked direct dependencies against published releases. The fresh `tsx@4.23.16` release required a version-specific pnpm age exception. Remove it on the next update. TypeScript 6 remains isolated for [tool compatibility](decisions.md).

**License.** Keep the full [GPLv3 template](../LICENSE) in place. Only the three lines containing project, year and author placeholders in the examples after the terms were filled in. The license terms remain unchanged.

**Production.** [Build commands](../README.md#builds-and-checks) write `dist/frontend/` and `dist/backend/` or build `entrypact:local`. One Node.js process serves the static placeholder and `/api` routes on port 3000. The [example](../example/README.md) requires an external PostgreSQL URL and publishes loopback port 8080. See [infrastructure](specs/04-infrastructure.md) for runtime restrictions.

**Verified on macOS and Docker Desktop.** Frozen install, lint, types, seven tests, host builds, Docker build checks and Compose validation passed. Checked watcher reloads, independent commands, conflicting starts, persistence and shutdown. Confirmed one published port, static HTML without scripts, JSON API errors, PostgreSQL readiness (204), UID/GID 65532, read-only mounts, denied writes, dropped capabilities and disabled privilege escalation. Test containers and networks were removed.

**Trivy on 2026-12-13.** [Image scan](../README.md#image-scanning) found no High or Critical vulnerabilities or secrets. The 48 OS package findings covered 20 distinct IDs (32 Medium, 13 Low, 3 Unknown findings). No fixed versions were listed. A separate scan of the workspace lockfile found one Medium advisory for `esbuild@0.18.20` via Drizzle Kit. The esbuild build metadata confirmed that dependency is absent from the current backend bundle. Recheck both the image and lockfile before release.

**Open questions.** Decide how to issue the first invitation, how to manage account membership and how to support passkeys alongside sign-in without JavaScript. See the [API spec](specs/02-auth.md).
