# 03 · Configuration directory and roles

Owner requirements updated on 2026-12-13. The [example](../../example/README.md) illustrates the format. The [loader](../../packages/backend/src/config.ts) validates the entire directory at startup.

## Scenario and product requirements

An operator selects a directory with instance settings, one JSON file per application and a role policy. The policy defines which applications a role can access. It cannot grant a role to an individual account.

Every instance has two built-in roles, `admin` and `user`. They exist even if no application grants are configured for them. The [API](02-auth.md) manages account membership separately and automatically grants `admin` only on the first successful registration.

## Configuration files

| Relative path | Contents |
| --- | --- |
| [settings.json](../../example/config/settings.json) | Internal instance name, public URL and optional `registrationMode` |
| [apps/docs.json](../../example/config/apps/docs.json) | The `docs` application with OIDC client settings, secret variable name and allowed redirect URIs |
| [apps/metrics.json](../../example/config/apps/metrics.json) | The `metrics` application with forward auth enabled for two hosts |
| [roles.json](../../example/config/roles.json) | Role definitions and application grants by slug. Account assignments are prohibited |

- Derive the application slug by removing the final `.json` extension from the filename. The application object must omit `slug`. Renaming a file changes the slug and requires updating role references.
- Each application has a name and separate `oidc.enabled` and `forwardAuth.enabled` switches. When forward auth is enabled, `forwardAuth.hosts` must be a nonempty array of hostnames, even for one host. The singular `host` field is invalid.
- For enabled OIDC, `oidc.signingAlgorithm` defaults to `ES256`. Select `ML-DSA-65` explicitly for compatible clients. Reject other values. See the [cryptographic policy](02-auth.md#cryptographic-policy).
- In the example, `roles.<role>.apps` lists the applications available to a role. Changing the list changes application access only. It never changes account membership.

### Registration policy

| `registrationMode` | Effect on new registrations |
| --- | --- |
| `invite-only` or missing | Require a private registration link and hide public signup |
| `open` | Allow registration without an invitation |
| `disabled` | Reject registration even with a valid invitation |

The [API](02-auth.md) enforces this policy before granting the first administrator role. An unknown value is a configuration error.

In Compose, `CONFIG_DIR` selects the host directory. The API reads it from a read-only mount at `ENTRYPACT_CONFIG_DIR`. The frontend never receives raw configuration. Supply secrets separately. Errors should identify the file and field without exposing secrets.

## Acceptance criteria

- Moving the directory requires no rebuild. The API uses the selected directory when the files are valid.
- Omitting `registrationMode` has the same effect as setting it to `invite-only`. Reject null, empty strings and unsupported values.
- With the example grants, `user` can access only `docs`. The `admin` role grants access to `docs` and both hosts of `metrics`. An unlisted host cannot gain access through that application. A role grant cannot enable a disabled integration.
- Removing grants for either built-in role does not remove the role. Reject account assignments at the top level or inside a role.
- Reject unsupported signing algorithms, explicit slug fields, unknown application references, invalid host lists, malformed JSON and missing required secrets. Do not apply a partially valid configuration.

## First release choices

Restart after edits. Each account has one role. Administrators have explicit application grants and can manage other members. Missing roles have no grants. Application launch URLs and redirect URIs require HTTPS except on loopback. A disabled integration takes only `enabled: false`. Hostnames and OIDC client IDs must be unique across enabled apps. Use optional `cookieDomain` only for trusted sibling hosts under HTTPS. See [deployment guidance](../../example/README.md#forward-auth). Schema versioning remains open.
