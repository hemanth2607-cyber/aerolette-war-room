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

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self' https: wss: ws: http://localhost:* http://127.0.0.1:*",
  "frame-ancestors 'none'",
  "base-uri 'self'",
].join('; ');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(cors({ origin: corsOrigin }));
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
    'Content-Security-Policy': CSP,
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
  // Never serve index.html for missing SFX/static assets
  app.use('/sfx', (_req, res) => res.status(404).end());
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
// Only queue-hand lowering is editable on another peer; prevents teleporting/kicking others.
const SHARED_FIELDS = new Set(['handRaisedAt']);
const VALID_SFX = new Set(['clap', 'laugh', 'cricket', 'sadhorn']);
const MAX_CONNS_PER_IP = 20;
const SFX_COOLDOWN_MS = 1000;
const ipConns = new Map();

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyStr = (v, max = 80) => typeof v === 'string' && v.length > 0 && v.length <= max;
const isFiniteIn = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isVec2 = (v) => isObj(v) && isFiniteIn(v.x, -30, 30) && isFiniteIn(v.z, -30, 30);

const isBasicPlanner = (p) =>
  isObj(p) &&
  typeof p.agenda === 'string' &&
  p.agenda.length <= 400 &&
  Array.isArray(p.phases) &&
  p.phases.length <= 20 &&
  Array.isArray(p.pipeline) &&
  p.pipeline.length <= 300 &&
  Array.isArray(p.tasks) &&
  p.tasks.length <= 500 &&
  Array.isArray(p.decisions) &&
  p.decisions.length <= 500 &&
  isObj(p.outreachMath);

const isBasicDecision = (d) =>
  isObj(d) &&
  isNonEmptyStr(d.id, 80) &&
  typeof d.text === 'string' &&
  d.text.length <= 2000 &&
  isNonEmptyStr(d.authorName, 80) &&
  isNonEmptyStr(d.authorRole, 80) &&
  Number.isFinite(d.timestamp);

// Guard against undefined === undefined routing private data to unjoined sockets
const holderOf = (roomId, memberId) => {
  if (!isNonEmptyStr(memberId, 80)) return undefined;
  return [...(rooms.get(roomId) ?? [])]
    .map((id) => io.sockets.sockets.get(id))
    .find((s) => s && s.data.memberId === memberId);
};

// Use rightmost hop from X-Forwarded-For behind a single reverse proxy (e.g. Render)
function getClientIp(socket) {
  const xff = socket.handshake.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim().length > 0) {
    const hops = xff.split(',').map((s) => s.trim()).filter(Boolean);
    if (hops.length > 0) return hops[hops.length - 1];
  }
  return String(socket.handshake.address || 'unknown');
}

io.on('connection', (socket) => {
  const ip = getClientIp(socket);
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
        !isNonEmptyStr(id, 80) ||
        !isNonEmptyStr(m.name, 80) ||
        typeof m.role !== 'string' ||
        m.role.length > 80 ||
        !isVec2(m.position) ||
        !isVec2(m.targetPosition)
      ) {
        return;
      }
      // Prevent one socket from switching memberId repeatedly and flooding ghost avatars
      if (memberId && memberId !== id) {
        socket.emit('room:error', { code: 'identity_locked', message: 'Cannot change member ID mid-session.' });
        return;
      }
      const holder = holderOf(roomId, id);
      if (holder && holder !== socket && holder.data.key !== key) {
        socket.emit('room:error', { code: 'member_taken', message: 'That profile is already in the room.' });
        return;
      }
      socket.data.memberId = id;
    } else if (!memberId) {
      return;
    } else if (event.type === 'member:remove' && event.id !== memberId) {
      return;
    } else if (event.type === 'member:patch') {
      if (!isObj(event.patch) || !isNonEmptyStr(event.id, 80)) return;
      if (event.id !== memberId && !Object.keys(event.patch).every((k) => SHARED_FIELDS.has(k))) return;
    } else if (event.type === 'chat:add') {
      const m = event.message;
      if (!isObj(m) || typeof m.text !== 'string' || m.text.length > 2000) return;
      // Clients may only emit chat messages as themselves (no forged 'system' messages)
      if (m.senderId !== memberId) return;
    } else if (event.type === 'chat:react') {
      if (event.userId !== memberId || !isNonEmptyStr(event.messageId, 80) || !isNonEmptyStr(event.emoji, 16)) return;
    } else if (event.type === 'chat:pin') {
      if (!isNonEmptyStr(event.messageId, 80) || !isBasicDecision(event.decision)) return;
    } else if (event.type === 'typing') {
      if (event.userId !== memberId || typeof event.isTyping !== 'boolean') return;
    } else if (event.type === 'planner:replace') {
      if (!isBasicPlanner(event.planner)) return;
      // Authoritatively stamp server time so fast clocks/malicious clients cannot lock edits
      event.planner = { ...event.planner, updatedAt: now };
    } else if (event.type === 'sfx:play') {
      if (!VALID_SFX.has(event.sfx) || now - lastSfxAt < SFX_COOLDOWN_MS) return;
      lastSfxAt = now;
    }

    // Private messages go strictly to their validated target only.
    if (event.type === 'rtc:signal') {
      if (event.signal?.fromId !== memberId || !isNonEmptyStr(event.signal?.toId, 80)) return;
      holderOf(roomId, event.signal.toId)?.emit('room:event', event);
    } else if (event.type === 'state:snapshot') {
      if (!isNonEmptyStr(event.targetId, 80)) return;
      if (!Array.isArray(event.members) || !Array.isArray(event.messages) || !isBasicPlanner(event.planner)) return;
      event.planner = { ...event.planner, updatedAt: Math.min(Number(event.planner.updatedAt) || 0, now) };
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
