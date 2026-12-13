# EntryPact

EntryPact is a self-hosted application portal and identity provider. Sign in with an email and password or a passkey. Protect your account with an authenticator app, invite members and grant access to applications through roles. The static Astro site and Better Auth API share one production port. See the [product and technical specs](memory-bank/README.md).

Enter your email and choose **Continue**. For a known address, the form asks for your password. An unknown address gets an explicit message, so a visitor can check whether an account exists. Consider this [account enumeration risk](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#authentication-responses) before exposing the service publicly. The endpoint shares the API request limit. On compatible browsers, the email field offers saved passkeys alongside passwords. **Sign in with a passkey** asks the browser to find a credential without an email address or an account-specific key list.

The interface has no product branding. Desktop authentication uses a rounded card over High Summer in light mode and Moonrise in dark mode. The [local sky layers](packages/frontend/public/sky/) scale proportionally. The upper left cloud keeps its scale on narrower screens. The tall daylight cloud sits to the right of the card. Moonrise places the crescent on the left and a cloud on the right. All layers sit behind the card and stay in place as the form changes height. Each foreground uses the transparency generated with the illustration. Phones use a plain full-screen surface that follows the selected theme. The password field expands and collapses smoothly unless reduced motion is enabled. Use the icon in the top left to pick System, Light or Dark. See the [design system](memory-bank/specs/01-frontend.md#design-system) for components, design tokens and Material Symbols Rounded. The current page honors your choice without JavaScript. When scripts and storage are available, the browser remembers your choice. Theme changes animate colors and the backdrop over 240 ms. Popups, hover states and selection feedback use shorter transitions. Reduced motion disables these animations. The interface also follows system settings for contrast, motion and transparency.

## Language and region

Use the globe in the header to choose the interface language and region separately. For example, choose Russian and Ireland to read the interface in Russian while keeping Irish regional preferences. The fields initially show the browser’s language and region. If no supported language is available, the interface uses English. If the language has no region, the app infers a likely one from the locale. Search by translated name, code or alias. For example, `UK` lists the United Kingdom followed by Ukraine. Choose an option to save it immediately in this browser. Without JavaScript, choose directly from the lists.

On phones, theme and language settings open in a bottom drawer. Tap a field to see its list. Use the back arrow to return without choosing, or tap the top handle to close the drawer. With JavaScript, you can also swipe down to dismiss it. Changing language or region keeps the selected theme throughout the transition.

Astro generates localized files at build time. The included HTTP listener chooses the appropriate file for each request. When hosting static files separately, implement the same [language negotiation and route guards](memory-bank/specs/06-localization.md). See the [catalogs](packages/common/messages/) for translations and regional variants.

## Browser security cookie

The service automatically sets `__Host-entrypact.security` over HTTPS, or `entrypact.security` on HTTP loopback. This host-only HttpOnly cookie contains an encrypted random browser identifier and its first issue time. It lasts up to 90 days, including after sign-out. First-party API responses re-encrypt the same contents without extending the deadline. Clearing site data, expiry or changing the server secret starts a new period. The identifier cannot authenticate a user.

The server applies a short-lived request limit per browser alongside its IP limit. It does not write the identifier to the database, logs or analytics. Other session data has its own lifecycle. Exclude Cookie and Set-Cookie headers from proxy, tracing and support logs. Never infer a person's identity from cookie age.

Before deployment, inform users about the cookie, assess the retention period and document the legal basis. Automatic issuance assumes the deployment can justify a strictly necessary security use. This build has no consent gate. If consent is required, resolve that before deployment. See the [Irish DPC guidance](https://www.dataprotection.ie/en/dpc-guidance/guidance-cookies-and-other-tracking-technologies) and [GDPR Articles 5, 6 and 13](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng).

## Getting started

Install nvm and pnpm first. [.nvmrc](.nvmrc) and [package.json](package.json) pin the tool versions. The local database needs Docker with Compose. The image build uses Docker BuildKit.

```sh
nvm install
nvm use
pnpm install --frozen-lockfile
pnpm check
pnpm dev
```

Open [the sign-in page](http://localhost:4321/) after startup. The default invite-only mode has no public signup link. Run this command in a private terminal whenever you need a new local invitation.

```sh
pnpm dev:invite
```

A verified passkey signs you in directly. If you enable two-factor authentication, password sign-in requires an authenticator code or a one-time recovery code. You can also switch to a registered passkey on the verification screen.

After registration, you can add a passkey and then set up an authenticator app. Choose **Skip** on either screen to continue. You can set up both methods later in **Security**.

New passwords need at least 12 characters, uppercase and lowercase letters, a digit and a symbol or punctuation mark. The [shared rules](packages/common/registration-password.ts) drive the live checklist and API checks. Without JavaScript, the browser checks the native form constraints.

Each run creates an independent, single-use link valid for 24 hours. Anyone with the link can choose their email address. Keep the link private. The first person to complete registration becomes `admin`, regardless of which link they use. Everyone else starts as `user`.

For a link tied to a specific email address, sign in as an administrator and choose **Create invitation link** in [Members](http://localhost:4321/admin/). These links also last 24 hours and work once. Reissuing for the same email replaces the previous link. If the registration window expires after 15 minutes, reopen the link. Change roles in **Members**. **Security** asks for your current password to start authenticator setup. During signup you can go directly to the QR code. Scan it or enter the key manually, verify the code from your app and save the single-use recovery codes on the next screen.

This is a pre-release build. Use a fresh database for testing if you have earlier development credentials. Old password hashes and authenticator settings are incompatible. See [cryptographic choices](memory-bank/specs/02-auth.md#cryptographic-policy) and [OIDC client requirements](example/README.md#openid-connect).

The [example applications](example/config/apps/) use illustrative domains. Replace them with your own services before using the portal. Use the same hostname throughout a sign-in. Development redirects browser visits from `127.0.0.1:4321` to `localhost:4321` because [WebAuthn requires a domain](https://www.w3.org/TR/webauthn-3/#sctn-getAssertion). Cookies and saved theme choices are scoped to the hostname. Browser passkeys require JavaScript and a secure context such as localhost or HTTPS. Password sign-in, invitations and authenticator codes also work without scripts.

## Development

| Command | What runs in the foreground |
| --- | --- |
| `pnpm dev` | Both watchers and the local database |
| `pnpm dev:invite` | Generate a fresh local invitation in invite-only mode with the development stack running |
| `pnpm dev:frontend` | Astro at `http://localhost:4321` with an `/api` proxy to the local API |
| `pnpm dev:backend` | Node.js watch mode at `http://127.0.0.1:4322` |
| `pnpm dev:db-clear` | **Delete all local application data** and reapply migrations to the running development database |
| `pnpm dev:db` | PostgreSQL 19.0 via [Compose](compose.dev.yaml) on `127.0.0.1:54329` |

To start over, leave `pnpm dev` or `pnpm dev:db` running and run `pnpm dev:db-clear` in another terminal. This immediately removes users, sessions, invitations, keys, grants and migration history. It rebuilds the schema and restores configured OIDC clients in one transaction. It ignores `DATABASE_URL` and keeps the local cluster and secrets. With the API running, use `pnpm dev:invite` to create a fresh invitation. The first successful registration becomes the administrator.

Use the combined command or run the individual commands in separate terminals. Press Ctrl+C to stop the services started by that command. Wait for Compose to remove the container and network. The local cluster survives restarts in `storage/postgres/`. Keep `storage/.db-password` with it. Both paths are ignored by Git and excluded from Docker builds.

Run `curl -i http://localhost:4321/api/ready` after startup. HTTP 204 confirms that Drizzle can query PostgreSQL. HTTP 503 means the database is unavailable. The [deployment guide](example/README.md) covers configuration and integrations.

The backend uses Drizzle ORM and Postgres.js. [Drizzle Kit](packages/backend/drizzle.config.ts) reads [schema.ts](packages/backend/src/schema.ts) and writes migrations under `packages/backend/drizzle/`. The first readiness check or application request applies pending Drizzle migrations. Run `pnpm --dir packages/backend exec drizzle-kit generate` after changing the schema. Review and commit the SQL and metadata together. For Drizzle Kit commands that connect to a database, supply `DATABASE_URL` explicitly.

## Builds and checks

| Command | Purpose |
| --- | --- |
| `pnpm build:frontend` | Write static files to `dist/frontend/` |
| `pnpm build:backend` | Type-check and bundle the Node.js API into `dist/backend/server.mjs` |
| `pnpm build` | Build both artifacts inside Docker and tag the local production image `entrypact:local` |
| `pnpm scan:image` | Scan the local image with Trivy and save the report to `dist/trivy.json` |
| `pnpm test:unit` | Run the [Jest unit tests](tests/unit/) |
| `pnpm test` | Run Jest and the Node tooling and HTTP checks |
| `pnpm test:integration` | Run the [PostgreSQL flows](packages/backend/test/application.test.mjs) |
| `pnpm test:browser` | Build and test the app in containerized Chromium, including visual and accessibility checks |
| `pnpm test:screenshots` | Compare all eight pages, the theme popup and the Arabic language picker to [reviewed screenshots](tests/screenshots/) |
| `pnpm test:all` | Run `pnpm check`, integration tests and browser tests |
| `pnpm check` | ESLint, BEM selectors in CSS and Astro, TypeScript for all packages, Astro diagnostics and tests |
| `pnpm lint` | Code quality and formatting without modifying files |
| `pnpm format` | Applies ESLint formatting fixes to JavaScript, TypeScript and scripts in Astro files |
| `pnpm run check:example` | Docker Compose configuration without starting containers |

The [deployment example](example/README.md) serves static files and the API on one HTTP port. It runs the image as UID/GID 65532 with a read-only filesystem. Supply a PostgreSQL connection string at runtime. Both host builds run independently of Docker.

The [test runner](tooling/test.sh) uses Docker Compose, OpenSSL and a separate temporary PostgreSQL cluster by default. It leaves the running development stack alone. To supply an external test database instead, set `TEST_DATABASE_URL` for the integration suite only. That database role needs `CREATEDB`. Use a disposable instance.

The browser suite uses the [pinned Playwright image](tooling/compose.test.yaml) and needs no host browser. Review failures in `test-results/browser/`. After an intentional visual change, run `pnpm test:screenshots --update-snapshots`, inspect the changed images, then repeat `pnpm test:screenshots` without the flag. See the [testing spec](memory-bank/specs/05-testing.md).

### Continuous integration

[GitHub Actions](.github/workflows/ci.yml) checks each commit listed in a push and includes the tip once. Pull requests also check the proposed merge. Use **Actions → CI → Run workflow** to check a branch or tag manually. Pushes over the [256-entry matrix limit](https://docs.github.com/en/actions/reference/limits) fail during revision selection.

| Job | Checks |
| --- | --- |
| Quality | Frozen install, ESLint, Stylelint, TypeScript, Astro diagnostics, Jest, Node, PostgreSQL, Playwright, axe, both host builds, actionlint and ShellCheck |
| Security | Trivy secret scan of the checkout and `pnpm audit --audit-level high` including development dependencies |
| Production | Compose validation, Docker build checks, image build, Trivy image scan and a PostgreSQL smoke test |
| CI gate | Require all revisions and verification jobs to succeed before merge or publication |
| Publish | Push the tested images to GHCR after all checks pass on a push to `main` |

Any detected secret, High or Critical vulnerability or scanner error fails CI. The checkout scan reports file paths and rule identifiers. The image report stays on the runner.

After `pnpm build && pnpm scan:image`, run `bash tooling/smoke.sh` from the repository root with Docker Compose, OpenSSL, curl and jq. The [test override](tooling/compose.smoke.yaml) starts a separate PostgreSQL database without a host data mount or published database port. The app binds to a random loopback port. The test checks readiness, the five sky assets, HTTP responses and container restrictions. The script removes its Compose project and temporary volumes on exit.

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
- [packages/backend/](packages/backend/) contains the Node.js API, PostgreSQL connection and Drizzle configuration. Better Auth handles credentials, sessions, passkeys, second factors and OpenID Connect.
- [packages/common/](packages/common/) holds shared utilities and types that work in both environments.
- [tooling/](tooling/) is a development-only workspace for lint configuration, Astro checks and tests. It [isolates TypeScript 6](memory-bank/decisions.md) for tools that still need it. Both application packages use TypeScript 7.
- [example/](example/) illustrates single-port deployment, environment variables, applications and roles.
- [memory-bank/](memory-bank/) records product context, decisions and specs. [AGENTS.md](AGENTS.md) explains how to keep them current.

Write comments, documentation and test descriptions in English. Use the target language for translations, language names and localized test fixtures.
