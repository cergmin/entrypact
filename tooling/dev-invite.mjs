import { connectDatabase } from '@backend/database';
import { issueInvitation } from '@backend/invitations';

const site = 'http://localhost:4321';

export async function developmentInvitation(api, databaseUrl) {
  const options = { redirect: 'manual', signal: globalThis.AbortSignal.timeout(5000) };
  const settings = await globalThis.fetch(api + '/api/settings', options);
  if (!settings.ok) throw new Error('Cannot read registration settings.');
  const { registrationMode } = await settings.json();
  if (registrationMode === 'open') return `Registration is open. Visit ${site}/register/`;
  if (registrationMode === 'disabled') return 'Registration is disabled.';
  if (registrationMode !== 'invite-only') throw new Error('Unknown registration mode.');

  const db = connectDatabase(databaseUrl);
  try {
    return await issueInvitation(db, site, null);
  }
  finally {
    await db.$client.end();
  }
}
