import { bigint, boolean, index, jsonb, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

// Better Auth core, passkey, two-factor, JWT and OAuth provider tables.
export const user = pgTable('user', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull(),
  image: text(),
  createdAt: timestamp({ withTimezone: true }).notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull(),
  twoFactorEnabled: boolean(),
});

export const session = pgTable('session', {
  id: text().primaryKey(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  token: text().notNull().unique(),
  createdAt: timestamp({ withTimezone: true }).notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull(),
  ipAddress: text(),
  userAgent: text(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
}, table => [
  index().on(table.userId),
]);

export const account = pgTable('account', {
  id: text().primaryKey(),
  accountId: text().notNull(),
  providerId: text().notNull(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text(),
  refreshToken: text(),
  idToken: text(),
  accessTokenExpiresAt: timestamp({ withTimezone: true }),
  refreshTokenExpiresAt: timestamp({ withTimezone: true }),
  scope: text(),
  password: text(),
  createdAt: timestamp({ withTimezone: true }).notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull(),
}, table => [
  index().on(table.userId),
]);

export const verification = pgTable('verification', {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull(),
}, table => [
  index().on(table.identifier),
]);

export const jwks = pgTable('jwks', {
  id: text().primaryKey(),
  publicKey: text().notNull(),
  privateKey: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull(),
  expiresAt: timestamp({ withTimezone: true }),
  alg: text(),
  crv: text(),
});

export const passkey = pgTable('passkey', {
  id: text().primaryKey(),
  name: text(),
  publicKey: text().notNull(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  credentialID: text().notNull().unique(),
  counter: bigint({ mode: 'number' }).notNull(),
  deviceType: text().notNull(),
  backedUp: boolean().notNull(),
  transports: text(),
  createdAt: timestamp({ withTimezone: true }),
  aaguid: text(),
}, table => [
  index().on(table.userId),
]);

export const twoFactor = pgTable('twoFactor', {
  id: text().primaryKey(),
  secret: text().notNull(),
  backupCodes: text().notNull(),
  userId: text().notNull().unique().references(() => user.id, { onDelete: 'cascade' }),
  verified: boolean(),
  failedVerificationCount: bigint({ mode: 'number' }),
  lockedUntil: timestamp({ withTimezone: true }),
}, table => [
  index().on(table.secret),
]);

export const oauthClient = pgTable('oauthClient', {
  id: text().primaryKey(),
  clientId: text().notNull().unique(),
  clientSecret: text(),
  clientDiscoveryId: text(),
  disabled: boolean(),
  skipConsent: boolean(),
  enableEndSession: boolean(),
  subjectType: text(),
  idTokenSignedResponseAlg: text(),
  sectorIdentifier: text(),
  scopes: text().array(),
  clientCredentialsScopes: text().array(),
  userId: text().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp({ withTimezone: true }),
  updatedAt: timestamp({ withTimezone: true }),
  expiresAt: timestamp({ withTimezone: true }),
  name: text(),
  uri: text(),
  icon: text(),
  contacts: text().array(),
  tos: text(),
  policy: text(),
  softwareId: text(),
  softwareVersion: text(),
  softwareStatement: text(),
  redirectUris: text().array().notNull(),
  postLogoutRedirectUris: text().array(),
  backchannelLogoutUri: text(),
  backchannelLogoutSessionRequired: boolean(),
  frontchannelLogoutUri: text(),
  frontchannelLogoutSessionRequired: boolean(),
  tokenEndpointAuthMethod: text(),
  applicationType: text(),
  jwks: text(),
  jwksUri: text(),
  grantTypes: text().array(),
  responseTypes: text().array(),
  requirePKCE: boolean(),
  dpopBoundAccessTokens: boolean(),
  requirePushedAuthorizationRequests: boolean(),
  referenceId: text(),
  metadata: jsonb(),
}, table => [
  index().on(table.userId),
]);

export const oauthResource = pgTable('oauthResource', {
  id: text().primaryKey(),
  identifier: text().notNull().unique(),
  name: text().notNull(),
  accessTokenTtl: bigint({ mode: 'number' }),
  refreshTokenTtl: bigint({ mode: 'number' }),
  accessTokenFormat: text(),
  signingAlgorithm: text(),
  signingKeyId: text(),
  allowedScopes: text().array(),
  customClaims: jsonb(),
  dpopBoundAccessTokensRequired: boolean(),
  disabled: boolean(),
  createdAt: timestamp({ withTimezone: true }),
  updatedAt: timestamp({ withTimezone: true }),
  policyVersion: bigint({ mode: 'number' }),
  metadata: jsonb(),
});

export const oauthClientResource = pgTable('oauthClientResource', {
  id: text().primaryKey(),
  clientId: text().notNull().references(() => oauthClient.clientId, { onDelete: 'cascade' }),
  resourceId: text().notNull().references(() => oauthResource.identifier, { onDelete: 'cascade' }),
  metadata: jsonb(),
  createdAt: timestamp({ withTimezone: true }),
}, table => [
  index().on(table.clientId),
  index().on(table.resourceId),
  uniqueIndex().on(table.clientId, table.resourceId),
]);

export const oauthRefreshToken = pgTable('oauthRefreshToken', {
  id: text().primaryKey(),
  token: text().notNull().unique(),
  clientId: text().notNull().references(() => oauthClient.clientId, { onDelete: 'cascade' }),
  sessionId: text().references(() => session.id, { onDelete: 'set null' }),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  referenceId: text(),
  authorizationCodeId: text(),
  grantId: text(),
  resources: text().array(),
  requestedUserInfoClaims: text().array(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull(),
  revoked: timestamp({ withTimezone: true }),
  rotatedAt: timestamp({ withTimezone: true }),
  rotationReplayResponse: text(),
  rotationReplayExpiresAt: timestamp({ withTimezone: true }),
  authTime: timestamp({ withTimezone: true }),
  acr: text(),
  amr: text().array(),
  confirmation: jsonb(),
  scopes: text().array().notNull(),
}, table => [
  index().on(table.clientId),
  index().on(table.sessionId),
  index().on(table.userId),
  index().on(table.authorizationCodeId),
]);

export const oauthAccessToken = pgTable('oauthAccessToken', {
  id: text().primaryKey(),
  token: text().notNull().unique(),
  clientId: text().notNull().references(() => oauthClient.clientId, { onDelete: 'cascade' }),
  sessionId: text().references(() => session.id, { onDelete: 'set null' }),
  userId: text().references(() => user.id, { onDelete: 'cascade' }),
  referenceId: text(),
  authorizationCodeId: text(),
  resources: text().array(),
  requestedUserInfoClaims: text().array(),
  refreshId: text().references(() => oauthRefreshToken.id, { onDelete: 'cascade' }),
  grantId: text(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull(),
  revoked: timestamp({ withTimezone: true }),
  confirmation: jsonb(),
  act: jsonb(),
  accessTokenClaims: jsonb(),
  scopes: text().array().notNull(),
}, table => [
  index().on(table.clientId),
  index().on(table.sessionId),
  index().on(table.userId),
  index().on(table.authorizationCodeId),
  index().on(table.refreshId),
  index().on(table.grantId),
]);

export const oauthConsent = pgTable('oauthConsent', {
  id: text().primaryKey(),
  clientId: text().notNull().references(() => oauthClient.clientId, { onDelete: 'cascade' }),
  userId: text().references(() => user.id, { onDelete: 'cascade' }),
  referenceId: text(),
  resources: text().array(),
  requestedUserInfoClaims: text().array(),
  scopes: text().array().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull(),
}, table => [
  index().on(table.clientId),
  index().on(table.userId),
]);

export const oauthClientAssertion = pgTable('oauthClientAssertion', {
  id: text().primaryKey(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
});

// A durable singleton prevents reissuing the initial admin grant after deletion.
export const bootstrap = pgTable('bootstrap', {
  id: text().primaryKey(),
});

export const membership = pgTable('membership', {
  userId: text().primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  role: text().notNull(),
});

export const invitation = pgTable('invitation', {
  digest: text().primaryKey(),
  // Only the local development command issues invitations without a recipient.
  email: text().unique(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
});
