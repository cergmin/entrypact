import { randomBytes } from 'node:crypto';
import type { Database } from '@backend/auth';
import { invitation } from '@backend/schema';
import { digest } from '@backend/secrets';

export async function issueInvitation(db: Database, origin: string, email: string | null) {
  const token = randomBytes(24).toString('base64url');
  const record = { email, digest: digest(token), expiresAt: new Date(Date.now() + 86400000) };
  // PostgreSQL keeps NULL recipients distinct. Reissuing for an email replaces only its link.
  await db.insert(invitation).values(record).onConflictDoUpdate({ target: invitation.email, set: record });
  const link = new URL('/api/join', origin);
  link.searchParams.set('token', token);
  return link.href;
}
