import { expect, jest, test } from '@jest/globals';
import { browserSecurity } from '@backend/browser-security';

const security = browserSecurity('s'.repeat(32), 'https://auth.example.org');
const pair = header => header.split(';')[0];

test('the encrypted security cookie rotates its ciphertext without extending the original deadline', () => {
  jest.useFakeTimers();
  try {
    const first = security.issue();
    expect(first).toMatch(/^__Host-entrypact\.security=[\w-]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=7776000; Secure$/);
    const browser = security.read(pair(first));
    expect(first).not.toContain(browser.id);
    expect(security.read(pair(security.issue())).id).not.toBe(browser.id);
    jest.advanceTimersByTime(60000);
    const next = browser.renew();
    expect(next).toContain('Max-Age=7775940;');
    expect(pair(next)).not.toBe(pair(first));
    expect(pair(next)).not.toBe(pair(browser.renew()));
    expect(security.read(pair(next)).id).toBe(browser.id);
    expect(security.read(pair(next)).issuedAt).toBe(browser.issuedAt);
    jest.advanceTimersByTime(7775940000);
    expect(security.read(pair(next))).toBeNull();
    expect(security.read(pair(browser.renew())).id).not.toBe(browser.id);
  }
  finally {
    jest.useRealTimers();
  }
});

test('missing, altered, duplicate and foreign security cookies cannot set an identifier', () => {
  const valid = pair(security.issue());
  const [name, value] = valid.split('=');
  const tampered = name + '=' + (value[0] === 'A' ? 'B' : 'A') + value.slice(1);
  for (const header of [undefined, '', name + '=plaintext', valid + '!', valid + '; ' + valid, tampered, valid.slice(0, -1)]) {
    expect(security.read(header)).toBeNull();
  }
  expect(browserSecurity('s'.repeat(32), 'https://other.example.org').read(valid)).toBeNull();
  expect(browserSecurity('t'.repeat(32), 'https://auth.example.org').read(valid)).toBeNull();
});
