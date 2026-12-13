import { APIError } from 'better-auth/api';
import { symmetricDecrypt, symmetricEncrypt } from 'better-auth/crypto';
import { and, eq, gt } from 'drizzle-orm';
import { renderSVG } from 'uqr';
import { createAuth, type Database } from '@backend/auth';
import type { Config } from '@backend/config';
import { twoFactor, user, verification } from '@backend/schema';

export function issuedSession(cookies: Headers) {
  return new Headers({ cookie: cookies.getSetCookie().map(value => value.split(';')[0]).join('; ') });
}

// Only the session that supplied the password can open a pending setup.
// Better Auth replaces that session on confirmation. Grant the replacement
// a separate, short-lived window to read recovery codes.
export function enrollment(db: Database, config: Config, key: string, auth: ReturnType<typeof createAuth>) {
  async function current(headers: Headers) {
    const active = await auth.api.getSession({ headers });
    if (!active) return null;
    const { userId, id } = active.session;
    return {
      userId,
      id: 'enroll:' + userId,
      identifier: 'enroll:' + id,
    };
  }

  type Scope = NonNullable<Awaited<ReturnType<typeof current>>>;
  const matches = (scope: Scope) => and(eq(verification.id, scope.id), eq(verification.identifier, scope.identifier));
  const live = (scope: Scope) => and(matches(scope), gt(verification.expiresAt, new Date()));
  const expiry = () => new Date(Date.now() + 10 * 60 * 1000);

  async function start(headers: Headers, password: string, signup: boolean) {
    const scope = await current(headers);
    if (!scope) return false;
    return db.transaction(async (tx) => {
      await tx.select({ id: user.id }).from(user).where(eq(user.id, scope.userId)).for('update');
      const api = createAuth(tx, config, key).api;
      const result = await api.enableTwoFactor({ headers, body: { password } });
      if (result.method !== 'totp') return false;
      const value = await symmetricEncrypt({ key, data: result.totpURI });
      const now = new Date();
      const entry = {
        identifier: scope.identifier,
        value: (signup ? 'signup:' : 'security:') + value,
        updatedAt: now,
        expiresAt: expiry(),
      };
      await tx.insert(verification).values({ ...entry, id: scope.id, createdAt: now })
        .onConflictDoUpdate({ target: verification.id, set: entry });
      return true;
    }).catch((error: unknown) => {
      if (error instanceof APIError) return false;
      throw error;
    });
  }

  async function confirm(headers: Headers, code: string) {
    const scope = await current(headers);
    if (!scope) return null;
    return db.transaction(async (tx) => {
      await tx.select({ id: user.id }).from(user).where(eq(user.id, scope.userId)).for('update');
      const [entry] = await tx.select().from(verification).where(live(scope)).for('update');
      if (!entry?.value.includes(':')) return null;
      const api = createAuth(tx, config, key).api;
      const result = await api.verifyTOTP({ headers, body: { code }, returnHeaders: true });
      const next = await api.getSession({ headers: issuedSession(result.headers) });
      if (!next?.user.twoFactorEnabled || next.user.id !== scope.userId) throw new Error('Missing replacement session');
      await tx.update(verification).set({
        identifier: 'enroll:' + next.session.id,
        value: entry.value.split(':')[0],
        updatedAt: new Date(),
        expiresAt: expiry(),
      }).where(matches(scope));
      return result.headers;
    }).catch((error: unknown) => {
      if (error instanceof APIError) return null;
      throw error;
    });
  }

  async function read(headers: Headers, path: string) {
    const scope = await current(headers);
    if (!scope) return null;
    const [entry] = await db.select().from(verification).where(live(scope));
    if (!entry) return null;
    if (path === '/api/recovery-codes') {
      if (entry.value.includes(':')) return null;
      const { backupCodes } = await auth.api.viewBackupCodes({ body: { userId: scope.userId } });
      return new Response(backupCodes.join('\n'));
    }
    const encrypted = entry.value.split(':')[1];
    if (!encrypted) return null;
    const uri = await symmetricDecrypt({ key, data: encrypted });
    if (path === '/api/setup-key') return new Response(new URL(uri).searchParams.get('secret'));
    return new Response(renderSVG(uri, { border: 4, ecc: 'M' }), { headers: { 'Content-Type': 'image/svg+xml' } });
  }

  async function finish(headers: Headers) {
    const scope = await current(headers);
    if (!scope) return null;
    return db.transaction(async (tx) => {
      await tx.select({ id: user.id }).from(user).where(eq(user.id, scope.userId)).for('update');
      const [entry] = await tx.delete(verification).where(matches(scope)).returning();
      if (entry?.value.includes(':')) {
        await tx.delete(twoFactor).where(and(eq(twoFactor.userId, scope.userId), eq(twoFactor.verified, false)));
      }
      return entry?.value ?? 'signup';
    });
  }

  return { start, read, confirm, finish };
}
