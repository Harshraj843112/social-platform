import { Server } from 'socket.io';
import { verifyAccessToken } from './lib/tokens.js';
import { env } from './lib/env.js';
import { logger } from './lib/logger.js';
import { setIo, markOnline, markOffline } from './lib/realtime.js';

// Socket.IO signalling server. Attached to the same HTTP server as the REST API.
// Auth mirrors requireAuth exactly: the client passes its access token in the
// handshake (auth.token), we verify the HMAC + expiry (no DB), and the socket
// joins a personal room `user:<id>` so the call controller can push events to a
// specific participant. Call ACTIONS stay on REST (one authority); sockets are
// server→client signalling only.
export function setupSocket(server) {
  const io = new Server(server, {
    cors: { origin: env.CORS_ORIGIN, credentials: true },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    const payload = verifyAccessToken(token, process.env.ACCESS_TOKEN_SECRET);
    if (!payload || !payload.id) {
      next(new Error('UNAUTHENTICATED'));
      return;
    }
    socket.data.userId = payload.id;
    next();
  });

  io.on('connection', (socket) => {
    const { userId } = socket.data;
    socket.join(`user:${userId}`);
    markOnline(userId);
    logger.info({ userId }, 'socket connected');

    // Ephemeral typing indicator: relayed only, never stored. We forward the
    // sender's own id (from the authenticated socket, never the client payload)
    // so the recipient cannot be spoofed into thinking someone else is typing.
    socket.on('chat:typing', (payload) => {
      const toUserId = payload?.toUserId;
      if (typeof toUserId !== 'string' || !toUserId) return;
      io.to(`user:${toUserId}`).emit('chat:typing', {
        conversationId: payload?.conversationId ?? null,
        from: userId,
      });
    });

    socket.on('disconnect', () => {
      markOffline(userId);
      logger.info({ userId }, 'socket disconnected');
    });
  });

  setIo(io);
  return io;
}
