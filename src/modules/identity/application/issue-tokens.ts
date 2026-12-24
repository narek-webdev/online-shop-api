import { accessLifetime, refreshLifetime, InvalidGrant, type SessionTokens } from '../domain/session.js';

export interface CredentialsReader {
  findCredentials(email: string): Promise<{ id: string; passwordHash: string } | null>;
}

export interface PasswordVerifier {
  verify(hash: string | undefined, password: string): Promise<boolean>;
}

export interface TokenCodec {
  generate(): string;
  digest(token: string): string;
}

export interface SessionWriter {
  create(userId: string, tokens: SessionTokens): Promise<void>;
  rotate(refreshHash: string, now: Date, tokens: SessionTokens): Promise<boolean>;
}

type Grant = { email: string; password: string } | { refreshToken: string };

export class IssueTokens {
  constructor(
    private readonly users: CredentialsReader,
    private readonly passwords: PasswordVerifier,
    private readonly sessions: SessionWriter,
    private readonly tokens: TokenCodec,
  ) {}

  async execute(grant: Grant) {
    const source = 'email' in grant
      ? { userId: await this.authenticate(grant) }
      : { refreshHash: this.tokens.digest(grant.refreshToken) };
    const accessToken = this.tokens.generate();
    const refreshToken = this.tokens.generate();
    const now = new Date();
    const session = {
      accessHash: this.tokens.digest(accessToken),
      refreshHash: this.tokens.digest(refreshToken),
      accessExpiresAt: new Date(now.getTime() + accessLifetime * 1000),
      refreshExpiresAt: new Date(now.getTime() + refreshLifetime * 1000),
    };

    if (source.refreshHash !== undefined) {
      const rotated = await this.sessions.rotate(source.refreshHash, now, session);
      if (!rotated) throw new InvalidGrant();
    } else {
      await this.sessions.create(source.userId, session);
    }

    return { accessToken, refreshToken, expiresIn: accessLifetime, refreshExpiresIn: refreshLifetime };
  }

  private async authenticate({ email, password }: { email: string; password: string }) {
    const user = await this.users.findCredentials(email.trim().toLowerCase());
    const valid = await this.passwords.verify(user?.passwordHash, password);
    if (!user || !valid) throw new InvalidGrant();
    return user.id;
  }
}
