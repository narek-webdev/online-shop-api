import { CloseAccount } from './modules/identity/application/close-account.js';
import { PrismaAccountCloser } from './modules/identity/infrastructure/prisma-account-closer.js';
import { UpdateProfile } from './modules/identity/application/update-profile.js';
import type { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
import { GetCurrentUser } from './modules/identity/application/get-current-user.js';
import { IssueTokens } from './modules/identity/application/issue-tokens.js';
import { RegisterUser } from './modules/identity/application/register-user.js';
import { RevokeSession } from './modules/identity/application/revoke-session.js';
import { SessionController } from './modules/identity/http/session-controller.js';
import { UserController } from './modules/identity/http/user-controller.js';
import { ArgonPasswordHasher } from './modules/identity/infrastructure/argon-password-hasher.js';
import { OpaqueTokens } from './modules/identity/infrastructure/opaque-tokens.js';
import { PrismaSessionRepository } from './modules/identity/infrastructure/prisma-session-repository.js';
import { PrismaUserRepository } from './modules/identity/infrastructure/prisma-user-repository.js';

export function bootstrap(prisma: PrismaClient) {
  const users = new PrismaUserRepository(prisma);
  const sessions = new PrismaSessionRepository(prisma);
  const passwords = new ArgonPasswordHasher();
  const tokens = new OpaqueTokens();
  return createApp(
    new UserController(
      new RegisterUser(users, passwords),
      new GetCurrentUser(sessions, tokens),
      new UpdateProfile(users, tokens),
      new CloseAccount(new PrismaAccountCloser(prisma), tokens),
    ),
    new SessionController(
      new IssueTokens(users, passwords, sessions, tokens),
      new RevokeSession(sessions, tokens),
    ),
  );
}
