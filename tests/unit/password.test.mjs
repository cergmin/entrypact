import { expect, test } from '@jest/globals';
import { passwordPolicy } from '@backend/password';

const password = 'Example with café and a space ';
const hash = await passwordPolicy.hash(password);

test('uses the pinned Argon2id profile with independent 128-bit salts', async () => {
  const other = await passwordPolicy.hash(password);
  expect(hash).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=4\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/);
  expect(hash.split('$')[4]).not.toBe(other.split('$')[4]);
});

test('accepts NFC equivalents but preserves whitespace and case', async () => {
  expect(await passwordPolicy.verify({ hash, password: password.normalize('NFD') })).toBe(true);
  for (const wrong of [password.trim(), password.toUpperCase(), '']) {
    expect(await passwordPolicy.verify({ hash, password: wrong })).toBe(false);
  }
});

test.each([
  '',
  hash + '$junk',
  hash.slice(0, -1),
  hash.replace('65536', '65535'),
  hash.replace('argon2id', 'argon2i'),
  hash.slice(0, -1) + '!',
  hash.replace('v=19', 'v=16'),
])('rejects malformed or unsupported record %#', async (invalid) => {
  expect(await passwordPolicy.verify({ hash: invalid, password })).toBe(false);
});
