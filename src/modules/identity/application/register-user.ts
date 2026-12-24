import type { UserProfile } from '../domain/user.js';

export type Registration = Pick<UserProfile, 'name' | 'surname' | 'email'> & {
  password: string;
};

export interface UserWriter {
  createWithCart(input: Omit<Registration, 'password'> & { passwordHash: string }): Promise<UserProfile>;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
}

export class RegisterUser {
  constructor(private readonly users: UserWriter, private readonly hasher: PasswordHasher) {}

  async execute({ name, surname, email, password }: Registration): Promise<UserProfile> {
    return this.users.createWithCart({
      name: name.trim(),
      surname: surname.trim(),
      email: email.trim().toLowerCase(),
      passwordHash: await this.hasher.hash(password),
    });
  }
}
