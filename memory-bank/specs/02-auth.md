# 02 · Authentication and authorization

Owner requirements recorded on 2026-12-13. Better Auth beta is installed. The [HTTP handler](../../packages/backend/src/http.ts) implements service identification and database readiness. Authentication, sessions and integrations are pending.

## Scenario and product requirements

A user signs in to access an authorized application. EntryPact must support authentication, authorization, two-factor authentication (2FA), passkeys, OpenID Connect (OIDC) and forward auth. Operators configure integrations and access through [applications and roles](03-configuration.md).

## Technical requirements

- Enforce the [registration policy](03-configuration.md#registration-policy) on the server for every registration, including the first. Registration settings do not disable existing accounts.
- Use PostgreSQL through Drizzle. Keep schema definitions and migrations in the backend. See [infrastructure](04-infrastructure.md).
- Every instance has the built-in roles `admin` and `user`. Grant `admin` automatically only to the first successfully registered account on that instance. Account role membership is independent of `roles.json`.
- Record the first registration and its admin grant atomically. Persist the fact that the initial grant has been made, even if the original account is later removed.
- The separate Node.js and TypeScript API in `packages/backend/` uses Better Auth. The server verifies the session, required factors and permission for the requested application. Hiding a link in the UI is insufficient.
- Backend modules use `@backend` and share portable utilities and types through `@common`. Both aliases and their subpaths must resolve during type checking and local execution.
- Standard sign-in must accept native HTML form submissions without JavaScript and redirect to static success or error pages. Design CSRF protection and return URL validation before implementing forms.
- For OIDC, EntryPact acts as the provider for a configured client. Check the client settings, allowed redirect URI and application access.
- For forward auth, the proxy requests a decision from the API before passing a request upstream. Apply the same application permissions to every host in `forwardAuth.hosts`. Define trusted proxies and header handling before implementation.
- Both integrations should [deny access by default](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html#deny-by-default). A failed check must never grant access.

## Acceptance criteria for the future API

1. When a second factor is required, the first step alone cannot grant access. An incorrect second factor keeps the application protected.
2. A user can register and use a passkey in a compatible browser. Cancelling sign-in creates no authenticated session.
3. A permitted user can sign in through an enabled integration. Missing permission, an unknown application or a disabled integration prevents access through that route.
4. The provider rejects an unregistered OIDC redirect URI. A protected service receives no request without a successful API decision.
5. A failed registration does not consume the initial grant. If two accounts register concurrently on a new instance, exactly one receives `admin` automatically.
6. Later registrations receive no automatic admin grant, including after a restart, configuration reload or deletion of the first account.
7. With the default policy, a missing or invalid invitation prevents registration. A valid invitation permits it. Open registration requires no invitation. Disabled registration rejects even a valid invitation and leaves existing sign-in available.

## Assumptions and open questions

How should the operator issue the first invitation on a new instance before an administrator exists? No automatic exception to the registration policy has been agreed.

Browser [passkey flows](https://developer.mozilla.org/en-US/docs/Web/Security/Authentication/Passkeys) invoke WebAuthn through JavaScript. [Better Auth](https://better-auth.com/docs/plugins/passkey) also uses a client plugin. The proposed exception is to load this code only when the user requests a passkey and keep an alternative sign-in method with a compatible second factor available without scripts. The owner has yet to confirm this exception. Disabling JavaScript must never weaken required authentication.

The default membership of later accounts and the process for manually changing roles remain open. The database schema, login and recovery methods, second factors, session policy, API routes, the OIDC profile and the forward auth contract also remain open.
