import { io } from 'socket.io-client';
import { useAuth } from '../stores/auth.js';

// A single shared Socket.IO connection for the whole app, keyed to the current
// access token. The token travels in the handshake auth (never a query string,
// so it stays out of server logs). Call ensureSocket() from the one component
// that owns call signalling; it reconnects automatically if the token rotates.

let socket = null;
let tokenInUse = null;

export function ensureSocket() {
  const { accessToken } = useAuth.getState();
  if (!accessToken) {
    closeSocket();
    return null;
  }
  if (socket && tokenInUse === accessToken) return socket;
  closeSocket();
  tokenInUse = accessToken;
  socket = io({ auth: { token: accessToken }, transports: ['websocket'] });
  return socket;
}

export function closeSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
    tokenInUse = null;
  }
}
