import { env } from './config/env.js';
import { createPrismaClient } from './infrastructure/prisma/client.js';
import { bootstrap } from './bootstrap.js';

const prisma = createPrismaClient(env.DATABASE_URL);
try {
  await prisma.$connect();
  await prisma.user.findFirst({ select: { id: true } });
  const server = bootstrap(prisma).listen(env.PORT, '127.0.0.1', () => {
    console.log('Swagger UI: http://127.0.0.1:' + env.PORT + '/');
  });
  server.once('error', async (error) => {
    console.error(error.message);
    process.exitCode = 1;
    await prisma.$disconnect();
  });
  function stop() {
    server.close(() => void prisma.$disconnect());
  }
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
} catch {
  console.error('Startup failed. Check DATABASE_URL, PostgreSQL and npm run db:deploy.');
  await prisma.$disconnect();
  process.exitCode = 1;
}
