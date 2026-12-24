import 'dotenv/config';
import { fork, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createConnection } from 'node:net';

const host = '127.0.0.1';
const children = new Set();
let database;
let stopping = false;

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) {
    if (child !== database) child.kill('SIGTERM');
  }
  stopDatabaseIfIdle();
}

function stopDatabaseIfIdle() {
  if (children.size === 1 && children.has(database)) database.kill('SIGTERM');
}

process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());

function supervise(child, name) {
  children.add(child);
  child.once('error', error => {
    console.error(error.message);
    stop(1);
  });
  child.once('close', () => {
    children.delete(child);
    if (stopping) {
      stopDatabaseIfIdle();
    } else {
      console.error(name + ' stopped unexpectedly.');
      stop(1);
    }
  });
  return child;
}

async function listening(port) {
  const socket = createConnection({ host, port });
  try {
    await once(socket, 'connect');
    return true;
  } catch (error) {
    if (error.code === 'ECONNREFUSED') return false;
    throw error;
  } finally {
    socket.destroy();
  }
}

async function start() {
  const url = process.env.DATABASE_URL && new URL(process.env.DATABASE_URL);
  const local = !url || (url.host === host + ':55432' && url.pathname === '/postgres');
  const studioRunning = await listening(5555);
  if (studioRunning) {
    const response = await fetch('http://127.0.0.1:5555/', { signal: AbortSignal.timeout(2000) });
    if (!(await response.text()).includes('<title>Prisma Studio</title>')) {
      throw new Error('Port 5555 is already in use.');
    }
    console.log('Prisma Studio is already running at http://127.0.0.1:5555/ — check its database.');
  }

  if (local && !(await listening(55432))) {
    if (stopping) return;
    // Isolate PostgreSQL from terminal signals so its helper handles shutdown.
    database = supervise(fork('scripts/local-db.mjs', { detached: true }), 'PostgreSQL');
    await Promise.race([once(database, 'message'), once(database, 'exit')]);
    if (database.exitCode !== null || database.signalCode !== null) return;
  } else if (local) {
    console.log('Using PostgreSQL already running on port 55432.');
  }

  if (stopping) return;
  if (!studioRunning) {
    supervise(spawn('prisma', ['studio', '--hostname', host, '--port', '5555'],
      { stdio: 'inherit', detached: true }), 'Prisma Studio');
  }
  supervise(spawn('tsx', ['watch', 'src/server.ts'], { stdio: 'inherit', detached: true }), 'API watcher');
}

start().catch(error => {
  console.error(error.message);
  stop(1);
});
