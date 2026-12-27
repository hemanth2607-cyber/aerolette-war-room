import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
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
app.use(express.json({ limit: '16kb' }));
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

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_RE = /^awr-[A-Z0-9]{12}$/;

function generateFormattedCode() {
  const bytes = crypto.randomBytes(12);
  let raw = '';
  for (let i = 0; i < 12; i++) {
    raw += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

function normalizeCode(input) {
  return String(input || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
}

// Authoritative in-memory meeting registry:
// A meeting code ONLY exists if a host created it and has not disbanded it.
const rooms = new Map(); // roomId -> Set<socketId>
const activeMeetings = new Map(); // roomId -> { roomId, code, name, passwordRecord, hostClientKey, hostMemberId, createdAt }

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return { salt, hash };
}

function matchesPassword(password, record) {
  if (!record?.salt || !record?.hash) return true;
  try {
    const attempt = crypto.scryptSync(String(password ?? ''), record.salt, 32);
    const stored = Buffer.from(record.hash, 'hex');
    return attempt.length === stored.length && crypto.timingSafeEqual(attempt, stored);
  } catch {
    return false;
  }
}

function cleanRoomName(name) {
  return typeof name === 'string' ? name.trim().replace(/\s+/g, ' ').slice(0, 40) : '';
}

function cleanAgenda(agenda) {
  return typeof agenda === 'string' ? agenda.trim().replace(/\s+/g, ' ').slice(0, 200) : '';
}

function cleanPassword(password) {
  return typeof password === 'string' ? password.slice(0, 64) : '';
}

function ensureUniqueMeeting(clientKey, name, password, agenda) {
  let code = generateFormattedCode();
  let roomId = `awr-${normalizeCode(code)}`;
  while (activeMeetings.has(roomId)) {
    code = generateFormattedCode();
    roomId = `awr-${normalizeCode(code)}`;
  }
  const rawPassword = cleanPassword(password);
  const meeting = {
    roomId,
    code,
    name: cleanRoomName(name) || 'Aerolette War Room',
    agenda: cleanAgenda(agenda),
    passwordRecord: rawPassword ? hashPassword(rawPassword) : null,
    hostClientKey: String(clientKey || '').slice(0, 64),
    hostMemberId: null,
    createdAt: Date.now(),
  };
  activeMeetings.set(roomId, meeting);
  return meeting;
}

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'aerolette-war-room-sync',
    activeRooms: activeMeetings.size,
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/meetings', (req, res) => {
  const clientKey = typeof req.body?.clientKey === 'string' ? req.body.clientKey : crypto.randomUUID();
  const meeting = ensureUniqueMeeting(
    clientKey,
    req.body?.name,
    req.body?.password,
    req.body?.agenda
  );
  res.status(201).json({
    ok: true,
    code: meeting.code,
    roomId: meeting.roomId,
    name: meeting.name,
    agenda: meeting.agenda,
    hasPassword: Boolean(meeting.passwordRecord),
    createdAt: meeting.createdAt,
  });
});

app.get('/api/meetings/:code', (req, res) => {
  const clean = normalizeCode(req.params.code);
  const roomId = `awr-${clean}`;
  if (clean.length !== 12 || !activeMeetings.has(roomId)) {
    res.status(404).json({ ok: false, exists: false, error: 'Meeting does not exist.' });
    return;
  }
  const meeting = activeMeetings.get(roomId);
  const memberCount = rooms.get(roomId)?.size ?? 0;
  res.json({
    ok: true,
    exists: true,
    code: meeting.code,
    roomId: meeting.roomId,
    name: meeting.name,
    agenda: meeting.agenda,
    hasPassword: Boolean(meeting.passwordRecord),
    hostMemberId: meeting.hostMemberId,
    memberCount,
  });
});

