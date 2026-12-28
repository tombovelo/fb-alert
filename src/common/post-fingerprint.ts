import { createHash } from 'node:crypto';

export function postContentFingerprint(rawContent: string): string {
  const normalized = rawContent.toLowerCase().replace(/\s+/g, ' ').trim();
  return createHash('sha256').update(normalized).digest('hex');
}
