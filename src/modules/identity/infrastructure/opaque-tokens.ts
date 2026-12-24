import { createHash, randomBytes } from 'node:crypto';
import type { TokenCodec } from '../application/issue-tokens.js';

export class OpaqueTokens implements TokenCodec {
  generate() {
    return randomBytes(32).toString('base64url');
  }

  digest(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
}