app.post('/api/meetings/:code/verify', (req, res) => {
  const clean = normalizeCode(req.params.code);
  const roomId = `awr-${clean}`;
  const meeting = clean.length === 12 ? activeMeetings.get(roomId) : undefined;
  if (!meeting) {
    res.status(404).json({ ok: false, exists: false, error: 'Meeting does not exist.' });
    return;
  }
  if (!matchesPassword(req.body?.password, meeting.passwordRecord)) {
    res.status(401).json({ ok: false, wrongPassword: true, error: 'Incorrect password.' });
    return;
  }
  res.json({ ok: true, name: meeting.name, hasPassword: Boolean(meeting.passwordRecord) });
});

// Serve the built frontend directly so ONE port/link handles both UI + multiplayer + WebRTC
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use('/sfx', (_req, res) => res.status(404).end());
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/socket.io') || req.path === '/health' || req.path.startsWith('/api/')) {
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

const TYPES = new Set([
  'member:upsert', 'member:patch', 'member:remove', 'stage:set', 'chat:add', 'chat:react',
  'chat:pin', 'typing', 'planner:replace', 'state:request', 'state:snapshot', 'sfx:play', 'rtc:signal',
]);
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

const holderOf = (roomId, memberId) => {
  if (!isNonEmptyStr(memberId, 80)) return undefined;
  return [...(rooms.get(roomId) ?? [])]
    .map((id) => io.sockets.sockets.get(id))
    .find((s) => s && s.data.memberId === memberId);
};

function getClientIp(socket) {
  const xff = socket.handshake.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim().length > 0) {
    const hops = xff.split(',').map((s) => s.trim()).filter(Boolean);
    if (hops.length > 0) return hops[hops.length - 1];
  }
  return String(socket.handshake.address || 'unknown');
}

