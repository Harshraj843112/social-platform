import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

export const healthRouter = Router();

/** Liveness: the process is up. Does not touch the DB. */
healthRouter.get('/', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

/** Readiness: can we serve traffic (is the DB reachable)? */
healthRouter.get('/ready', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ready', db: 'up' });
  } catch {
    res.status(503).json({ status: 'not-ready', db: 'down' });
  }
});
