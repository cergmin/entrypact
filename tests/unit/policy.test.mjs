import { test, expect } from '@jest/globals';
import { isOneOf } from '@common/is-one-of';
import { matches, digest } from '@backend/secrets';

test('strict membership never coerces identifiers', () => {
  for (const value of ['Admin', ' admin', ['admin'], null, 0, '__proto__']) {
    expect(isOneOf(['admin', 'user'], value)).toBe(false);
  }
  expect(isOneOf(['admin', 'user'], 'user')).toBe(true);
});

test('SHA-256 uses unpadded base64url', () => {
  expect(digest('abc')).toBe('ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0');
});

test('only an exact configured secret grants trust', () => {
  const secret = 'a'.repeat(32);
  expect(matches(secret, secret)).toBe(true);
  expect(matches(secret)).toBe(false);
  expect(matches('', '')).toBe(false);
  expect(matches(secret.slice(1), secret.slice(1))).toBe(false);
  expect(matches(secret + ' ', secret)).toBe(false);
  expect(matches(secret.toUpperCase(), secret)).toBe(false);
});