function disbandRoom(roomId, reason) {
  const socketsInRoom = [...(rooms.get(roomId) ?? [])]
    .map((id) => io.sockets.sockets.get(id))
    .filter(Boolean);
  io.to(roomId).emit('room:event', { type: 'meeting:disbanded', reason });
  for (const s of socketsInRoom) {
    s.leave(roomId);
    s.data = {};
  }
  rooms.delete(roomId);
  activeMeetings.delete(roomId);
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

    const meeting = activeMeetings.get(roomId);
    if (memberId && !holderOf(roomId, memberId)) {
      io.to(roomId).emit('room:event', { type: 'member:remove', id: memberId });

      // If the host disconnected unexpectedly while others are still in the room,
      // promote the next active member so the meeting isn't permanently orphaned.
      if (meeting && meeting.hostMemberId === memberId) {
        const nextSocket = [...(set ?? [])]
          .map((id) => io.sockets.sockets.get(id))
          .find((s) => s && isNonEmptyStr(s.data.memberId, 80));
        if (nextSocket) {
          meeting.hostMemberId = nextSocket.data.memberId;
          meeting.hostClientKey = nextSocket.data.key;
          io.to(roomId).emit('room:event', {
            type: 'host:changed',
            hostMemberId: meeting.hostMemberId,
          });
        } else {
          meeting.hostMemberId = null;
        }
      }
    }

    if (set && set.size === 0) {
      rooms.delete(roomId);
      // Clean up empty meeting once its creator/last member leaves
      activeMeetings.delete(roomId);
    }
    socket.data = {};
  };

  socket.on('room:join', (msg, ack) => {
    const roomId = msg?.roomId;
    if (typeof roomId !== 'string' || !ROOM_RE.test(roomId)) {
      ack?.({ ok: false, code: 'invalid_code', message: 'Invalid meeting code.' });
      socket.emit('room:error', { code: 'invalid_code', message: 'Invalid meeting code.' });
      return;
    }

    const meeting = activeMeetings.get(roomId);
    if (!meeting) {
      ack?.({ ok: false, code: 'meeting_not_found', message: 'Meeting does not exist.' });
      socket.emit('room:error', { code: 'meeting_not_found', message: 'Meeting does not exist.' });
      return;
    }
    if (meeting.passwordRecord && !matchesPassword(msg?.password, meeting.passwordRecord)) {
      ack?.({ ok: false, code: 'wrong_password', message: 'Incorrect password.' });
      socket.emit('room:error', { code: 'wrong_password', message: 'Incorrect password.' });
      return;
    }

    leave();
    socket.data = { roomId, key: String(msg.clientKey ?? socket.id).slice(0, 64) };
    socket.join(roomId);
    if (!rooms.has(roomId)) rooms.set(roomId, new Set());
    rooms.get(roomId).add(socket.id);

    ack?.({
      ok: true,
      code: meeting.code,
      hostMemberId: meeting.hostMemberId,
      isHostClient: meeting.hostClientKey === socket.data.key,
    });
    if (meeting.hostMemberId) {
      socket.emit('room:event', { type: 'host:changed', hostMemberId: meeting.hostMemberId });
    }
  });

  socket.on('meeting:disband', (_msg, ack) => {
    const { roomId, memberId, key } = socket.data;
    const meeting = roomId ? activeMeetings.get(roomId) : undefined;
    if (!meeting) {
      ack?.({ ok: false, message: 'Meeting does not exist.' });
      return;
    }
    const isAuthor =
      (memberId && meeting.hostMemberId === memberId) ||
      (!meeting.hostMemberId && meeting.hostClientKey === key);
    if (!isAuthor) {
      ack?.({ ok: false, message: 'Only the host can disband this meeting.' });
      socket.emit('room:error', { code: 'forbidden', message: 'Only the host can disband this meeting.' });
      return;
    }
    disbandRoom(roomId, 'The host disbanded this meeting.');
    ack?.({ ok: true });
  });

  socket.on('meeting:transfer-host', (msg, ack) => {
    const { roomId, memberId } = socket.data;
    const nextHostId = msg?.newHostMemberId;
    const meeting = roomId ? activeMeetings.get(roomId) : undefined;
    if (!meeting || !memberId || meeting.hostMemberId !== memberId) {
      ack?.({ ok: false, message: 'Only the current host can transfer ownership.' });
      return;
    }
    if (!isNonEmptyStr(nextHostId, 80) || nextHostId === memberId) {
      ack?.({ ok: false, message: 'Select another participant to become host.' });
      return;
    }
    const targetSocket = holderOf(roomId, nextHostId);
    if (!targetSocket) {
      ack?.({ ok: false, message: 'That participant is no longer in the meeting.' });
      return;
    }
    meeting.hostMemberId = nextHostId;
    meeting.hostClientKey = targetSocket.data.key;
    io.to(roomId).emit('room:event', { type: 'host:changed', hostMemberId: nextHostId });
    ack?.({ ok: true, hostMemberId: nextHostId });
  });

  socket.on('room:event', (msg) => {
    const now = Date.now();
    if (now - windowStart > 1000) { windowStart = now; count = 0; }
    if (++count > 200) return;

    const { roomId, memberId, key } = socket.data;
    const event = msg?.event;
    if (!roomId || !activeMeetings.has(roomId) || !isObj(event) || !TYPES.has(event.type)) return;

    const meeting = activeMeetings.get(roomId);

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

      // Bind creator's memberId as authoritative Host/Author when they first sit down
      if (!meeting.hostMemberId && meeting.hostClientKey === key) {
        meeting.hostMemberId = id;
        io.to(roomId).emit('room:event', { type: 'host:changed', hostMemberId: id });
      } else if (meeting.hostMemberId) {
        socket.emit('room:event', { type: 'host:changed', hostMemberId: meeting.hostMemberId });
      }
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
      if (m.senderId !== memberId) return;
    } else if (event.type === 'chat:react') {
      if (event.userId !== memberId || !isNonEmptyStr(event.messageId, 80) || !isNonEmptyStr(event.emoji, 16)) return;
    } else if (event.type === 'chat:pin') {
      if (!isNonEmptyStr(event.messageId, 80) || !isBasicDecision(event.decision)) return;
    } else if (event.type === 'typing') {
      if (event.userId !== memberId || typeof event.isTyping !== 'boolean') return;
    } else if (event.type === 'planner:replace') {
      if (!isBasicPlanner(event.planner)) return;
      event.planner = { ...event.planner, updatedAt: now };
    } else if (event.type === 'sfx:play') {
      if (!VALID_SFX.has(event.sfx) || now - lastSfxAt < SFX_COOLDOWN_MS) return;
      lastSfxAt = now;
    }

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
