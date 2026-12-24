import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import 'dotenv/config';
import EmbeddedPostgres from 'embedded-postgres';

const port = 55432;
const databaseDir = resolve('.local/postgres');
const url = process.env.DATABASE_URL ??
  `postgresql://shop:${randomBytes(24).toString('hex')}@127.0.0.1:${port}/postgres`;
const config = new URL(url);
if (config.host !== '127.0.0.1:55432' || config.pathname !== '/postgres' ||
    config.username !== 'shop' || !config.password) {
  throw new Error('External DATABASE_URL configured. Start your own database instead.');
}
if (!existsSync('.env')) {
  writeFileSync('.env', 'DATABASE_URL=' + url + '\nPORT=3000\n', { flag: 'wx', mode: 0o600 });
}
mkdirSync('.local', { recursive: true, mode: 0o700 });
const db = new EmbeddedPostgres({
  databaseDir, port, user: config.username, password: config.password,
  authMethod: 'scram-sha-256', persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  postgresFlags: ['-h', '127.0.0.1', '-k', databaseDir],
});
if (!existsSync(resolve(databaseDir, 'PG_VERSION'))) await db.initialise();
await db.start();
console.log('Local PostgreSQL ready on 127.0.0.1:' + port);
process.send?.('ready');
