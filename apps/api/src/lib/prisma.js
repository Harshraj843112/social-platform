import { PrismaClient } from '@prisma/client';
import { isProd } from './env.js';

// One Prisma client per process. `node --watch` reloads modules on change, so we
// stash the client on globalThis in dev to avoid opening a new pool each reload.
const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__prisma ??
  new PrismaClient({
    log: ['warn', 'error'],
  });

if (!isProd) globalForPrisma.__prisma = prisma;
