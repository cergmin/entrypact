import { Buffer } from 'node:buffer';
import { createHash, timingSafeEqual } from 'node:crypto';

export const digest = (value: string) => createHash('sha256').update(value).digest('base64url');
export const matches = (value: string, secret?: string) => !!secret && secret.length >= 32
  && timingSafeEqual(Buffer.from(digest(value)), Buffer.from(digest(secret)));
