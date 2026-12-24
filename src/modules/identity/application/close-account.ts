import type { UserProfile } from '../domain/user.js';
import type { TokenCodec } from './issue-tokens.js';

export type ClosureResult = 'closed' | 'unauthorized' | 'stale' | 'active-shop' | 'outstanding-order';

export interface AccountCloser {
  // Check the session, profile and commerce constraints and revoke all sessions atomically.
  closeIfCurrent(current: UserProfile, accessHash: string): Promise<ClosureResult>;
}

export class CloseAccount {
  constructor(
    private readonly accounts: AccountCloser,
    private readonly tokens: Pick<TokenCodec, 'digest'>,
  ) {}

  execute(current: UserProfile, accessToken: string) {
    return this.accounts.closeIfCurrent(current, this.tokens.digest(accessToken));
  }
}
