import { PrismaClient } from '@prisma/client';

export function createPrismaClient(url: string) {
  return new PrismaClient({ datasourceUrl: url });
}
