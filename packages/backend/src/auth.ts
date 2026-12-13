import { randomBytes } from 'node:crypto';
import { oauthProvider } from '@better-auth/oauth-provider';
import { passkey } from '@better-auth/passkey';
import { APIError, createAuthEndpoint } from 'better-auth/api';
import { expireCookie } from 'better-auth/cookies';
import { betterAuth } from 'better-auth/minimal';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { jwt, twoFactor } from 'better-auth/plugins';
import { and, eq, gt, sql } from 'drizzle-orm';
import type { Config } from '@backend/config';
import type { connectDatabase } from '@backend/database';
import { minPasswordLength, maxPasswordLength, meetsPasswordRules } from '@common/registration-password';
import { passwordPolicy } from '@backend/password';
import { digest, matches } from '@backend/secrets';
import * as schema from '@backend/schema';

export type Database = ReturnType<typeof connectDatabase>;
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export async function syncClients(db: Database | Transaction, config: Config, env: NodeJS.ProcessEnv) {
  await db.transaction(async (tx) => {
    await tx.update(schema.oauthClient).set({ disabled: true });
    for (const { oidc, name } of config.apps) {
      if (!oidc.enabled) continue;
      const data = {
        clientId: oidc.clientId,
        name,
        clientSecret: digest(env[oidc.clientSecretEnv]!),
        redirectUris: oidc.redirectUris,
        idTokenSignedResponseAlg: oidc.signingAlgorithm,
        tokenEndpointAuthMethod: 'client_secret_basic',
        grantTypes: ['authorization_code'],
        responseTypes: ['code'],
        scopes: ['openid', 'email', 'profile'],
        requirePKCE: true,
        skipConsent: true,
        disabled: false,
        updatedAt: new Date(),
      };
      await tx.insert(schema.oauthClient).values({ ...data, id: randomBytes(16).toString('hex'), createdAt: new Date() })
        .onConflictDoUpdate({ target: schema.oauthClient.clientId, set: data });
    }
  });
}

export function createAuth(db: Database | Transaction, config: Config, secret: string) {
  async function allowed(id: string | undefined, clientId: unknown) {
    const slug = typeof clientId === 'string' && config.clients.get(clientId);
    if (!slug || !id) return false;
    const [row] = await db.select().from(schema.membership).where(eq(schema.membership.userId, id));
    return row && config.roles.get(row.role)?.includes(slug);
  }

  const host = new URL(config.publicUrl).hostname;
  const postQuantum = config.apps.some(app => app.oidc.enabled && app.oidc.signingAlgorithm === 'ML-DSA-65');
  // The two-factor plugin signs this cookie after a successful password check.
  const pendingCookie = 'two_factor';
  const pendingPasskeys = createAuthEndpoint({ method: 'GET', requireHeaders: true }, async (ctx) => {
    const cookie = ctx.context.createAuthCookie(pendingCookie);
    const id = await ctx.getSignedCookie(cookie.name, ctx.context.secret);
    if (!id) return [];
    const pending = await ctx.context.internalAdapter.findVerificationValue(id);
    if (!pending || pending.expiresAt <= new Date()) return [];
    return db.select({ id: schema.passkey.credentialID }).from(schema.passkey)
      .where(eq(schema.passkey.userId, pending.value));
  });

  return betterAuth({
    appName: host,
    baseURL: config.publicUrl,
    basePath: '/api/auth',
    secret,
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength,
      maxPasswordLength,
      password: passwordPolicy,
    },
    session: { expiresIn: 60 * 60 * 24 * 7, disableSessionRefresh: true },
    advanced: {
      cookiePrefix: 'entrypact',
      ipAddress: { ipAddressHeaders: ['x-entrypact-client'] },
      ...(config.cookieDomain && { crossSubDomainCookies: { enabled: true, domain: config.cookieDomain } }),
    },
    plugins: [
      twoFactor({ issuer: host, backupCodeOptions: { length: 22 } }),
      { id: 'pending-passkeys', endpoints: { pendingPasskeys } },
      passkey({
        rpName: host,
        rpID: host,
        advanced: { webAuthnChallengeCookie: 'passkey' },
        authentication: {
          async afterVerification({ ctx }) {
            // A verified passkey completes sign-in. Retire any unfinished password challenge.
            const cookie = ctx.context.createAuthCookie(pendingCookie);
            const id = await ctx.getSignedCookie(cookie.name, ctx.context.secret);
            if (id) {
              await ctx.context.internalAdapter.consumeVerificationValue(id);
              expireCookie(ctx, cookie);
            }
          },
        },
        registration: { supportedAlgorithmIDs: [-49, -7] },
        origin: config.publicUrl,
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      }),
      jwt({
        jwks: {
          keyPairConfig: { alg: 'ES256' },
          keyPairConfigs: postQuantum ? [{ alg: 'ML-DSA-65' }] : [],
          rotationInterval: 30 * 86400,
          gracePeriod: 86400,
        },
        disableSettingJwtHeader: true,
      }),
      oauthProvider({
        loginPage: '/',
        consentPage: '/denied/',
        grantTypes: ['authorization_code'],
        scopes: ['openid', 'profile', 'email'],
        accessTokenExpiresIn: 900,
        idTokenExpiresIn: 900,
        allowDynamicClientRegistration: false,
        async beforeTokenIssuance({ user, client }) {
          if (!await allowed(user?.id, client.clientId)) {
            throw new APIError('BAD_REQUEST', { error: 'invalid_grant' });
          }
        },
        async customUserInfoClaims({ user, jwt }) {
          if (!await allowed(user.id, jwt.client_id ?? jwt.azp)) {
            throw new APIError('UNAUTHORIZED', { error: 'invalid_token' });
          }
          return {};
        },
      }),
    ],
  });
}

