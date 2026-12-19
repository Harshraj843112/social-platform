import { createApp } from './app.js';
import { env } from './lib/env.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { setupSocket } from './socket.js';

const app = createApp();
const server = app.listen(env.PORT, () => {
  logger.info(`Backend running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});
setupSocket(server); // Socket.IO signalling on the same HTTP server

/** Graceful shutdown: stop accepting connections, then disconnect Prisma. */
function shutdown(signal) {
  logger.info(`${signal} received, shutting down...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref(); // force-exit if close hangs
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
