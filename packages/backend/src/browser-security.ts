import { Buffer } from 'node:buffer';
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

// Count from first issuance. Rotation never extends the original lifetime.
const lifetime = 90 * 24 * 60 * 60;
const nonceSize = 12;
const tagSize = 16;
const idSize = 16;
const timestampSize = 8;

export function browserSecurity(secret: string, origin: string) {
  const secure = origin.startsWith('https:');
  const name = (secure ? '__Host-' : '') + 'entrypact.security';
  const context = Buffer.from(origin + '/' + name);
  const key = Buffer.from(hkdfSync('sha256', secret, context, 'browser-security-v1', 32));

  function cookie(value: string, seconds: number) {
    return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure ? '; Secure' : ''}`;
  }

  function seal(payload: Buffer, seconds: number) {
    const nonce = randomBytes(nonceSize);
    const cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: tagSize });
    cipher.setAAD(context);
    const encrypted = Buffer.concat([nonce, cipher.update(payload), cipher.final(), cipher.getAuthTag()]);
    return cookie(encrypted.toString('base64url'), seconds);
  }

  function issue() {
    const payload = Buffer.alloc(idSize + timestampSize);
    randomBytes(idSize).copy(payload);
    payload.writeBigUInt64BE(BigInt(Date.now()), idSize);
    return seal(payload, lifetime);
  }

  function read(header = '') {
    const pairs = header.split(/; */).filter(pair => pair.startsWith(name + '='));
    if (pairs.length !== 1) return null;
    const value = pairs[0]!.slice(name.length + 1);
    const packed = Buffer.from(value, 'base64url');
    if (packed.length !== nonceSize + idSize + timestampSize + tagSize || packed.toString('base64url') !== value) return null;
    try {
      const decipher = createDecipheriv('aes-256-gcm', key, packed.subarray(0, nonceSize), { authTagLength: tagSize });
      decipher.setAAD(context);
      decipher.setAuthTag(packed.subarray(-tagSize));
      const payload = Buffer.concat([decipher.update(packed.subarray(nonceSize, -tagSize)), decipher.final()]);
      const issuedAt = Number(payload.readBigUInt64BE(idSize));
      const expires = issuedAt + lifetime * 1000;
      if (issuedAt > Date.now() || expires <= Date.now()) return null;
      return {
        issuedAt,
        id: payload.subarray(0, idSize).toString('base64url'),
        renew() {
          const remaining = Math.ceil((expires - Date.now()) / 1000);
          return remaining > 0 ? seal(payload, remaining) : issue();
        },
      };
    }
    catch {
      return null;
    }
  }

  return { origin, issue, read };
}
