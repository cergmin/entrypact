import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

// RFC 9106's memory-constrained profile. Keep the work factor independent of stored input.
const derive = promisify(argon2);
const profile = { memory: 65536, passes: 3, parallelism: 4, tagLength: 32 };
const prefix = `$argon2id$v=19$m=${profile.memory},t=${profile.passes},p=${profile.parallelism}$`;
const encode = (buffer: Buffer) => buffer.toString('base64').replace(/=+$/, '');

function key(password: string, nonce: Buffer) {
  return derive('argon2id', { ...profile, message: password.normalize('NFC'), nonce });
}

export const passwordPolicy = {
  async hash(password: string) {
    const salt = randomBytes(16);
    return prefix + encode(salt) + '$' + encode(await key(password, salt));
  },
  async verify(input: { hash: string; password: string }) {
    const { hash: stored, password } = input;
    if (!stored.startsWith(prefix)) return false;
    const fields = stored.slice(prefix.length).split('$');
    if (fields.length !== 2 || fields[0]?.length !== 22 || fields[1]?.length !== 43) return false;
    const nonce = Buffer.from(fields[0], 'base64');
    const expected = Buffer.from(fields[1], 'base64');
    if (nonce.length !== 16 || expected.length !== profile.tagLength) return false;
    if (encode(nonce) !== fields[0] || encode(expected) !== fields[1]) return false;
    return timingSafeEqual(await key(password, nonce), expected);
  },
};
