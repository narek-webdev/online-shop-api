import { argon2id, hash } from 'argon2';
import type { PasswordHasher } from '../application/register-user.js';

export class ArgonPasswordHasher implements PasswordHasher {
  hash(password: string) {
    return hash(password, { type: argon2id });
  }
}
