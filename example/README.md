# Local deployment template

[Docker Compose](docker-compose.yml) publishes the single container port `3000` at `127.0.0.1:8080`. One Node.js process handles `/api` and `/api/*` directly and serves prebuilt Astro files from `/app/frontend` for other paths. Unknown API paths return a JSON 404.

Supply an external PostgreSQL URL reachable from the container in `example/.env.local` as `DATABASE_URL`. Use a dedicated database role with only the permissions the application requires.

From the repository root, run the following commands.

```sh
pnpm build
pnpm scan:image
docker compose -f example/docker-compose.yml --env-file example/.env --env-file example/.env.local up
```

Open `http://127.0.0.1:8080/` for the static placeholder. Check `/api` for the service name and `/api/ready` for a 204 response. The sample does not configure TLS, authentication or external application proxies. Keep it local. Use `pnpm dev` for the development database and file watchers.

## Runtime permissions

The image runs as `65532:65532`. Compose makes the root filesystem and configuration mount read-only, drops all Linux capabilities and blocks privilege escalation. No writable application volume is needed. Docker sets [read-only mode](https://docs.docker.com/reference/cli/docker/container/run/#read-only) when it creates the container. For a manual start from the repository root, export `DATABASE_URL` first and keep these restrictions.

```sh
docker run --rm --read-only --cap-drop=ALL --security-opt=no-new-privileges \
  -p 127.0.0.1:8080:3000 -e DATABASE_URL -e ENTRYPACT_CONFIG_DIR=/etc/entrypact \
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

The policy applies from the first registration. Existing accounts can still sign in when registration is disabled.

## Application access

The filename without `.json` is the application slug. Omit the `slug` field. [docs.json](config/apps/docs.json) configures OIDC for `docs`. [metrics.json](config/apps/metrics.json) protects two hosts under `metrics` using the `forwardAuth.hosts` array.

[roles.json](config/roles.json) grants `user` access to documentation and `admin` access to both services in this example. Both roles are built in. Keep all account assignments out of this file. The future API will grant `admin` automatically only to the first successful registrant.
