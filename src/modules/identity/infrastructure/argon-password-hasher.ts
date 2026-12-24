import { argon2id, hash, verify } from 'argon2';
import type { PasswordHasher } from '../application/register-user.js';
import type { PasswordVerifier } from '../application/issue-tokens.js';

export class ArgonPasswordHasher implements PasswordHasher, PasswordVerifier {
  // Keep the same verification cost when the account does not exist.
  private readonly fallback = this.hash('unused verification placeholder');

  hash(password: string) {
    return hash(password, { type: argon2id });
  }

  async verify(passwordHash: string | undefined, password: string) {
    const valid = await verify(passwordHash ?? await this.fallback, password);
    return passwordHash !== undefined && valid;
  }
}
