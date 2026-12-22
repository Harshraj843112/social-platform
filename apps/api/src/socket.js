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

    // WebRTC signalling relay for 1:1 calls. We only forward the SDP/ICE to the
    // named peer and stamp the authenticated sender id (never the client's), so a
    // signal cannot be spoofed to look like it came from someone else. The media
    // itself is peer-to-peer and never passes through us; this is relay only.
    const relaySignal = (event) => (payload) => {
      const toUserId = payload?.toUserId;
      if (typeof toUserId !== 'string' || !toUserId) return;
      io.to(`user:${toUserId}`).emit(event, {
        callId: payload?.callId ?? null,
        sdp: payload?.sdp,
        candidate: payload?.candidate,
        from: userId,
      });
    };
    socket.on('rtc:offer', relaySignal('rtc:offer'));
    socket.on('rtc:answer', relaySignal('rtc:answer'));
    socket.on('rtc:ice', relaySignal('rtc:ice'));

    socket.on('disconnect', () => {
      markOffline(userId);
      logger.info({ userId }, 'socket disconnected');
    });
  });

  setIo(io);
  return io;
}
