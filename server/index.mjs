import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';

const scryptAsync = promisify(crypto.scrypt);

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
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob: https:",
  "connect-src 'self' https: wss: ws: http://localhost:* http://127.0.0.1:*",
  "frame-ancestors 'none'",
  "base-uri 'self'",
].join('; ');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(
  cors({
    origin: corsOrigin,
    exposedHeaders: ['Accept-Ranges', 'Content-Range', 'Content-Length'],
  })
);
app.use(express.json({ limit: '12mb' }));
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
const activeMeetings = new Map(); // roomId -> meeting object
const createRateMap = new Map(); // ip -> timestamps[]
const verifyRateMap = new Map(); // ip -> timestamps[]

function getHttpIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim().length > 0) {
    const hops = xff.split(',').map((s) => s.trim()).filter(Boolean);
    if (hops.length > 0) return hops[hops.length - 1];
  }
  return String(req.socket?.remoteAddress || req.ip || 'unknown');
}

function allowRate(map, ip, maxCount, windowMs) {
  const now = Date.now();
  const prev = (map.get(ip) ?? []).filter((t) => now - t < windowMs);
  if (prev.length >= maxCount) {
    map.set(ip, prev);
    return false;
  }
  prev.push(now);
  map.set(ip, prev);
  return true;
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const buf = await scryptAsync(String(password), salt, 32);
  return { salt, hash: Buffer.from(buf).toString('hex') };
}

async function matchesPassword(password, record) {
  if (!record?.salt || !record?.hash) return true;
  try {
    const attempt = Buffer.from(await scryptAsync(String(password ?? ''), record.salt, 32));
    const stored = Buffer.from(record.hash, 'hex');
    return attempt.length === stored.length && crypto.timingSafeEqual(attempt, stored);
  } catch {
    return false;
  }
}

function getAuthenticatedSession(meeting, req) {
  const headerToken = typeof req.headers['x-session-token'] === 'string' ? req.headers['x-session-token'].trim() : '';
  const queryToken = typeof req.query?.token === 'string' ? req.query.token.trim() : '';
  const token = headerToken || queryToken;
  if (!token || !meeting?.sessions) return null;
  const sock = meeting.sessions.get(token);
  if (!sock || !sock.connected || sock.data?.roomId !== meeting.roomId) return null;
  return sock;
}

// Sweep abandoned empty meetings older than 30 minutes
setInterval(() => {
  const now = Date.now();
  for (const [roomId, meeting] of activeMeetings.entries()) {
    const count = rooms.get(roomId)?.size ?? 0;
    if (count === 0 && now - (meeting.lastActivityAt ?? meeting.createdAt) > 30 * 60 * 1000) {
      if (meeting.hostGraceTimer) clearTimeout(meeting.hostGraceTimer);
      if (meeting.emptyTimer) clearTimeout(meeting.emptyTimer);
      clearRoomUploads(meeting);
      activeMeetings.delete(roomId);
      rooms.delete(roomId);
    }
  }
}, 5 * 60 * 1000).unref?.();

function cleanRoomName(name) {
  return typeof name === 'string' ? name.trim().replace(/\s+/g, ' ').slice(0, 40) : '';
}

function cleanAgenda(agenda) {
  return typeof agenda === 'string' ? agenda.trim().replace(/\s+/g, ' ').slice(0, 200) : '';
}

function cleanPassword(password) {
  return typeof password === 'string' ? password.slice(0, 64) : '';
}

const UPLOAD_ROOT = path.join(os.tmpdir(), 'aerolette-uploads');
try {
  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
} catch {
  // ignore
}

const ALLOWED_UPLOAD_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/markdown',
  'application/octet-stream',
]);
const ALLOWED_EXT_RE = /\.(png|jpe?g|webp|gif|pdf|pptx|txt|md)$/i;
const EXT_TO_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  md: 'text/markdown',
};
const MAX_UPLOAD_BYTES = 105 * 1024 * 1024; // 105 MB ceiling for full 100 MB presentations
const NOTE_THEMES = new Set(['slate', 'light', 'sky']);

