import type { UserProfile } from '../domain/user.js';
import type { TokenCodec } from './issue-tokens.js';

export interface SessionReader {
  findProfile(accessHash: string, now: Date): Promise<UserProfile | null>;
}

export class GetCurrentUser {
  constructor(
    private readonly sessions: SessionReader,
    private readonly tokens: Pick<TokenCodec, 'digest'>,
  ) {}

  execute(accessToken: string) {
    return this.sessions.findProfile(this.tokens.digest(accessToken), new Date());
  }
}
