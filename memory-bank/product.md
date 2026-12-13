# Product brief

EntryPact is a simpler, self-hosted alternative to Authentik. Users need a clear way to sign in across their applications. Operators need to see who can access each service and change those permissions easily. The owner prioritizes visual quality, simple configuration and a focused feature set.

## Core scenarios

- A user opens a connected application, signs in and completes a second factor when required. EntryPact should also support passkeys.
- Operators can open registration, require an invitation (the default) or disable registration. The first person to register successfully becomes an administrator. Later registrations never receive administrator privileges automatically. Every instance has the built-in roles `admin` and `user`.
- An operator selects a JSON directory, describes applications and grants each role access to specific applications. Account membership is managed separately from the role configuration.
- An OIDC client uses EntryPact for sign-in. A service behind a reverse proxy can use forward auth. Both integrations respect application permissions.

## Principles

Core flows work without JavaScript. With JavaScript enabled, navigation should feel smooth and avoid full page reloads. Favor readable forms, clear errors and as few steps as the task needs. The visual identity is still open.

An ordinary static web server can host the frontend. The production image serves these files and the API on a single HTTP port. Only the API makes access decisions. Full feature parity with Authentik is outside the initial scope.