function clearRoomUploads(meeting) {
  if (!meeting?.uploads) return;
  for (const item of meeting.uploads.values()) {
    try {
      if (item.filePath && fs.existsSync(item.filePath)) fs.unlinkSync(item.filePath);
    } catch {
      // ignore
    }
  }
  meeting.uploads.clear();
  try {
    const dir = path.join(UPLOAD_ROOT, meeting.roomId);
    if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // ignore
  }
}

function cleanMode(mode) {
  return mode === 'auditorium' ? 'auditorium' : 'conference';
}

async function ensureUniqueMeeting(clientKey, name, password, agenda, mode) {
  let code = generateFormattedCode();
  let roomId = `awr-${normalizeCode(code)}`;
  while (activeMeetings.has(roomId)) {
    code = generateFormattedCode();
    roomId = `awr-${normalizeCode(code)}`;
  }
  const rawPassword = cleanPassword(password);
  const meetingMode = cleanMode(mode);
  const now = Date.now();
  const meeting = {
    roomId,
    code,
    name: cleanRoomName(name) || (meetingMode === 'auditorium' ? 'Townhall Auditorium' : 'Aerolette War Room'),
    agenda: cleanAgenda(agenda),
    mode: meetingMode,
    allowAudienceChat: meetingMode === 'conference',
    screenContent: { kind: 'planner' },
    uploads: new Map(),
    sessions: new Map(), // sessionToken -> socket
    passwordRecord: rawPassword ? await hashPassword(rawPassword) : null,
    hostClientKey: String(clientKey || '').slice(0, 64),
    hostMemberId: null,
    hostGraceTimer: null,
    emptyTimer: null,
    lastActivityAt: now,
    createdAt: now,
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

app.post('/api/meetings', async (req, res) => {
  if (!allowRate(createRateMap, getHttpIp(req), 20, 10 * 60 * 1000)) {
    res.status(429).json({ ok: false, error: 'Too many rooms created. Please wait a few minutes.' });
    return;
  }
  const clientKey = typeof req.body?.clientKey === 'string' ? req.body.clientKey : crypto.randomUUID();
  const meeting = await ensureUniqueMeeting(
    clientKey,
    req.body?.name,
    req.body?.password,
    req.body?.agenda,
    req.body?.mode
  );
  res.status(201).json({
    ok: true,
    code: meeting.code,
    roomId: meeting.roomId,
    name: meeting.name,
    agenda: meeting.agenda,
    mode: meeting.mode,
    allowAudienceChat: meeting.allowAudienceChat,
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
    mode: meeting.mode,
    allowAudienceChat: meeting.allowAudienceChat,
    hasPassword: Boolean(meeting.passwordRecord),
    hostMemberId: meeting.hostMemberId,
    memberCount,
  });
});

// Stream binary presentation file (up to 105 MB) directly to disk — requires valid room session token!
app.post('/api/meetings/:code/screen-upload', (req, res) => {
  const clean = normalizeCode(req.params.code);
  const roomId = `awr-${clean}`;
  const meeting = clean.length === 12 ? activeMeetings.get(roomId) : undefined;
  if (!meeting) {
    req.resume();
    res.status(404).json({ ok: false, error: 'Meeting does not exist.' });
    return;
  }
  const authSocket = getAuthenticatedSession(meeting, req);
  if (!authSocket) {
    req.resume();
    res.status(401).json({ ok: false, error: 'Join the meeting before uploading files.' });
    return;
  }
  if (
    meeting.mode === 'auditorium' &&
    (!meeting.hostMemberId || meeting.hostMemberId !== authSocket.data.memberId)
  ) {
    req.resume();
    res.status(403).json({ ok: false, error: 'Only the active host can upload files in Auditorium mode.' });
    return;
  }

  let fileNameRaw = 'file';
  try {
    fileNameRaw = decodeURIComponent(String(req.headers['x-file-name'] || 'file')).trim();
  } catch {
    fileNameRaw = String(req.headers['x-file-name'] || 'file').trim();
  }
  const fileName = fileNameRaw.replace(/[^a-zA-Z0-9._\- ()]/g, '_').slice(0, 150) || 'file';
  const extMatch = fileName.match(ALLOWED_EXT_RE);
  if (!extMatch) {
    req.resume();
    res.status(400).json({
      ok: false,
      error: 'Supported files: PDF, PPTX, PNG, JPG, WEBP, GIF, TXT, MD.',
    });
    return;
  }
  const ext = extMatch[1].toLowerCase();
  const headerMime = String(req.headers['x-mime-type'] || '').toLowerCase().split(';')[0].trim();
  const mimeType =
    headerMime && ALLOWED_UPLOAD_MIMES.has(headerMime) && headerMime !== 'application/octet-stream'
      ? headerMime
      : EXT_TO_MIME[ext] || 'application/octet-stream';

  let uploadedBy = 'Host';
  try {
    uploadedBy = decodeURIComponent(String(req.headers['x-uploaded-by'] || 'Host')).slice(0, 80);
  } catch {
    uploadedBy = String(req.headers['x-uploaded-by'] || 'Host').slice(0, 80);
  }

  const roomDir = path.join(UPLOAD_ROOT, roomId);
  try {
    fs.mkdirSync(roomDir, { recursive: true });
  } catch {
    res.status(500).json({ ok: false, error: 'Server storage unavailable.' });
    return;
  }

  const id = crypto.randomBytes(8).toString('hex');
  const filePath = path.join(roomDir, `${id}.${ext}`);
  const out = fs.createWriteStream(filePath);
  let bytes = 0;
  let aborted = false;

  const fail = (status, error) => {
    if (aborted) return;
    aborted = true;
    out.destroy();
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
      // ignore
    }
    if (!res.headersSent) res.status(status).json({ ok: false, error });
  };

  req.on('data', (chunk) => {
    if (aborted) return;
    bytes += chunk.length;
    if (bytes > MAX_UPLOAD_BYTES) {
      fail(413, 'File is too large (max 105 MB).');
      req.destroy();
      return;
    }
    if (!out.write(chunk)) {
      req.pause();
      out.once('drain', () => {
        if (!aborted) req.resume();
      });
    }
  });

  req.on('error', () => fail(400, 'Upload interrupted.'));
  out.on('error', () => fail(500, 'Failed to save uploaded file.'));

  req.on('end', () => {
    if (aborted) return;
    out.end(() => {
      if (aborted) return;
      if (bytes === 0) {
        fail(400, 'Uploaded file is empty.');
        return;
      }

      meeting.uploads.set(id, {
        filePath,
        mimeType,
        fileName,
        size: bytes,
        createdAt: Date.now(),
      });
      // Keep only the latest 3 files per meeting on disk
      while (meeting.uploads.size > 3) {
        const oldestKey = meeting.uploads.keys().next().value;
        if (oldestKey) {
          const oldItem = meeting.uploads.get(oldestKey);
          try {
            if (oldItem?.filePath && fs.existsSync(oldItem.filePath)) fs.unlinkSync(oldItem.filePath);
          } catch {
            // ignore
          }
          meeting.uploads.delete(oldestKey);
        } else {
          break;
        }
      }

      const content = {
        kind: 'upload',
        id,
        fileName,
        mimeType,
        size: bytes,
        url: `/api/meetings/${clean}/screen-upload/${id}`,
        uploadedBy,
        uploadedAt: Date.now(),
        currentPage: 1,
      };
      meeting.screenContent = content;
      io.to(roomId).emit('room:event', { type: 'screen:set', content });
      res.status(201).json({ ok: true, content });
    });
  });
});

// Serve uploaded file with HTTP Range streaming — requires valid room session token!
app.get('/api/meetings/:code/screen-upload/:id', (req, res) => {
  const clean = normalizeCode(req.params.code);
  const roomId = `awr-${clean}`;
  const meeting = clean.length === 12 ? activeMeetings.get(roomId) : undefined;
  if (!meeting) {
    res.status(404).end();
    return;
  }
  if (!getAuthenticatedSession(meeting, req)) {
    res.status(401).json({ ok: false, error: 'Unauthorized.' });
    return;
  }
  const item = meeting.uploads.get(String(req.params.id || ''));
  if (!item || !item.filePath || !fs.existsSync(item.filePath)) {
    res.status(404).end();
    return;
  }

  const total = item.size;
  const range = req.headers.range;
  const baseHeaders = {
    'Content-Type': item.mimeType,
    'Accept-Ranges': 'bytes',
    'Content-Disposition': `inline; filename="${item.fileName}"`,
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Cache-Control': 'private, max-age=300',
  };

  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    if (m) {
      const start = m[1] ? Number(m[1]) : 0;
      const end = m[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
      if (Number.isFinite(start) && Number.isFinite(end) && start <= end && start < total) {
        res.writeHead(206, {
          ...baseHeaders,
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Content-Length': String(end - start + 1),
        });
        fs.createReadStream(item.filePath, { start, end }).pipe(res);
        return;
      }
    }
  }

  res.writeHead(200, {
    ...baseHeaders,
    'Content-Length': String(total),
  });
  fs.createReadStream(item.filePath).pipe(res);
});

app.delete('/api/meetings/:code/screen-upload', (req, res) => {
  const clean = normalizeCode(req.params.code);
  const roomId = `awr-${clean}`;
  const meeting = clean.length === 12 ? activeMeetings.get(roomId) : undefined;
  if (!meeting) {
    res.status(404).json({ ok: false, error: 'Meeting does not exist.' });
    return;
  }
  const authSocket = getAuthenticatedSession(meeting, req);
  if (!authSocket) {
    res.status(401).json({ ok: false, error: 'Unauthorized.' });
    return;
  }
  if (
    meeting.mode === 'auditorium' &&
    (!meeting.hostMemberId || meeting.hostMemberId !== authSocket.data.memberId)
  ) {
    res.status(403).json({ ok: false, error: 'Only the active host can remove files in Auditorium mode.' });
    return;
  }
  clearRoomUploads(meeting);
  meeting.screenContent = { kind: 'planner' };
  io.to(roomId).emit('room:event', { type: 'screen:set', content: { kind: 'planner' } });
  res.json({ ok: true });
});

app.post('/api/meetings/:code/verify', async (req, res) => {
  if (!allowRate(verifyRateMap, getHttpIp(req), 20, 5 * 60 * 1000)) {
    res.status(429).json({ ok: false, error: 'Too many password attempts. Please wait a few minutes.' });
    return;
  }
  const clean = normalizeCode(req.params.code);
  const roomId = `awr-${clean}`;
  const meeting = clean.length === 12 ? activeMeetings.get(roomId) : undefined;
  if (!meeting) {
    res.status(404).json({ ok: false, exists: false, error: 'Meeting does not exist.' });
    return;
  }
  if (!(await matchesPassword(req.body?.password, meeting.passwordRecord))) {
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
  'chat:pin', 'chat:permission', 'screen:set', 'screen:page', 'typing', 'planner:replace',
  'planner:op', 'state:request', 'state:snapshot', 'sfx:play', 'rtc:signal', 'rtc:screen-signal',
]);
const SHARED_FIELDS = new Set(['handRaisedAt']);
const VALID_SFX = new Set(['clap', 'laugh', 'cricket', 'sadhorn']);
const MAX_CONNS_PER_IP = 180;
const SFX_COOLDOWN_MS = 1000;
const ipConns = new Map();

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyStr = (v, max = 80) => typeof v === 'string' && v.length > 0 && v.length <= max;
const isFiniteIn = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isVec2 = (v) => isObj(v) && isFiniteIn(v.x, -45, 45) && isFiniteIn(v.z, -45, 45);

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
  const meeting = activeMeetings.get(roomId);
  if (meeting?.hostGraceTimer) {
    clearTimeout(meeting.hostGraceTimer);
    meeting.hostGraceTimer = null;
  }
  if (meeting?.emptyTimer) {
    clearTimeout(meeting.emptyTimer);
    meeting.emptyTimer = null;
  }
  meeting?.sessions?.clear?.();
  clearRoomUploads(meeting);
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
    const { roomId, memberId, sessionToken } = socket.data;
    if (!roomId) return;
    socket.leave(roomId);
    const set = rooms.get(roomId);
    set?.delete(socket.id);

    const meeting = activeMeetings.get(roomId);
    if (meeting && sessionToken) {
      meeting.sessions?.delete?.(sessionToken);
    }
    if (memberId && !holderOf(roomId, memberId)) {
      io.to(roomId).emit('room:event', { type: 'member:remove', id: memberId });

      // Clear live screen share if the active presenter disconnected (H8)
      if (
        meeting &&
        meeting.screenContent?.kind === 'screenshare' &&
        meeting.screenContent.presenterId === memberId
      ) {
        meeting.screenContent = { kind: 'planner' };
        io.to(roomId).emit('room:event', { type: 'screen:set', content: { kind: 'planner' } });
      }

      // If the host disconnected unexpectedly (e.g. accidental refresh), give them a
      // 15-second grace window to reconnect with the same tab key before promoting someone else.
      if (meeting && meeting.hostMemberId === memberId) {
        meeting.hostMemberId = null;
        if (meeting.hostGraceTimer) clearTimeout(meeting.hostGraceTimer);
        meeting.hostGraceTimer = setTimeout(() => {
          meeting.hostGraceTimer = null;
          if (!activeMeetings.has(roomId) || meeting.hostMemberId) return;
          const nextSocket = [...(rooms.get(roomId) ?? [])]
            .map((id) => io.sockets.sockets.get(id))
            .find((s) => s && isNonEmptyStr(s.data.memberId, 80));
          if (nextSocket) {
            meeting.hostMemberId = nextSocket.data.memberId;
            meeting.hostClientKey = nextSocket.data.key;
            io.to(roomId).emit('room:event', {
              type: 'host:changed',
              hostMemberId: meeting.hostMemberId,
            });
          }
        }, 15000);
      }
    }

    // Keep an empty room alive for 20s so a solo host refreshing doesn't lose the meeting or files (C3)
    if (set && set.size === 0 && meeting) {
      meeting.lastActivityAt = Date.now();
      if (meeting.emptyTimer) clearTimeout(meeting.emptyTimer);
      meeting.emptyTimer = setTimeout(() => {
        meeting.emptyTimer = null;
        const curSet = rooms.get(roomId);
        if (curSet && curSet.size > 0) return;
        if (meeting.hostGraceTimer) {
          clearTimeout(meeting.hostGraceTimer);
          meeting.hostGraceTimer = null;
        }
        meeting.sessions?.clear?.();
        clearRoomUploads(meeting);
        rooms.delete(roomId);
        activeMeetings.delete(roomId);
      }, 20000);
    }
    socket.data = {};
  };

  socket.on('room:join', async (msg, ack) => {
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
    if (meeting.passwordRecord) {
      if (!allowRate(verifyRateMap, ip, 20, 5 * 60 * 1000)) {
        ack?.({ ok: false, code: 'rate_limited', message: 'Too many password attempts. Please wait a few minutes.' });
        socket.emit('room:error', { code: 'rate_limited', message: 'Too many password attempts. Please wait a few minutes.' });
        return;
      }
      const okPw = await matchesPassword(msg?.password, meeting.passwordRecord);
      // Guard against client disconnecting or room being deleted while awaiting scrypt
      if (!socket.connected || !activeMeetings.has(roomId)) return;
      if (!okPw) {
        ack?.({ ok: false, code: 'wrong_password', message: 'Incorrect password.' });
        socket.emit('room:error', { code: 'wrong_password', message: 'Incorrect password.' });
        return;
      }
    }
    if (!socket.connected || !activeMeetings.has(roomId)) return;

    // If this socket is already in the room, just clean its old slot safely before re-registering
    leave();
    const sessionToken = crypto.randomBytes(24).toString('hex');
    socket.data = { roomId, key: String(msg.clientKey ?? socket.id).slice(0, 64), sessionToken };
    socket.join(roomId);
    if (!rooms.has(roomId)) rooms.set(roomId, new Set());
    rooms.get(roomId).add(socket.id);
    meeting.sessions.set(sessionToken, socket);
    meeting.lastActivityAt = Date.now();

    if (meeting.emptyTimer) {
      clearTimeout(meeting.emptyTimer);
      meeting.emptyTimer = null;
    }
    // If the original Author tab refreshed and came back within the grace window, cancel promotion
    if (meeting.hostClientKey === socket.data.key && meeting.hostGraceTimer) {
      clearTimeout(meeting.hostGraceTimer);
      meeting.hostGraceTimer = null;
    }

    ack?.({
      ok: true,
      code: meeting.code,
      mode: meeting.mode,
      allowAudienceChat: meeting.allowAudienceChat,
      hostMemberId: meeting.hostMemberId,
      isHostClient: meeting.hostClientKey === socket.data.key,
      sessionToken,
    });
    if (meeting.hostMemberId) {
      socket.emit('room:event', { type: 'host:changed', hostMemberId: meeting.hostMemberId });
    }
    socket.emit('room:event', {
      type: 'chat:permission',
      allowAudienceChat: meeting.allowAudienceChat,
    });
    if (meeting.screenContent) {
      socket.emit('room:event', { type: 'screen:set', content: meeting.screenContent });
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
      socket.data.displayName = m.name.slice(0, 80);
      socket.data.displayRole = m.role.slice(0, 80);
      meeting.lastActivityAt = now;

      // Bind creator's memberId as authoritative Host/Author when they first sit down
      const isHostMember =
        meeting.hostMemberId === id || (!meeting.hostMemberId && meeting.hostClientKey === key);
      if (meeting.mode === 'auditorium' && !isHostMember) {
        // C2: Force non-host auditorium members into safe audience state on every upsert
        event.member = {
          ...m,
          onStage: false,
          isMuted: true,
          isSpeaking: false,
          audioLevel: 0,
        };
      }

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
      // In Auditorium mode, only the author/host can move, take stage, or unmute
      if (meeting.mode === 'auditorium' && meeting.hostMemberId !== memberId) {
        if (
          'position' in event.patch ||
          'targetPosition' in event.patch ||
          'chairId' in event.patch ||
          'onStage' in event.patch ||
          event.patch.isMuted === false ||
          event.patch.isSpeaking === true
        ) {
          return;
        }
      }
    } else if (event.type === 'stage:set') {
      if (meeting.mode === 'auditorium' && meeting.hostMemberId !== memberId) return;
    } else if (event.type === 'chat:permission') {
      if (meeting.hostMemberId !== memberId || typeof event.allowAudienceChat !== 'boolean') return;
      meeting.allowAudienceChat = event.allowAudienceChat;
    } else if (event.type === 'screen:set') {
      const c = event.content;
      if (!isObj(c)) return;
      if (meeting.mode === 'auditorium' && meeting.hostMemberId !== memberId) return;
      if (c.kind === 'planner') {
        clearRoomUploads(meeting);
        meeting.screenContent = { kind: 'planner' };
      } else if (c.kind === 'note') {
        if (
          typeof c.title !== 'string' ||
          c.title.length > 140 ||
          typeof c.body !== 'string' ||
          c.body.length > 1800 ||
          !NOTE_THEMES.has(c.theme)
        ) {
          return;
        }
        meeting.screenContent = {
          kind: 'note',
          title: c.title,
          body: c.body,
          theme: c.theme,
          updatedBy: socket.data.displayName || 'Team',
          updatedAt: now,
        };
        event.content = meeting.screenContent;
      } else if (c.kind === 'screenshare') {
        if (c.presenterId !== memberId) return;
        // H8: Allow one presenter at a time (host can override)
        if (
          meeting.screenContent?.kind === 'screenshare' &&
          meeting.screenContent.presenterId !== memberId &&
          meeting.hostMemberId !== memberId
        ) {
          socket.emit('room:error', {
            code: 'presenter_busy',
            message: 'Someone else is already presenting right now.',
          });
          return;
        }
        meeting.screenContent = {
          kind: 'screenshare',
          presenterId: memberId,
          presenterName: socket.data.displayName || 'Presenter',
          startedAt: now,
        };
        event.content = meeting.screenContent;
      } else if (c.kind === 'upload') {
        // Upload records are created through /api/meetings/:code/screen-upload only
        return;
      } else {
        return;
      }
    } else if (event.type === 'screen:page') {
      if (meeting.mode === 'auditorium' && meeting.hostMemberId !== memberId) return;
      const page = Number(event.page);
      if (!Number.isInteger(page) || page < 1 || page > 2000) return;
      if (meeting.screenContent && meeting.screenContent.kind === 'upload') {
        const nextCount =
          typeof event.pageCount === 'number' &&
          Number.isInteger(event.pageCount) &&
          event.pageCount >= 1 &&
          event.pageCount <= 2000
            ? event.pageCount
            : meeting.screenContent.pageCount;
        meeting.screenContent = {
          ...meeting.screenContent,
          currentPage: page,
          ...(nextCount ? { pageCount: nextCount } : {}),
        };
      }
    } else if (event.type === 'chat:add') {
      const m = event.message;
      if (!isObj(m) || typeof m.text !== 'string' || m.text.length > 2000) return;
      if (m.senderId !== memberId) return;
      if (
        meeting.mode === 'auditorium' &&
        !meeting.allowAudienceChat &&
        meeting.hostMemberId !== memberId
      ) {
        socket.emit('room:error', {
          code: 'chat_locked',
          message: 'Audience chat is currently disabled by the host.',
        });
        return;
      }
      // Prevent impersonation: overwrite senderName, senderRole, and kind from server session
      event.message = {
        ...m,
        senderId: memberId,
        senderName: socket.data.displayName || m.senderName,
        senderRole: socket.data.displayRole || m.senderRole,
        kind: 'chat',
      };
    } else if (event.type === 'chat:react') {
      if (event.userId !== memberId || !isNonEmptyStr(event.messageId, 80) || !isNonEmptyStr(event.emoji, 16)) return;
    } else if (event.type === 'chat:pin') {
      if (meeting.mode === 'auditorium' && meeting.hostMemberId !== memberId) return;
      if (!isNonEmptyStr(event.messageId, 80) || !isBasicDecision(event.decision)) return;
    } else if (event.type === 'typing') {
      if (event.userId !== memberId || typeof event.isTyping !== 'boolean') return;
    } else if (event.type === 'planner:replace') {
      if (meeting.mode === 'auditorium' && meeting.hostMemberId !== memberId) return;
      if (!isBasicPlanner(event.planner)) return;
      event.planner = { ...event.planner, updatedAt: now };
    } else if (event.type === 'planner:op') {
      if (meeting.mode === 'auditorium' && meeting.hostMemberId !== memberId) return;
      if (!isObj(event.op) || typeof event.op.kind !== 'string') return;
    } else if (event.type === 'sfx:play') {
      if (!VALID_SFX.has(event.sfx) || now - lastSfxAt < SFX_COOLDOWN_MS) return;
      lastSfxAt = now;
    }

    if (event.type === 'rtc:signal' || event.type === 'rtc:screen-signal') {
      if (event.signal?.fromId !== memberId || !isNonEmptyStr(event.signal?.toId, 80)) return;
      holderOf(roomId, event.signal.toId)?.emit('room:event', event);
    } else if (event.type === 'state:request') {
      // Snapshot flood fix: route state:request only to the host (or first other member), not all 150 viewers
      const targetSocket =
        (meeting.hostMemberId && meeting.hostMemberId !== memberId
          ? holderOf(roomId, meeting.hostMemberId)
          : undefined) ||
        [...(rooms.get(roomId) ?? [])]
          .map((id) => io.sockets.sockets.get(id))
          .find((s) => s && s !== socket && isNonEmptyStr(s.data.memberId, 80));
      targetSocket?.emit('room:event', event);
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
