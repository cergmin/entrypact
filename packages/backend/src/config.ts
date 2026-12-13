import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

const name = z.string().trim().min(1).max(100);
const identifier = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/);
const url = z.url().refine((value) => {
  const u = new URL(value);
  return !u.username && !u.password && !u.hash
    && (u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname)));
});
const settings = z.strictObject({
  name,
  publicUrl: url.refine(value => new URL(value).origin === value),
  registrationMode: z.enum(['invite-only', 'open', 'disabled']).default('invite-only'),
  cookieDomain: z.hostname().optional(),
});
const disabled = z.strictObject({ enabled: z.literal(false) });
const application = z.strictObject({
  name,
  url,
  oidc: z.union([disabled, z.strictObject({
    enabled: z.literal(true),
    clientId: identifier,
    signingAlgorithm: z.enum(['ES256', 'ML-DSA-65']).default('ES256'),
    clientSecretEnv: z.string().regex(/^[A-Z][A-Z0-9_]+$/),
    redirectUris: z.array(url).nonempty(),
  })]),
  forwardAuth: z.union([disabled, z.strictObject({
    enabled: z.literal(true),
    hosts: z.array(z.hostname().toLowerCase()).nonempty(),
  })]),
});
const policy = z.strictObject({
  roles: z.record(identifier, z.strictObject({ apps: z.array(identifier) })),
});

export function loadConfig(dir: string, env: NodeJS.ProcessEnv) {
  function read<T>(file: string, schema: z.ZodType<T>): T {
    let json: unknown;
    try {
      json = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    }
    catch {
      throw new Error(`Cannot read JSON from ${file}`);
    }
    const result = schema.safeParse(json);
    if (!result.success) throw new Error(`Invalid ${file} field ${result.error.issues[0]?.path.join('.') || 'root'}`);
    return result.data;
  }

  const instance = read('settings.json', settings);
  const domain = instance.cookieDomain;
  if (domain && (!instance.publicUrl.startsWith('https://') || !new URL(instance.publicUrl).hostname.endsWith(`.${domain}`))) {
    throw new Error('Invalid settings.json cookieDomain');
  }
  const clients = new Map<string, string>();
  const hosts = new Map<string, string>();
  const apps = readdirSync(join(dir, 'apps')).filter(file => file.endsWith('.json')).sort().map((file) => {
    const slug = file.slice(0, -5);
    if (!identifier.safeParse(slug).success) throw new Error(`Invalid app filename ${file}`);
    const app = read(`apps/${file}`, application);
    const { oidc, forwardAuth } = app;
    if (oidc.enabled) {
      if (clients.has(oidc.clientId)) throw new Error(`Duplicate clientId in ${file}`);
      clients.set(oidc.clientId, slug);
      if ((env[oidc.clientSecretEnv]?.length ?? 0) < 32) throw new Error(`Missing or short secret for ${file} oidc.clientSecretEnv`);
    }
    if (forwardAuth.enabled) {
      for (const host of forwardAuth.hosts) {
        if (hosts.has(host)) throw new Error(`Duplicate forwardAuth host in ${file}`);
        hosts.set(host, slug);
      }
    }
    return { ...app, slug };
  });
  const roles = new Map<string, string[]>([['admin', []], ['user', []]]);
  for (const [role, grants] of Object.entries(read('roles.json', policy).roles)) {
    if (grants.apps.some(slug => !apps.some(app => app.slug === slug))) throw new Error(`Unknown application in roles.json for ${role}`);
    roles.set(role, grants.apps);
  }
  return { ...instance, apps, roles, clients, hosts };
}

export type Config = ReturnType<typeof loadConfig>;
