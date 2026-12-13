# Local deployment template

[Docker Compose](docker-compose.yml) publishes the single container port `3000` at `127.0.0.1:8080`. One Node.js process handles `/api` and `/api/*` directly and serves prebuilt Astro files from `/app/frontend` for other paths. Unknown API paths return a JSON 404.

Supply an external PostgreSQL URL reachable from the container in `example/.env.local` as `DATABASE_URL`. Use a dedicated database role with only the permissions the application requires.

Set these values in the ignored `example/.env.local`. Generate each secret independently, for example with `openssl rand -hex 32`. The sample reads the static configuration at startup. Restart the container after changes.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Dedicated PostgreSQL database. The first request applies the Drizzle migrations and needs schema creation privileges. |
| `BETTER_AUTH_SECRET` | Stable secret for sessions and encrypted data. Back it up with the database. |
| `ENTRYPACT_BOOTSTRAP_CODE` | Private one-time registration code for the first admin under invite-only registration. Remove it after use. |
| `DOCS_OIDC_SECRET` | Shared client secret for the enabled docs example. Pass every enabled client's secret variable through Compose. |
| `ENTRYPACT_PROXY_SECRET` | Shared with the trusted reverse proxy. Forward auth denies requests when this is missing. |

From the repository root, run the following commands.

```sh
pnpm build
pnpm scan:image
docker compose -f example/docker-compose.yml --env-file example/.env --env-file example/.env.local up
```

For a new invite-only instance, open `http://localhost:8080/api/join?token=<ENTRYPACT_BOOTSTRAP_CODE>` privately. Substitute the generated hex secret or URL-encode it if using other characters. Use the configured HTTPS origin for a public instance. Check `/api/ready` for a 204 response. The example uses loopback HTTP. Put TLS termination in front of a public instance and set `publicUrl` to its exact HTTPS origin without a trailing slash. Use `pnpm dev` for the development database and file watchers.

## Runtime permissions

The image runs as `65532:65532`. Compose makes the root filesystem and configuration mount read-only, drops all Linux capabilities and blocks privilege escalation. No writable application volume is needed. Docker sets [read-only mode](https://docs.docker.com/reference/cli/docker/container/run/#read-only) when it creates the container. For a manual start from the repository root, export the variables above first and keep these restrictions.

```sh
docker run --rm --read-only --cap-drop=ALL --security-opt=no-new-privileges \
  -p 127.0.0.1:8080:3000 -e DATABASE_URL -e ENTRYPACT_CONFIG_DIR=/etc/entrypact \
  -e BETTER_AUTH_SECRET -e ENTRYPACT_BOOTSTRAP_CODE -e DOCS_OIDC_SECRET -e ENTRYPACT_PROXY_SECRET \
  -v "$PWD/example/config:/etc/entrypact:ro" entrypact:local
```

## Validate from the repository root

```sh
pnpm check
pnpm run check:example
```

The first command checks the example JSON, including the references from roles to application filenames. The second validates Compose without starting containers. See the [configuration spec](../memory-bank/specs/03-configuration.md) for the full contract.

## Use a different directory

The [public .env file](.env) defines paths, the port and an image name. Supply real `BETTER_AUTH_SECRET` and `DOCS_OIDC_SECRET` values through the environment or an ignored `.env.local` file. Store only secret variable names in JSON.

From `example/`, copy `config/` to the ignored `local/` directory and set `CONFIG_DIR=./local` in `.env.local`. If you change `HTTP_PORT`, update `publicUrl` in your local [settings.json](config/settings.json). Validate the overrides without printing secrets.

```sh
docker compose --env-file .env --env-file .env.local config --quiet
```

The container path stays at `/etc/entrypact`.

## Registration

Set `registrationMode` in [settings.json](config/settings.json). The example shows the default explicitly.

| Value | Who can register |
| --- | --- |
| `invite-only` (default when omitted) | Anyone with a valid invitation |
| `open` | Anyone, without an invitation |
| `disabled` | Nobody, even with an invitation |

The policy applies from the first registration. Existing accounts can still sign in when registration is disabled. Only open registration shows **Create an account** on the sign-in page. In invite-only mode an administrator creates a private link in **Members** and shares it with the intended recipient. It works once for the invited address and expires after 24 hours. Reissuing a link revokes the previous one.

Keep query strings for `/api/join` out of proxy logs and analytics. The API redirects to `/register/` with a temporary HttpOnly cookie. If using a separate static server, forward `/api/*`, `/` and the login and registration HTML routes to the bundled listener or enforce the same [static routing rules](../memory-bank/specs/01-frontend.md#personalized-content).

## Application access

The filename without `.json` is the application slug. Omit the `slug` field. [docs.json](config/apps/docs.json) configures OIDC for `docs`. [metrics.json](config/apps/metrics.json) protects two hosts under `metrics` using the `forwardAuth.hosts` array.

[roles.json](config/roles.json) grants `user` access to documentation and `admin` access to both services in this example. Both roles are built in. Keep all account assignments out of this file. The API grants `admin` automatically only to the first successful registrant. Later members receive `user`. Admins can update other members' roles. Updating a role ends that member's sessions. Each account has one role and receives exactly its configured application grants.

## OpenID Connect

Use `<publicUrl>/api/auth` as issuer. Discovery is at `<publicUrl>/api/auth/.well-known/openid-configuration`. Configure an operator-approved confidential client with the exact redirect URI in [docs.json](config/apps/docs.json). Use `client_secret_basic`, authorization code flow, S256 PKCE, a nonce and state. Request `openid` and optionally `profile` and `email`. The example uses preapproved clients without a consent screen. The first version does not support dynamic registration, refresh tokens, `prompt` or `max_age`. Identify members by issuer and subject. Email ownership is unverified.

The server requires state, nonce and S256 PKCE. Pin the ID token algorithm in the client to match `oidc.signingAlgorithm`. The default is `ES256`. Choose `ML-DSA-65` only if the client supports [RFC 9964](https://www.rfc-editor.org/rfc/rfc9964.html) and the larger tokens fit your infrastructure. Verify the signature against the issuer's JWKS, issuer, audience, expiry and nonce. Refresh keys on an unknown key ID. ID and access tokens expire after 15 minutes.

This provider omits RS256, which [OpenID Connect Discovery 1.0](https://openid.net/specs/openid-connect-discovery-1_0.html#ProviderMetadata) requires in its signing algorithm list. Strict clients may reject discovery. Check support before deployment.

## Forward auth

Send a server-side `GET /api/forward-auth` subrequest with the browser's session cookie. The proxy must replace any incoming `X-EntryPact-Proxy` with `ENTRYPACT_PROXY_SECRET` and set `X-Forwarded-Host` to the protected hostname without a port. Use the original IP in `X-Real-IP` only behind that trusted proxy. Strip client-supplied identity headers and never pass the proxy secret to the upstream service.

Only HTTP 204 grants access. The response includes `X-EntryPact-User`, `X-EntryPact-Email` and `X-EntryPact-Role`. Use the user ID as the identity. A 401 means the browser needs a session. A 403 means access was denied. Deny all other responses and connection failures.

By default, the session cookie is host-only. For trusted sibling hosts, set `cookieDomain` in `settings.json` to a shared parent such as `example.org` with `publicUrl` set to `https://auth.example.org`. This exposes cookies to every subdomain. Use this option only when all of them are trusted, and strip session cookies before passing requests upstream. Use OIDC for unrelated domains.
