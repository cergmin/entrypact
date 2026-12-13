# 04 · Development and production infrastructure

Owner requirements recorded on 2026-12-13. The lifecycle and build commands are implemented. Product features are outside this scope.

## Local development

The [development commands](../../README.md#development) run Astro and Node.js watchers on the host. Docker Compose manages PostgreSQL. The generated password and PostgreSQL cluster persist together under the ignored `storage/` directory. The [PostgreSQL 19 image](https://hub.docker.com/_/postgres) mounts the parent directory `/var/lib/postgresql`. All published development ports bind to loopback.

PostgreSQL 19.0 supersedes the initial 18.7 development image. Check [major upgrade requirements](https://www.postgresql.org/docs/19/upgrading.html) before changing an existing cluster. Preserve the old directory and migrate any application data before switching.

Use `http://localhost:4321` as the browser origin and WebAuthn relying party host. Keep the listener bound to loopback. Redirect development page visits on `127.0.0.1:4321` to the fixed localhost origin before setting cookies, preserving invitation queries. Keep the readiness probe available directly on loopback.

Run `pnpm dev:invite` in a private terminal with the development stack running. The [command](../../tooling/dev-invite.mjs) reads the API registration mode. In invite-only mode it writes a fresh invitation directly to the local database and prints its localhost URL. No admin session or setup code is required. In open mode it prints the registration URL. In disabled mode it reports that registration is disabled. Never log invitations during service startup.

With the development database running, `pnpm dev:db-clear` explicitly clears both the public application schema and Drizzle migration history in the fixed local database. Replay the checked-in migrations and sync configured clients atomically. Preserve the cluster and local credentials. Ignore external database and migration path overrides. Leave the initial administrator grant available and issue no invitation.

The [supervisor](../../tooling/dev.mjs) starts only the selected services. Each invocation uses a separate Compose project. The database container name prevents simultaneous instances from writing to the same cluster. Keep Compose attached and Astro in foreground mode, including under agent-driven terminals. On Ctrl+C, SIGTERM, SIGHUP or child exit, stop the other managed processes, wait for them and remove this invocation's Compose resources. Never delete the data directory during shutdown.

After application work, leave the foreground development stack running for the owner to preview. Verify the page and readiness endpoint, then share the URL. This instruction does not apply to [disposable test services](05-testing.md), which must clean up on exit.

The API uses [Drizzle with Postgres.js](https://orm.drizzle.team/docs/get-started-postgresql). `GET /api/ready` performs a simple query, returns 204 on success and returns 503 without database details on failure. The first readiness check or application request applies pending [migrations](../../packages/backend/drizzle/) and synchronizes trusted OIDC clients. Run one instance during migrations. Database startup failures are retried on later checks.

## Production image

- Follow [Docker build guidance](https://docs.docker.com/build/building/best-practices/) with pinned base image digests and separate build and runtime stages. The build uses a frozen lockfile and disables dependency lifecycle scripts. Compile without network access after dependency installation.
- Limit the build context with [.dockerignore](../../.dockerignore). Keep credentials, local databases, host dependencies and local build artifacts outside it. Files under public assets are public by design.
- Copy only static output, the bundled API, migration SQL and its journal into [Distroless Node.js](https://github.com/GoogleContainerTools/distroless). Run as UID/GID 65532. No shell, package manager, source tree, ORM CLI or `node_modules` directory is required. Review bundle dependencies when adding dynamic imports or native modules.
- Expose only `3000/tcp`. The [HTTP handler](../../packages/backend/src/http.ts) reserves `/api` and `/api/*` for backend routes, including JSON errors. Serve static GET and HEAD requests from `/app/frontend`. Keep configuration and backend code outside that directory. The [Compose example](../../example/docker-compose.yml) publishes the port on loopback at `8080` by default.
- Application files are root-owned and read-only. Node.js runs with the permission model enabled, read access to `/app` and `/etc/entrypact`, network access and no filesystem write grant. The `--allow-net` flag is experimental in the pinned Node.js runtime. Recheck it during upgrades.
- Enforce a [read-only root filesystem](https://docs.docker.com/reference/cli/docker/container/run/#read-only) at deployment, mount configuration read-only, drop all capabilities and enable `no-new-privileges`. Follow [OWASP container guidance](https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html). Database credentials are runtime inputs.
- Digest pins require deliberate updates. Before release, review the base images, scan the final image and locked application dependencies, and repeat the integration checks. A small bundle alone cannot establish that dependencies are free of known vulnerabilities.

## Continuous integration

**Owner requirement, 2026-12-13.** Run lint, tests, security checks and other relevant validation in GitHub Actions for every pushed commit.

**Implementation choices.** The [CI workflow](../../.github/workflows/ci.yml) expands the push payload into a matrix of distinct commit SHAs, including the tip. Skip ref deletions. Check pull request merge revisions and allow manual runs. Keep other revisions running after a failure. Reject pushes beyond the GitHub matrix limit explicitly. Use read-only repository access, pinned actions and the repository's Node.js and pnpm versions. Keep CI independent of deployment secrets.

The [verification jobs](../../README.md#continuous-integration) cover code quality and builds, dependency and source security, and the production image. Apply the image severity threshold to locked dependencies, including development packages. Fail on any secret finding or scanner error. Keep raw scan reports private. Exercise the deployment example against a disposable database without using local development data.

**Owner requirement, 2026-12-13.** Publish each commit pushed to `main` to GitHub Container Registry with the single tag `development`. Never update `latest`. Other refs, pull requests and manual runs cannot publish.

**Implementation choices.** Queue main pushes and require all checks for the push to pass. Transfer the scanned and tested images to an isolated publisher with package write access. Preserve push order, publish the tip last and prevent older reruns from overwriting a newer successful publication. See the [development image](../../README.md#development-image).

### CI trust boundaries

**Owner requirement, 2026-12-13.** Isolate outside PRs from publishing and prevent cache poisoning. Preserve direct pushes to `main` for the owner. Require a reviewed PR for everyone else. Use squash merges so intermediate PR commits do not become publishable revisions.

**Implementation choices.** Apply [external review controls](../../README.md#reviewing-external-contributions), CODEOWNERS, fresh review on changes and the GitHub Actions `CI gate`. Require CodeQL results and block errors and High or Critical security alerts for contributors subject to review. Block force pushes and deletion for all actors. Require approval for all external fork runs. Use `pull_request`, ephemeral hosted runners, no Actions cache access and no persisted checkout credentials. Grant only read access to verification jobs that need code. Pin actions through the generated lockfile and repository allowlist. Isolate publication in a main-only environment. Never consume a PR artifact in the publisher.

## Acceptance checks

- In a disposable cluster run the reset twice. Verify old accounts, sessions, links and obsolete tables disappear. Compare migration hashes, configured clients and the first grant after each run.

1. Verify that repeated `pnpm dev:invite` runs produce distinct working links before and after the first account registers. Check that the command handles open and disabled registration without issuing tokens. Start `pnpm dev`, wait for `/api/ready` through Astro, change a watched file on each side and verify that the services recover. Stop with Ctrl+C and confirm ports 4321, 4322 and 54329 are free and the Compose project is gone.
2. Restart and confirm that PostgreSQL reuses the cluster. Run the standalone commands independently. Closing one terminal must leave independently started services intact. Starting a second stack against the same cluster must fail without stopping the first one.
3. Check both host builds under `dist/`. Verify that `pnpm build` creates `entrypact:local` without relying on host build outputs.
4. Inspect the running container for UID/GID 65532, a read-only root and configuration mount, all capabilities dropped and privilege escalation disabled. Confirm writes to `/tmp` fail.
5. On the same port, verify that `/` matches the static build, `/api` returns JSON and `/api/ready` returns 204 with PostgreSQL available. Unknown API paths must return JSON 404 even when a matching static file exists. Neither the backend bundle nor configuration may be served.
6. Run [`pnpm scan:image`](../../README.md#image-scanning) after building. Verify that Trivy inspected OS packages and review `dist/trivy.json`. A scan failure, High or Critical vulnerability or secret finding must produce a nonzero exit status. Check JavaScript dependencies separately because bundling removes package manifests.
7. Push two commits together. Confirm that each SHA has its own quality, security and production jobs. A failure on one SHA must not cancel the other. Check the proposed merge on a pull request and the selected ref on a manual run.
8. Run the [smoke test](../../tooling/smoke.sh) with the built image. Wait for the API to respond with 204, retrying transient startup disconnects. Verify the static sky layers return WebP. Check the HTTP responses and container restrictions, then confirm that the test containers, network and temporary volumes are gone. Leave the development cluster untouched.
9. After a successful main push, pull `ghcr.io/cergmin/entrypact:development` and compare the revision label with the pushed tip. Verify each commit appears in the publication log in order. Failed checks, other refs, pull requests, manual runs and stale reruns must leave the tag unchanged. Confirm that no push targets `latest`.
10. Verify rulesets, required CodeQL results, allowed action SHAs, external approval settings and environment branch controls through GitHub. Verify that PR and manual runs check out the event revision and skip exports and publication. Only push events may select earlier commits after verifying ancestry. Check that failed, skipped or cancelled checks fail the gate.
11. Reject a missing, ambiguous, expired or modified archive before loading it. Check the repository, run, attempt, branch and head SHA independently of the image labels. Verify the archive digest and check source and revision labels before pushing.
