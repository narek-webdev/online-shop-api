import type { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
import { RegisterUser } from './modules/identity/application/register-user.js';
import { UserController } from './modules/identity/http/user-controller.js';
import { ArgonPasswordHasher } from './modules/identity/infrastructure/argon-password-hasher.js';
import { PrismaUserRepository } from './modules/identity/infrastructure/prisma-user-repository.js';

export function bootstrap(prisma: PrismaClient) {
  const users = new PrismaUserRepository(prisma);
  const register = new RegisterUser(users, new ArgonPasswordHasher());
  return createApp(new UserController(register));
}
