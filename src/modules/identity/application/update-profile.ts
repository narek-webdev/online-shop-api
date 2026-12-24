import type { UserProfile } from '../domain/user.js';
import type { TokenCodec } from './issue-tokens.js';

export type ProfileChanges = Partial<Pick<UserProfile, 'name' | 'surname' | 'email'>>;

export interface ProfileWriter {
  updateIfCurrent(
    current: UserProfile, changes: ProfileChanges, accessHash: string, now: Date,
  ): Promise<UserProfile | null>;
}

export class UpdateProfile {
  constructor(
    private readonly users: ProfileWriter,
    private readonly tokens: Pick<TokenCodec, 'digest'>,
  ) {}

  execute(current: UserProfile, changes: ProfileChanges, accessToken: string) {
    const normalized: ProfileChanges = {};
    if (changes.name !== undefined) normalized.name = changes.name.trim();
    if (changes.surname !== undefined) normalized.surname = changes.surname.trim();
    if (changes.email !== undefined) normalized.email = changes.email.trim().toLowerCase();
    return this.users.updateIfCurrent(current, normalized, this.tokens.digest(accessToken), new Date());
  }
}