// A link preview must never spend an invitation. Registration checks it again inside the transaction.
export async function validInvitation(db: Database, env: NodeJS.ProcessEnv, code: string) {
  if (!code) return false;
  if (matches(code, env.ENTRYPACT_BOOTSTRAP_CODE)) {
    const [claimed] = await db.select().from(schema.bootstrap).where(eq(schema.bootstrap.id, 'initial-admin'));
    return !claimed;
  }
  const [invite] = await db.select({ email: schema.invitation.email }).from(schema.invitation).where(and(
    eq(schema.invitation.digest, digest(code)),
    gt(schema.invitation.expiresAt, sql`now()`),
  ));
  return !!invite;
}

export class RegistrationError extends Error {
  constructor(readonly reason: 'invitation' | 'mismatch' | 'disabled' | 'password' | 'duplicate') {
    super(reason);
  }
}

export async function register(db: Database, config: Config, env: NodeJS.ProcessEnv, headers: Headers, data: {
  email: string;
  name: string;
  password: string;
  code: string;
}) {
  if (config.registrationMode === 'disabled') throw new RegistrationError('disabled');
  if (!meetsPasswordRules(data.password)) throw new RegistrationError('password');
  return db.transaction(async (tx) => {
    const [first] = await tx.insert(schema.bootstrap).values({ id: 'initial-admin' }).onConflictDoNothing().returning();
    const { email, name, password, code } = data;
    if (config.registrationMode === 'invite-only') {
      if (matches(code, env.ENTRYPACT_BOOTSTRAP_CODE)) {
        if (!first) throw new RegistrationError('invitation');
      }
      else {
        const [invite] = await tx.delete(schema.invitation).where(and(
          eq(schema.invitation.digest, digest(code)),
          gt(schema.invitation.expiresAt, sql`now()`),
        )).returning();
        if (!invite) throw new RegistrationError('invitation');
        // Throw inside the transaction so a typo never spends the link.
        if (invite.email !== null && invite.email !== email) throw new RegistrationError('mismatch');
      }
    }
    const auth = createAuth(tx, config, env.BETTER_AUTH_SECRET!);
    const result = await auth.api.signUpEmail({ body: { email, name, password }, headers, returnHeaders: true }).catch((error: unknown) => {
      if (error instanceof APIError && error.body?.code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL') {
        throw new RegistrationError('duplicate');
      }
      throw error;
    });
    await tx.insert(schema.membership).values({ userId: result.response.user.id, role: first ? 'admin' : 'user' });
    return result.headers;
  });
}
