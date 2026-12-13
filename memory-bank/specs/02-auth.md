# 02 · Authentication and authorization

Owner requirements recorded on 2026-12-13. The [API](../../packages/backend/src/api.ts) uses [Better Auth](../../packages/backend/src/auth.ts) and PostgreSQL for the first release.

## Scenario and product requirements

A user signs in to access an authorized application. EntryPact must support authentication, authorization, two-factor authentication (2FA), passkeys, OpenID Connect (OIDC) and forward auth. Operators configure integrations and access through [applications and roles](03-configuration.md).

## Technical requirements

- Keep Better Auth out of public cookie names, API URLs and headers. Use the `entrypact` cookie prefix and the passkey plugin's `webAuthnChallengeCookie` option. Retain the issuer at `/api/auth`.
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

## Acceptance criteria

1. When two-factor authentication is enabled, a password alone cannot grant access. Accept current and previous 30-second authenticator codes during setup and password verification. An incorrect second factor keeps the application protected.
2. A user can register and use a passkey in a compatible browser. Test the conditional suggestion, explicit button and switch from a pending password challenge with two-factor authentication enabled. Each successful passkey flow must complete without asking for an authenticator code. Verify that only a live pending challenge can obtain a list of credentials for its account. The first two screens after registration offer a passkey and then TOTP, with independent skip actions. Neither skip changes enrollment. Check that the signup password is never requested a second time and other sessions cannot read the key, confirm setup or retrieve recovery codes. Reject access to recovery codes before confirmation and after completion. Cancelling sign-in creates no authenticated session.
3. A permitted user can sign in through an enabled integration. Missing permission, an unknown application or a disabled integration prevents access through that route.
4. The provider rejects an unregistered OIDC redirect URI. A protected service receives no request without a successful API decision.
5. A failed registration does not consume the initial grant. If two accounts register concurrently on a new instance, exactly one receives `admin` automatically.
6. Later registrations receive no automatic admin grant, including after a restart, configuration reload or deletion of the first account.
7. With the default policy, a missing or invalid invitation prevents registration. A valid invitation permits it. Open registration requires no invitation. Disabled registration rejects even a valid invitation and leaves existing sign-in available.
8. Verify actual ID token signatures against the published key for each supported algorithm. Reject unknown algorithms, missing state or nonce, and missing or invalid S256 challenges.
9. Check the stored Argon2id profile, incorrect password rejection, WebAuthn registration algorithms, standard TOTP enrollment, second-factor sign-in and recovery against PostgreSQL.
10. A direct API request missing any password requirement fails before the initial admin grant or an invitation can be consumed. Changing requirements does not block existing sign-in.
11. Expired, replaced and used links fail both at page entry and on form submission. A preview or failed submission leaves a valid invitation usable. Only the specified email can claim a Members link. Development links work with any email and remain independent before and after the first registration. Issuing or opening a link never reserves a role.
12. Email lookup sets no session and returns no enrollment metadata. Unknown addresses get an explicit message. Passkey discovery works on an empty instance and after enrollment, without returning a credential list.
13. Anonymous API calls, registration and sign-out preserve the same browser identifier and first issue time while rotating ciphertext. Reject edited, expired, ambiguous and foreign values. Absence of the cookie never bypasses the IP limit.

## Browser security cookie

Issue a [host-only security cookie](../../packages/backend/src/browser-security.ts) on the first HTML visit or first-party API request, including with scripts disabled. It contains only 16 random bytes and the original timestamp. Protect the payload with AES-256-GCM using a fresh 96-bit nonce and a 128-bit tag. Use HKDF-SHA-256 to derive an origin-specific key with a distinct purpose. Authenticate the origin and cookie name. Use `HttpOnly`, `SameSite=Lax` and `Path=/` with `Secure` and a `__Host-` prefix over HTTPS.

Re-encrypt on handled first-party API responses, even at sign-out. Skip probes, OIDC provider calls, forward auth and cross-site API requests. Use a fixed 90-day expiry. Replace missing, invalid or expired cookies independently of authentication. Never reconstruct a cleared identifier. Key rotation also invalidates old values. An older valid ciphertext can be replayed until expiry, so the cookie must never authorize requests or relax login checks.

