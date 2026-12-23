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
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
  });
  next();
});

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
  maxHttpBufferSize: 512 * 1024,
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST'],
  },
});

// Each socket is bound to one room and one member id. Room codes are the only access
// control: anyone who has the code is trusted with that room's planner and chat.
const ROOM_RE = /^awr-[A-Z0-9]{12}$/;
const TYPES = new Set([
  'member:upsert', 'member:patch', 'member:remove', 'stage:set', 'chat:add', 'chat:react',
  'chat:pin', 'typing', 'planner:replace', 'state:request', 'state:snapshot', 'sfx:play', 'rtc:signal',
]);
// The only fields one member may change on another (stage queue controls).
const SHARED_FIELDS = new Set(['handRaisedAt', 'onStage', 'chairId', 'targetPosition', 'rotation']);
const VALID_SFX = new Set(['clap', 'laugh', 'cricket', 'sadhorn']);
const MAX_CONNS_PER_IP = 20;
const SFX_COOLDOWN_MS = 1000;
const ipConns = new Map();
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isVec2 = (v) => isObj(v) && Number.isFinite(v.x) && Number.isFinite(v.z);
const holderOf = (roomId, memberId) =>
  [...(rooms.get(roomId) ?? [])]
    .map((id) => io.sockets.sockets.get(id))
    .find((s) => s && s.data.memberId === memberId);

io.on('connection', (socket) => {
  const ip =
    String(socket.handshake.headers['x-forwarded-for'] || socket.handshake.address || 'unknown')
      .split(',')[0]
      .trim();
  const currentIpCount = ipConns.get(ip) ?? 0;
  if (currentIpCount >= MAX_CONNS_PER_IP) {
    socket.disconnect(true);
    return;
  }
  ipConns.set(ip, currentIpCount + 1);

  let windowStart = Date.now();
  let count = 0;
  let lastSfxAt = 0;

  const leave = () => {
    const { roomId, memberId } = socket.data;
    if (!roomId) return;
    socket.leave(roomId);
    const set = rooms.get(roomId);
    set?.delete(socket.id);
    if (set && set.size === 0) rooms.delete(roomId);
    if (memberId && !holderOf(roomId, memberId)) {
      io.to(roomId).emit('room:event', { type: 'member:remove', id: memberId });
    }
    socket.data = {};
  };

  socket.on('room:join', (msg) => {
    const roomId = msg?.roomId;
    if (typeof roomId !== 'string' || !ROOM_RE.test(roomId)) return;
    leave();
    socket.data = { roomId, key: String(msg.clientKey ?? socket.id).slice(0, 64) };
    socket.join(roomId);
    if (!rooms.has(roomId)) rooms.set(roomId, new Set());
    rooms.get(roomId).add(socket.id);
  });

  socket.on('room:event', (msg) => {
    const now = Date.now();
    if (now - windowStart > 1000) { windowStart = now; count = 0; }
    if (++count > 200) return;

    const { roomId, memberId, key } = socket.data;
    const event = msg?.event;
    // Relay only into the room this socket joined, never one named by the sender.
    if (!roomId || !isObj(event) || !TYPES.has(event.type)) return;

    if (event.type === 'member:upsert') {
      const m = event.member;
      const id = m?.id;
      if (
        typeof id !== 'string' ||
        id.length === 0 ||
        id.length > 80 ||
        typeof m.name !== 'string' ||
        typeof m.role !== 'string' ||
        !isVec2(m.position) ||
        !isVec2(m.targetPosition)
      ) {
        return;
      }
      const holder = holderOf(roomId, id);
      if (holder && holder !== socket && holder.data.key !== key) return;
      socket.data.memberId = id;
    } else if (!memberId) {
      return;
    } else if (event.type === 'member:remove' && event.id !== memberId) {
      return;
    } else if (event.type === 'member:patch') {
      if (!isObj(event.patch)) return;
      if (event.id !== memberId && !Object.keys(event.patch).every((k) => SHARED_FIELDS.has(k))) return;
    } else if (event.type === 'chat:add') {
      const m = event.message;
      if (!isObj(m) || typeof m.text !== 'string' || m.text.length > 2000) return;
      if (m.senderId !== memberId && m.senderId !== 'system') return;
    } else if (event.type === 'chat:react' && event.userId !== memberId) {
      return;
    } else if (event.type === 'sfx:play') {
      if (!VALID_SFX.has(event.sfx) || now - lastSfxAt < SFX_COOLDOWN_MS) return;
      lastSfxAt = now;
    }

    // Private messages go to their target only.
    if (event.type === 'rtc:signal') {
      if (event.signal?.fromId !== memberId) return;
      holderOf(roomId, event.signal.toId)?.emit('room:event', event);
    } else if (event.type === 'state:snapshot') {
      holderOf(roomId, event.targetId)?.emit('room:event', event);
    } else {
      socket.to(roomId).emit('room:event', event);
    }
  });

  socket.on('disconnect', () => {
    const nextCount = (ipConns.get(ip) ?? 1) - 1;
    if (nextCount <= 0) ipConns.delete(ip);
    else ipConns.set(ip, nextCount);
    leave();
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Aerolette War Room listening on http://localhost:${PORT} (UI + Sync + WebRTC)`);
});
