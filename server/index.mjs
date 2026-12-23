import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '..', 'dist');

const PORT = Number(process.env.PORT || 3001);
const rawCors = process.env.CORS_ORIGIN || '*';
const corsOrigin =
  rawCors === '*'
    ? '*'
    : rawCors
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

const app = express();
app.use(cors({ origin: corsOrigin }));
app.use(express.json());

// Basic in-memory presence map for quick inspection/health check
const rooms = new Map();

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'aerolette-war-room-sync',
    activeRooms: rooms.size,
    timestamp: new Date().toISOString(),
  });
});

// Serve the built frontend directly so ONE port/link handles both UI + multiplayer + WebRTC
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/socket.io') || req.path === '/health') {
      return next();
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST'],
  },
});

// Track active socket -> member so disconnecting automatically removes their avatar for everyone
const socketMembers = new Map();

io.on('connection', (socket) => {
  let joinedRoom = null;

  socket.on('room:join', ({ roomId }) => {
    if (!roomId || typeof roomId !== 'string') return;
    if (joinedRoom) socket.leave(joinedRoom);
    joinedRoom = roomId;
    socket.join(roomId);
    if (!rooms.has(roomId)) rooms.set(roomId, new Set());
    rooms.get(roomId).add(socket.id);
    console.log(`[war-room] ${socket.id} joined "${roomId}" (${rooms.get(roomId).size} online)`);
  });

  socket.on('room:event', ({ roomId, event }) => {
    if (!roomId || !event) return;
    if (event.type === 'member:upsert' && event.member?.id) {
      socketMembers.set(socket.id, { roomId, memberId: event.member.id });
    }
    socket.to(roomId).emit('room:event', event);
  });

  socket.on('disconnect', () => {
    const info = socketMembers.get(socket.id);
    if (info) {
      socketMembers.delete(socket.id);
      io.to(info.roomId).emit('room:event', { type: 'member:remove', id: info.memberId });
    }
    if (joinedRoom && rooms.has(joinedRoom)) {
      const set = rooms.get(joinedRoom);
      set.delete(socket.id);
      if (set.size === 0) rooms.delete(joinedRoom);
      console.log(`[war-room] ${socket.id} left "${joinedRoom}"`);
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Aerolette War Room listening on http://localhost:${PORT} (UI + Sync + WebRTC)`);
});
