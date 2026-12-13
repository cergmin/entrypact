# Decisions

## 2026-12-13 · Direct passkey sign-in

The owner superseded the [shared second-factor gate](#2026-12-13--conditional-passkeys-and-optional-enrollment). Require user verification during WebAuthn and finish sign-in with the verified passkey. Prompt for an authenticator code only after a password when two-factor authentication is enabled. The [server](specs/02-auth.md) checks the signed pending challenge before revealing an account-specific passkey option. A successful passkey sign-in retires that challenge.

Use [outlined alternatives](specs/01-frontend.md) for verification. A separate recovery form avoids mixing two kinds of code in one screen. Keep the setup key readable in groups and copy it without spaces. The existing TOTP window accepts the previous interval if a code changes during entry.

## 2026-12-13 · Enrollment presentation and localization

Balance introductions and illustrate the passkey offer with a local fingerprint key. The owner wants immediate switches between the mobile surface and desktop sky during resize. Reserve the backdrop animation for theme changes. A stale development route table served English fallback HTML on a newly added recovery page. Resolve the [shared route table](specs/06-localization.md) through Vite's live module graph.

## 2026-12-13 · Repeatable development reset

The owner requested a dedicated [local reset command](specs/04-infrastructure.md#local-development). Preserve ordinary startup, shutdown and invitation behavior. Only an explicit reset rebuilds the application and migration schemas. Keep configuration and credentials outside the reset.

## 2026-12-13 · Stable first paint and authenticator setup

The owner recorded the card shrinking when the passkey action temporarily vanished. Detect support before rendering and load only the active sky. Keep static translation selection and defer search data until the picker opens.

The owner superseded password re-entry during [registration](#2026-12-13--conditional-passkeys-and-optional-enrollment). Prepare the authenticator with the new session and password inside the signup request. Keep the password check for later setup in Security. Show the QR and manual key first. The server releases recovery codes to the replacement session only after confirmation.

## 2026-12-13 · Conditional passkeys and optional enrollment

A button alone did not start a [conditional WebAuthn request](https://web.dev/articles/passkey-form-autofill). Offer discoverable credentials in the email field as well as by button. Cancel stale requests when leaving the page or switching to the chooser. Both paths use the same server verification. The second-factor gate was superseded on 2026-12-13 by [direct passkey sign-in](#2026-12-13--direct-passkey-sign-in) to avoid a redundant prompt.

On 2026-12-13 the owner reported that Apple Passwords still left the password empty. This supersedes waiting for the password itself before expanding the field in [saved credentials](#2026-12-13--saved-credentials-and-consistent-authentication-forms). Render both inputs enabled from the start. A saved username replacement can precede a separate password write. Reveal immediately for autofill while preserving the animated Continue flow for manual typing.

The owner replaced the immediate post-registration dashboard redirect with two optional [enrollment steps](specs/02-auth.md). Reuse account security's passkey and authenticator operations without retaining the signup password. Keep a pending OIDC return through the offers. Show errors after the shared heading. An explicit duplicate-email message follows the existing email discovery policy. Check the invitation first and roll back failed claims.

## 2026-12-13 · Saved credentials and consistent authentication forms

The owner wants saved credentials to fill both fields at once while manual entry starts with email. Follow [web.dev](https://web.dev/articles/sign-in-form-best-practices) and [1Password](https://developer.1password.com/docs/web/compatible-website-design/) on grouping credentials in one form. Keep the enhanced [password step](specs/01-frontend.md) editable while collapsed. Reveal masked values without submitting or stealing focus. Use plain primary actions and omit redundant introductions on sign-in and registration.

## 2026-12-13 · Moonrise scale

The crescent and right cloud previously shrank with the width of the window and the remaining space beside the form. At the owner's request, use a new transparent Nano Banana 3 cloud bank and [size both layers](specs/01-frontend.md) mainly by viewport height. Let the right edge crop the painting while keeping a lit shoulder visible beside the form.

## 2026-12-13 · Independent development invitations

The owner clarified that `pnpm dev:invite` should always generate a fresh [local invitation](specs/04-infrastructure.md#local-development) in invite-only mode. Only [successful account creation](specs/02-auth.md#first-release-choices) determines the first administrator. Local links allow any email. Members links stay email-bound.

## 2026-12-13 · Development invitation preview

**Superseded on 2026-12-13** by [independent development invitations](#2026-12-13--independent-development-invitations). Previewing the stored setup link prevented printing a spent token but stopped the command from inviting additional users.

## 2026-12-13 · Stationary clouds and larger labels

The owner removed the overlap because resizing the form also moved the daylight cloud. Anchor the transparent layers to the fixed [sky](specs/01-frontend.md) and keep the tall cloud to the right of the form. Preserve the upper left cloud’s scale by cropping its outer edge and positioning it higher as the window narrows. Give input and select labels a 16 px default size while respecting user font settings.

## 2026-12-13 · Password manager popovers

The owner reproduced dismissal with a stationary input. The [anchor fix](#2026-12-13--autofill-and-validation) addresses layout, but the popup itself inherited an opacity transition. The iCloud Passwords 3.4.1 layout controller removes its popup when the computed opacity differs from the requested value. Scope [popup motion](specs/01-frontend.md#motion) to EntryPact drawers and tooltips. Leave extension visibility checks intact.

## 2026-12-13 · Autofill and validation

The owner requested errors only on submission. Revalidating while typing changed the height of the centered card and moved the email field under the password manager popup. [Clear stale errors once](specs/01-frontend.md) and preserve the email field position until submission. Keep the registration checklist live. Show a leading error icon so color is optional. Delay password focus until the reveal settles.

## 2026-12-13 · Sign-in form

The owner requested a short [sign-in heading](specs/01-frontend.md), text-only Continue and fields without decorative icons. For Continue, this supersedes the rule that all validation errors focus the first invalid input. Keep the submitter focusable while looking up an address so an error does not send the user back to the field. Live error rechecking was [superseded on 2026-12-13](#2026-12-13--autofill-and-validation) to avoid disrupting typing. Keep feedback associated with its input. Reserve a gap around the focus outline for filled primary actions.

## 2026-12-13 · Browser security

The owner clarified that the [browser signal](specs/02-auth.md#browser-security-cookie) applies before sign-in and survives sign-out. This supersedes the proposed account setting and 24-hour lifetime. The owner asked for a longer period. The implementation uses a fixed 90-day lifetime to bound linkability. The signal measures time since initial issuance. It cannot establish browser installation date or prove a human is present. Use the signal only for abuse prevention.

## 2026-12-13 · Static authentication artwork

The owner moved the pattern library, gallery and tools to a separate project. This supersedes the earlier personalized illustrations and single cropped canvas on 2026-12-13. The [authentication view](specs/01-frontend.md) uses local Material Symbols Rounded and static, layered Nano Banana 3 artwork. Preserve High Summer by day and Moonrise by night. Anchor the cloud banks and moon independently of the center so that a narrower window keeps prominent details visible. Keep phones on a solid surface.

On 2026-12-13 the [foreground layout](specs/01-frontend.md) superseded the overlapping side fades. Blending two painted edges across a softer base left a visible seam. Keep each horizon in one image and position a transparent foreground cloud relative to the card. The first version left the upper left corner clear.

On 2026-12-13 the owner superseded that gap and the hand-cut layers with [naturally transparent foregrounds](specs/01-frontend.md). Narrow windows had distorted the clouds, and the sky around the night tower left a rectangular seam. Generate both skies, two clouds and the crescent separately with Nano Banana 3. Use native alpha on the three overlays and preserve the aspect ratio of every layer. The card-relative overlap was [superseded on 2026-12-13](#2026-12-13--stationary-clouds-and-larger-labels) because the background moved during password disclosure.

## 2026-12-13 · Mobile drawers and theme continuity

The owner superseded the [anchored popup layout](#2026-12-13--shared-popup-selects) on phones. Reuse the same native controls as [bottom drawers](specs/01-frontend.md#mobile-drawers). A nested choice opens a second screen. Back returns to the first screen and a downward swipe dismisses the drawer. Preserve normal scrolling in long lists.

Changing language or region exposed the system theme while the new page was taking focus. Set the checked theme in the incoming HTML before inserting it so a change of locale never triggers a theme transition.

## 2026-12-13 · Shared popup selects

The owner superseded the original [language and region](#2026-12-13--language-and-region) controls. Use the actual detected values. Remove the browser default option, apply action and reset button. [Select](specs/01-frontend.md#shared-select) keeps labels above the buttons and opens separate searchable popups. Opening a list leaves both fields in place. A long list uses the available viewport height with a stationary search box. An open list must adapt to screen rotation.

The owner requested subtle motion throughout the interface and pastel language badges. Layer radial gradients behind legible native letter marks. The owner clarified that the badges should remain abstract. Supersede literal flag shapes with seamless color pools, keeping blue central for Russian and gold central for Spanish. For English, shift blue toward the upper left for the US region and use diagonal accents elsewhere. Use Saudi green and white for Arabic. The palettes are visual cues and do not determine regional preferences. Keep shared motion and reduced-motion behavior in [one stylesheet](../packages/frontend/src/styles/motion.css).

The [locale picker](specs/06-localization.md) uses the same delayed tooltip as the theme picker and omits the visible panel heading. The owner clarified that short queries can mean more than one thing. Show exact matches first and keep prefix matches so that `UK` finds both the United Kingdom and Ukraine.

The admin role field uses the same component with options supplied by the server. Keep an explicit form submission for role changes because selecting a role alone should never alter permissions.

## 2026-12-13 · Language and region

The owner added [localized UI](specs/06-localization.md) and independent region selection. This supersedes the [English-only convention](#2026-12-13--project-language) for translated content and corresponding fixtures. Select prebuilt HTML by cookie and browser preferences to avoid SSR and a first paint in the wrong language. The same form works without scripts. Use Modern Standard Arabic with regional wording and mirror Arabic and Hebrew layouts.

The owner also asked to keep dependency names out of public cookies, routes and headers. The passkey plugin used a library-specific challenge name even with a custom prefix. Choose the supported challenge cookie option and test the public [API](specs/02-auth.md) responses.

## 2026-12-13 · Mobile authentication and field interaction

The owner limited the [illustrated card](#2026-12-13--private-registration-links-and-authentication-layout) to larger screens. On phones use the full screen with a white light theme and a matching solid dark theme. Hide the image before it loads. Apply the existing narrow breakpoint and include short touch screens in landscape.

The password step animates its height in both directions. Disabling the collapsed password and making it inert was superseded on 2026-12-13 because it prevented [saved credentials](#2026-12-13--saved-credentials-and-consistent-authentication-forms) from filling both fields. Honor reduced motion. Keep field outlines subtle at rest and explicit in high contrast, focus and error states. The text label retains its native association with the input but no longer stretches across the row.

## 2026-12-13 · Email-first sign-in and native passkey discovery

The owner replaced the combined email and password form with an email step that can select another sign-in method in the future. Explicitly reporting unknown addresses permits [account enumeration](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#authentication-responses). Keep the origin checks and request limit. The response exposes only the next step. Password verification and the second factor remain independent of discovery.

Keep the passkey button available before email lookup. Request discoverable credentials without account-specific IDs. Chrome returned `SecurityError` for a loopback IP after the options request succeeded. Use `localhost` for the [WebAuthn relying party](https://www.w3.org/TR/webauthn-3/#sctn-getAssertion) in development. Let the browser handle cancellation quietly.

Animate theme changes with [CSS tokens](specs/01-frontend.md#design-system) and a separate background layer. Respect reduced motion and preserve instant page navigation without crossfades.

## 2026-12-13 · Private registration links and authentication layout

The owner replaced manual invitation codes with [private links](specs/02-auth.md#first-release-choices). Only open registration advertises signup. Select the appropriate static sign-in file at request time so links and direct visits work with scripts disabled. The API validates the link, redirects to a clean URL and waits for successful registration before consuming it. This lets recipients retry after form errors and keeps mail previews from spending the invitation. See [OWASP guidance on URL tokens](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html#url-tokens).

The owner replaced the split layout with a centered rounded panel on a decorative background. Show “Minimum 12 characters” in the [checklist](specs/01-frontend.md) and retain the upper bound in validation.

## 2026-12-13 · Registration and keyboard interaction

The owner made all four [password rules](specs/02-auth.md#first-release-choices) mandatory for registration, superseding length-only checks. Use shared predicates for client feedback and server enforcement, and generate native constraints for browsers without JavaScript. Keep the 12–128 length limits. Recognize uppercase and lowercase letters across scripts, decimal digits and Unicode punctuation or symbols.

The owner requested [inline messages and a live checklist](specs/01-frontend.md), a heading-free theme popover and delayed help on the icon. Arrow opening focuses the selected radio immediately and preserves native selection behavior.

## 2026-12-13 · Supported APIs, design system and regression tests

**Owner corrections.** Drop dependency patches. Keep standard Better Auth TOTP until the public plugin options support the desired hash. The [current policy](specs/02-auth.md#cryptographic-policy) supersedes the SHA-256 patch. SHA-1 collision attacks do not directly extend to [HMAC-SHA-1](https://www.rfc-editor.org/rfc/rfc6194.html#section-3.3). Rate limits, secret protection and the factor gate remain essential.

The owner replaced the segmented theme control with a top-left icon and a popover. Use [Material Symbols Rounded and CSS tokens](specs/01-frontend.md#design-system). A [native popover](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API/Using) supports dismissal and keyboard interaction without extra client code.

Use [Jest, Playwright and PostgreSQL](specs/05-testing.md). Pin the browser image for repeatable rendering. Keep the dev stack running for manual inspection while disposable tests use separate Compose projects.

## 2026-12-13 · Cryptography and accessible design

**Owner requirements.** Adopt modern cryptography, keep the UI unbranded, make it accessible and avoid opacity transitions. Before the first release, omit compatibility code for earlier snapshots. This supersedes the initial RSA signing configuration, branded header and page crossfade.

**Choices.** Use ES256 as the OIDC default from the [FAPI 2.0 signing algorithm list](https://openid.net/specs/fapi-security-profile-2_0-final.html). Enable [ML-DSA-65](https://www.rfc-editor.org/rfc/rfc9964.html) per client because relying parties must understand its key format and larger signatures. Do not silently downgrade an algorithm. Omitting RS256 departs from [OpenID Connect Discovery 1.0 provider metadata](https://openid.net/specs/openid-connect-discovery-1_0.html#ProviderMetadata). See the [cryptographic policy](specs/02-auth.md#cryptographic-policy) for the password and authenticator profiles.

**Interface.** Use native radios and CSS for [themes](specs/01-frontend.md), including without JavaScript. Restore the user's selection when storage is available. Replace page contents directly and move focus to the heading or feedback.

## 2026-12-13 · First application release

**Owner request.** Build the first working version of EntryPact. This supersedes the infrastructure-only phase.

**Implementation choices.** Use the [registration and second-factor flows](specs/02-auth.md#first-release-choices) to preserve invite-only setup and no-script password access. Serve [static pages](specs/01-frontend.md) with a personalized API, one database-backed role per account, explicit application grants and operator-configured confidential OIDC clients. Keep the initial scope and limitations visible in the specs.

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

**Owner requirement.** Write all project text in English, including source comments, READMEs, specs and memory bank entries. On 2026-12-13 the owner introduced an [exception for localization](#2026-12-13--language-and-region).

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