Apply the existing 30-per-minute browser POST policy to both IP and browser ID. Store only transient counters in the server process. Keep the identifier out of database records, application logs, analytics and plaintext response content. Cookie age is available to the backend for future anti-abuse work. No model is deployed. See [operator privacy considerations](../../README.md#browser-security-cookie).

## First release choices

- Enhanced email discovery submits the address alone. If a password manager has already filled the form, submit both fields to `/api/login` on explicit sign-in. Apply the same password and second-factor checks.
- `POST /api/identify` normalizes the email and checks for a user. Return only `step` with `password` or `unknown` to enhanced forms. This deliberately reveals whether an email is registered, as recorded in [decisions](../decisions.md). Apply the existing same-origin requirements and request limit. Never issue an authenticated session during this step.
- With no script, the combined login form posts to `/api/login`. An email and empty password select email discovery. Native email discovery redirects to `/password/` or `/#unknown`. Carry the email as untrusted form data in a five-minute host-only HttpOnly SameSite=Lax cookie. Use Secure and the __Host- prefix over HTTPS. Clear it after password verification. The login endpoint always checks the submitted password and applies the second-factor policy.
- Request passkey sign-in options independently of the current session and email. Omit credential IDs for discoverable login. Keep cookies for challenge verification and authenticated enrollment. Leave the native credential chooser to the browser. Do not infer enrollment from cancellation or timeout.

- After signup, go to `/add-passkey/` and then `/add-2fa/`. Prepare TOTP in the signup request with the newly issued session. Never carry the password across pages. Require the current password for later setup in Security. Limit the encrypted setup to its originating session for ten minutes. Serve the QR and manual key locally with no caching or secrets in URLs. After confirmation allow only the replacement session to view recovery codes on `/recovery/` for ten minutes. Authenticated `POST /api/finish` clears the pending setup or recovery grant and resumes a pending OIDC flow, opens the dashboard or returns to Security.
- Distinguish invalid inputs, disabled registration, expired or spent links, an invitation for a different address, and an existing account. Only disclose a duplicate after registration policy checks. Return localized public messages without provider errors or submitted values in URLs.
- Registration requires a name, an email address and a password of 12–128 characters with uppercase and lowercase letters, a decimal digit and a punctuation mark or symbol. The [shared rules](../../packages/common/registration-password.ts) use Unicode properties. Whitespace alone does not count as a symbol. Apply these rules to new registrations only. The checklist displays only the minimum.
- In invite-only mode, [development invitations](04-infrastructure.md#local-development) have no assigned email. Administrators issue email-bound invitations via `POST /api/invite` using the configured public origin. Reissuing replaces only the link for that email. Both paths use [random single-use tokens](../../packages/backend/src/invitations.ts). Store only the digest, optional email and 24-hour expiry. Share links privately.
- Deployments can supply `ENTRYPACT_BOOTSTRAP_CODE` for initial setup. That code expires upon first registration. Ordinary invitations remain valid independently.
- `GET /api/join?token=…` checks the token without consuming it. On success, set a 15-minute host-only HttpOnly SameSite=Lax cookie, use Secure on HTTPS, and redirect to `/register/` with no referrer and no caching. Invalid links return to sign-in with a generic explanation. Ignore manually posted codes. Clear the cookie after success.
- A [Drizzle transaction](../../packages/backend/src/auth.ts) inserts a unique bootstrap marker, checks registration policy, consumes the required invitation, creates the account and assigns its role. Failure rolls back the transaction. The first successful account receives `admin` regardless of invitation order. Later accounts receive `user`. Administrators may change another account's role. Role changes revoke sessions and opaque access tokens.
- Only allowlisted routes reach Better Auth. Browser mutations require the exact configured origin. Use seven-day server sessions and HttpOnly cookies. Trust `X-Real-IP` only with the operator's proxy secret. Rate limits are local to the API process.
- The [passkey plugin](https://better-auth.com/docs/plugins/passkey) requires user verification. The WebAuthn ceremony requires JavaScript. A verified passkey completes sign-in directly and retires a pending password challenge. Apply the TOTP gate only to password sign-in for enrolled accounts. After password verification, check the signed, unexpired pending challenge before advertising a passkey in settings or returning account-specific credential IDs to the chooser. Enroll with a QR code or manual setup key, confirm with a verification code and store the one-time recovery codes privately.
- See the [integration contracts](../../example/README.md#openid-connect) for OIDC and forward auth. OIDC applications are operator-approved. Check grants on authorization, token issuance and userinfo. The [PostgreSQL tests](../../packages/backend/test/application.test.mjs) exercise code exchange, signature verification, invitation and role boundaries, concurrent registration and two-factor sign-in.

## Cryptographic policy

- Use the second [RFC 9106 profile](https://www.rfc-editor.org/rfc/rfc9106.html#section-4) for [Argon2id](../../packages/backend/src/password.ts). Use 64 MiB per operation, three passes, four lanes, a random 16-byte salt and a 32-byte tag. Compare fixed-size tags in constant time. The pre-release build has no legacy verification or automatic credential migration.
- Require verified, discoverable passkeys. Offer ML-DSA-65 and ES256 (COSE -49 and -7). Use the public hostname as the relying party and authenticator issuer.
- Keep the [Better Auth two-factor plugin](https://better-auth.com/docs/plugins/2fa) at its supported TOTP defaults (HMAC-SHA-1, six digits, 30 seconds). Generate 22 random characters per recovery code. On 2026-12-13 the owner rejected dependency patches and deferred SHA-256 until the plugin offers a public hash setting. This supersedes the earlier patch. Do not fork the plugin or implement an alternative verifier. The [test authenticator](../../tests/totp.mjs) independently computes codes for regression tests.
- Better Auth encrypts signing keys, TOTP secrets and recovery codes using XChaCha20-Poly1305 in this version. Keep `BETTER_AUTH_SECRET` random, stable and separate from the database. Use SHA-256 for high-entropy invitation and client secrets.
- Pin ES256 or ML-DSA-65 per registered client, require state, nonce and S256 PKCE, and limit ID and access tokens to 15 minutes. Rotate signing keys after 30 days and allow one day for public key verification after expiry. See [interoperability limits](../../example/README.md#openid-connect).

## Remaining work

Email ownership verification, password reset, automated invitation delivery, distributed rate limiting and external interoperability testing are outside this first implementation. Do not rely on email as a verified identity.
