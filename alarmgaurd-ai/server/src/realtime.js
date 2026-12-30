/**
 * Real-time layer (Socket.IO).
 * The server never pushes medical data over the socket. It only says WHICH resource
 * changed; each client then re-reads it through the normal, permission-checked API.
 */
import { Server } from 'socket.io';
import { verifyToken } from './auth.js';

let io = null;

export function attachRealtime(httpServer, corsOptions) {
  io = new Server(httpServer, { cors: corsOptions });
  io.use((socket, next) => {
    const user = verifyToken(socket.handshake.auth?.token);
    if (!user) return next(new Error('Not signed in'));
    socket.data.userId = user.id;
    socket.join(`user:${user.id}`);
    if (user.role !== 'patient') socket.join('staff');
    next();
  });
  return io;
}

/** Tell the care team, and optionally specific users, that resources changed. */
export function sync(resources, { users = [], staff = true } = {}) {
  if (!io) return;
  const rooms = [...(staff ? ['staff'] : []), ...users.filter(Boolean).map((u) => `user:${u}`)];
  if (rooms.length) io.to(rooms).emit('sync', { resources: [].concat(resources) });
}

export function emitTo(userId, event, payload) {
  io?.to(`user:${userId}`).emit(event, payload);
}

export function dropUser(userId) {
  io?.in(`user:${userId}`).disconnectSockets(true);
}
