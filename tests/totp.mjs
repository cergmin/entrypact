import { Buffer } from 'node:buffer';
import { createHmac } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

// Avoid computing the previous interval just as it leaves the accepted window.
export async function previousTotp(key) {
  const remaining = 30000 - Date.now() % 30000;
  if (remaining < 1500) await delay(remaining + 10);
  return totp(key, -1);
}

// Independent authenticator for the default six-digit Better Auth profile.
export function totp(key, offset = 0) {
  const bits = Array.from(key, ch => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(ch).toString(2).padStart(5, '0')).join('');
  const bytes = Buffer.from(bits.match(/.{8}/g).map(byte => Number.parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + offset));
  const mac = createHmac('sha1', bytes).update(counter).digest();
  return String((mac.readUInt32BE(mac.at(-1) & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
}
