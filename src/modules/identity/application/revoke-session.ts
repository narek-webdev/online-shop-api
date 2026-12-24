import type { TokenCodec } from './issue-tokens.js';

export interface SessionRevoker {
  revoke(accessHash: string, now: Date): Promise<boolean>;
}

export class RevokeSession {
  constructor(
    private readonly sessions: SessionRevoker,
    private readonly tokens: Pick<TokenCodec, 'digest'>,
  ) {}

  execute(accessToken: string) {
    return this.sessions.revoke(this.tokens.digest(accessToken), new Date());
  }
}
