import type { CredentialsReader } from '../application/issue-tokens.js';
import { Prisma, type PrismaClient } from '@prisma/client';
import type { UserWriter } from '../application/register-user.js';
import type { ProfileChanges, ProfileWriter } from '../application/update-profile.js';
import { EmailConflict, RegistrationConflict, type UserProfile } from '../domain/user.js';

export class PrismaUserRepository implements UserWriter, CredentialsReader, ProfileWriter {
  constructor(private readonly prisma: PrismaClient) {}

  async findCredentials(email: string) {
    // Match the partial unique index on lower(email) for active accounts.
    const [user] = await this.prisma.$queryRaw<{ id: string; passwordHash: string }[]>`
      SELECT id, password_hash AS "passwordHash" FROM users
      WHERE lower(email) = ${email} AND deleted_at IS NULL
    `;
    return user ?? null;
  }

  async updateIfCurrent(current: UserProfile, changes: ProfileChanges, accessHash: string, now: Date) {
    // PostgreSQL stores microseconds while the JSON representation has millisecond precision.
    const nextMillisecond = new Date(current.updatedAt.getTime() + 1);
    try {
      const [updated] = await this.prisma.user.updateManyAndReturn({
        where: {
          id: current.id, deletedAt: null,
          name: current.name, surname: current.surname, email: current.email,
          updatedAt: { gte: current.updatedAt, lt: nextMillisecond },
          sessions: { some: { accessHash, accessExpiresAt: { gt: now } } },
        },
        data: changes,
        select: {
          id: true, email: true, name: true, surname: true, createdAt: true, updatedAt: true,
        },
      });
      return updated ?? null;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new EmailConflict();
      }
      throw error;
    }
  }

  async createWithCart(input: Parameters<UserWriter['createWithCart']>[0]) {
    try {
      // Prisma's nested write commits both rows or rolls both back.
      return await this.prisma.user.create({
        data: { ...input, cart: { create: {} } },
        select: {
          id: true, email: true, name: true, surname: true, createdAt: true, updatedAt: true,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new RegistrationConflict();
      }
      throw error;
    }
  }
}
