import { Prisma, type PrismaClient } from '@prisma/client';
import type { UserWriter } from '../application/register-user.js';
import { RegistrationConflict } from '../domain/user.js';

export class PrismaUserRepository implements UserWriter {
  constructor(private readonly prisma: PrismaClient) {}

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
