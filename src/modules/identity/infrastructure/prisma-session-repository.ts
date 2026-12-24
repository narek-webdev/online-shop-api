import type { PrismaClient } from '@prisma/client';
import type { SessionReader } from '../application/get-current-user.js';
import type { SessionWriter } from '../application/issue-tokens.js';
import type { SessionRevoker } from '../application/revoke-session.js';
import { InvalidGrant, type SessionTokens } from '../domain/session.js';

function activeAccess(accessHash: string, now: Date) {
  return { accessHash, accessExpiresAt: { gt: now }, user: { deletedAt: null } };
}

export class PrismaSessionRepository implements SessionWriter, SessionReader, SessionRevoker {
  constructor(private readonly prisma: PrismaClient) {}

  async create(userId: string, tokens: SessionTokens) {
    // Password verification may have overlapped with account closure.
    await this.prisma.$transaction(async tx => {
      const [active] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM users WHERE id = ${userId}::uuid AND deleted_at IS NULL FOR KEY SHARE
      `;
      if (!active) throw new InvalidGrant();
      await tx.authSession.create({ data: { userId, ...tokens } });
    });
  }

  async rotate(refreshHash: string, now: Date, tokens: SessionTokens) {
    // Matching and replacing the old hash in one update makes refresh single-use.
    const result = await this.prisma.authSession.updateMany({
      where: { refreshHash, refreshExpiresAt: { gt: now }, user: { deletedAt: null } },
      data: tokens,
    });
    return result.count === 1;
  }

  async findProfile(accessHash: string, now: Date) {
    const session = await this.prisma.authSession.findFirst({
      where: activeAccess(accessHash, now),
      select: { user: { select: {
        id: true, name: true, surname: true, email: true, createdAt: true, updatedAt: true,
      } } },
    });
    return session?.user ?? null;
  }

  async revoke(accessHash: string, now: Date) {
    const result = await this.prisma.authSession.deleteMany({ where: activeAccess(accessHash, now) });
    return result.count === 1;
  }
}
