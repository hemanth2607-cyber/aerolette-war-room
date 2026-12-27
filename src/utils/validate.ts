import type {
  AvatarCosmetics,
  AvatarStyle,
  ChatMessage,
  DecisionEntry,
  PhaseStatus,
  PipelineStage,
  PlannerStateData,
  RoomMember,
  ScreenContent,
  SoundEffectId,
  TaskPriority,
  Vec2,
} from '../types';

const isObj = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown, max = 500): v is string =>
  typeof v === 'string' && v.length <= max;
const isFiniteIn = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isVec2 = (v: unknown): v is Vec2 =>
  isObj(v) && isFiniteIn(v.x, -45, 45) && isFiniteIn(v.z, -45, 45);
const NOTE_THEMES = new Set(['slate', 'light', 'sky']);

export function isValidScreenContent(v: unknown): v is ScreenContent {
  if (!isObj(v)) return false;
  if (v.kind === 'planner') return true;
  if (v.kind === 'note') {
    return (
      isStr(v.title, 140) &&
      isStr(v.body, 1800) &&
      typeof v.theme === 'string' &&
      NOTE_THEMES.has(v.theme) &&
      isStr(v.updatedBy, 80) &&
      Number.isFinite(v.updatedAt)
    );
  }
  if (v.kind === 'upload') {
    return (
      isStr(v.id, 64) &&
      isStr(v.fileName, 160) &&
      isStr(v.mimeType, 120) &&
      Number.isFinite(v.size) &&
      isStr(v.url, 320) &&
      isStr(v.uploadedBy, 80) &&
      Number.isFinite(v.uploadedAt) &&
      (v.pageCount === undefined || isFiniteIn(v.pageCount, 1, 2000)) &&
      (v.currentPage === undefined || isFiniteIn(v.currentPage, 1, 2000))
    );
  }
  if (v.kind === 'screenshare') {
    return (
      isStr(v.presenterId, 80) &&
      v.presenterId.length > 0 &&
      isStr(v.presenterName, 80) &&
      Number.isFinite(v.startedAt)
    );
  }
  return false;
}

const SFX_IDS = new Set<string>(['clap', 'laugh', 'cricket', 'sadhorn']);
const AVATAR_STYLES = new Set<AvatarStyle>(['round', 'glasses', 'cap', 'bun', 'headphones']);
const HAIR_STYLES = new Set(['short', 'bun', 'bob', 'spiky', 'curly', 'none']);
const HAIR_COLORS = new Set(['dark', 'brown', 'auburn', 'blonde', 'silver']);
const HEADWEAR = new Set(['none', 'headband', 'bow', 'crown', 'headphones', 'cap']);
const OUTFITS = new Set(['hoodie', 'dress', 'blazer', 'vest']);
const BADGES = new Set(['none', 'flower', 'star', 'heart', 'sparkle']);
const PHASE_STATUSES = new Set<PhaseStatus>(['planning', 'active', 'at-risk', 'completed', 'locked']);
const PIPELINE_STAGES = new Set<PipelineStage>(['lead', 'contacted', 'call', 'proposal', 'won']);
const TASK_PRIORITIES = new Set<TaskPriority>(['low', 'medium', 'high']);
const HEX_RE = /^#[0-9a-fA-F]{3,8}$/;
const ROOM_ID_RE = /^awr-[A-Z0-9]{12}$/;

export function isValidRoomId(v: unknown): v is string {
  return typeof v === 'string' && ROOM_ID_RE.test(v);
}

export function isValidSfx(v: unknown): v is SoundEffectId {
  return typeof v === 'string' && SFX_IDS.has(v);
}

export function sanitizeCosmetics(v: unknown, fallback: AvatarCosmetics): AvatarCosmetics {
  if (!isObj(v)) return fallback;
  return {
    hairStyle:
      typeof v.hairStyle === 'string' && HAIR_STYLES.has(v.hairStyle)
        ? (v.hairStyle as AvatarCosmetics['hairStyle'])
        : fallback.hairStyle,
    hairColor:
      typeof v.hairColor === 'string' && HAIR_COLORS.has(v.hairColor)
        ? (v.hairColor as AvatarCosmetics['hairColor'])
        : fallback.hairColor,
    headwear:
      typeof v.headwear === 'string' && HEADWEAR.has(v.headwear)
        ? (v.headwear as AvatarCosmetics['headwear'])
        : fallback.headwear,
    outfit:
      typeof v.outfit === 'string' && OUTFITS.has(v.outfit)
        ? (v.outfit as AvatarCosmetics['outfit'])
        : fallback.outfit,
    badge:
      typeof v.badge === 'string' && BADGES.has(v.badge)
        ? (v.badge as AvatarCosmetics['badge'])
        : fallback.badge,
    glasses: typeof v.glasses === 'boolean' ? v.glasses : fallback.glasses,
  };
}

/** Rejects malformed or out-of-bounds planner data (imports, peers, old storage). */
export function isValidPlanner(p: unknown): p is PlannerStateData {
  if (!isObj(p) || !isStr(p.agenda, 400) || !isStr(p.updatedBy, 100)) return false;
  if (!isFiniteIn(p.updatedAt, 0, Date.now() + 1000 * 60 * 60 * 24)) return false;
  if (!Array.isArray(p.phases) || p.phases.length > 20) return false;
  for (const ph of p.phases) {
    if (
      !isObj(ph) ||
      !isStr(ph.id, 80) ||
      !isFiniteIn(ph.phaseNumber, 1, 99) ||
      !isStr(ph.title, 160) ||
      !isStr(ph.subtitle, 240) ||
      !isStr(ph.ownerName, 100) ||
      typeof ph.status !== 'string' ||
      !PHASE_STATUSES.has(ph.status as PhaseStatus) ||
      (ph.accentColor !== undefined && (typeof ph.accentColor !== 'string' || !HEX_RE.test(ph.accentColor))) ||
      !Array.isArray(ph.gates) ||
      ph.gates.length > 50
    ) {
      return false;
    }
    for (const g of ph.gates) {
      if (
        !isObj(g) ||
        !isStr(g.id, 80) ||
        !isStr(g.label, 240) ||
        !isStr(g.metric, 120) ||
        typeof g.checked !== 'boolean'
      ) {
        return false;
      }
    }
  }
  if (!Array.isArray(p.pipeline) || p.pipeline.length > 300) return false;
  for (const c of p.pipeline) {
    if (
      !isObj(c) ||
      !isStr(c.id, 80) ||
      !isStr(c.company, 160) ||
      typeof c.stage !== 'string' ||
      !PIPELINE_STAGES.has(c.stage as PipelineStage) ||
      (c.ownerName !== undefined && !isStr(c.ownerName, 100)) ||
      (c.contact !== undefined && !isStr(c.contact, 120)) ||
      (c.valueLabel !== undefined && !isStr(c.valueLabel, 120)) ||
      (c.nextStep !== undefined && !isStr(c.nextStep, 300))
    ) {
      return false;
    }
  }
  if (!Array.isArray(p.tasks) || p.tasks.length > 500) return false;
  for (const t of p.tasks) {
    if (
      !isObj(t) ||
      !isStr(t.id, 80) ||
      !isStr(t.title, 300) ||
      (t.assigneeName !== undefined && !isStr(t.assigneeName, 100)) ||
      (t.assigneeColor !== undefined && (typeof t.assigneeColor !== 'string' || !HEX_RE.test(t.assigneeColor))) ||
      (t.priority !== undefined && (typeof t.priority !== 'string' || !TASK_PRIORITIES.has(t.priority as TaskPriority))) ||
      (t.dueLabel !== undefined && !isStr(t.dueLabel, 80)) ||
      (t.done !== undefined && typeof t.done !== 'boolean')
    ) {
      return false;
    }
  }
  if (!Array.isArray(p.decisions) || p.decisions.length > 500) return false;
  for (const d of p.decisions) {
    if (!isValidDecision(d)) return false;
  }
  const math = p.outreachMath;
  if (!isObj(math)) return false;
  return (
    isFiniteIn(math.outreachPerWeek, 0, 10000) &&
    isFiniteIn(math.replyRatePct, 0, 100) &&
    isFiniteIn(math.proposalRatePct, 0, 100) &&
    isFiniteIn(math.closeRatePct, 0, 100)
  );
}

/** Validates an incoming remote RoomMember before inserting into Zustand / Three.js. */
export function isValidMember(m: unknown): m is RoomMember {
  if (!isObj(m)) return false;
  return (
    isStr(m.id, 80) &&
    m.id.length > 0 &&
    isStr(m.name, 80) &&
    m.name.length > 0 &&
    isStr(m.role, 80) &&
    typeof m.avatarColor === 'string' &&
    HEX_RE.test(m.avatarColor) &&
    typeof m.accentColor === 'string' &&
    HEX_RE.test(m.accentColor) &&
    (m.avatarStyle === undefined ||
      (typeof m.avatarStyle === 'string' && AVATAR_STYLES.has(m.avatarStyle as AvatarStyle))) &&
    isVec2(m.position) &&
    isVec2(m.targetPosition) &&
    isFiniteIn(m.rotation, -Math.PI * 10, Math.PI * 10) &&
    (m.chairId === null || m.chairId === undefined || isStr(m.chairId, 60)) &&
    typeof m.onStage === 'boolean' &&
    typeof m.isMuted === 'boolean' &&
    typeof m.isDeafened === 'boolean' &&
    typeof m.isSpeaking === 'boolean' &&
    isFiniteIn(m.audioLevel, 0, 1.5) &&
    (m.handRaisedAt === null || isFiniteIn(m.handRaisedAt, 0, Number.MAX_SAFE_INTEGER)) &&
    typeof m.isOnline === 'boolean'
  );
}

/** Filters an incoming member patch to safe, well-typed, bounded fields only. */
export function sanitizeMemberPatch(
  patch: unknown,
  fallbackCosmetics: AvatarCosmetics
): Partial<RoomMember> {
  if (!isObj(patch)) return {};
  const out: Partial<RoomMember> = {};
  if (isVec2(patch.position)) out.position = { x: patch.position.x, z: patch.position.z };
  if (isVec2(patch.targetPosition)) {
    out.targetPosition = { x: patch.targetPosition.x, z: patch.targetPosition.z };
  }
  if (isFiniteIn(patch.rotation, -Math.PI * 10, Math.PI * 10)) {
    out.rotation = patch.rotation as number;
  }
  if (patch.chairId === null || isStr(patch.chairId, 60)) {
    out.chairId = patch.chairId as string | null;
  }
  if (typeof patch.onStage === 'boolean') out.onStage = patch.onStage;
  if (typeof patch.isMuted === 'boolean') out.isMuted = patch.isMuted;
  if (typeof patch.isDeafened === 'boolean') out.isDeafened = patch.isDeafened;
  if (typeof patch.isSpeaking === 'boolean') out.isSpeaking = patch.isSpeaking;
  if (isFiniteIn(patch.audioLevel, 0, 1.5)) {
    out.audioLevel = Math.max(0, Math.min(1, patch.audioLevel as number));
  }
  if (patch.handRaisedAt === null || isFiniteIn(patch.handRaisedAt, 0, Number.MAX_SAFE_INTEGER)) {
    out.handRaisedAt = patch.handRaisedAt as number | null;
  }
  if (isObj(patch.cosmetics)) {
    out.cosmetics = sanitizeCosmetics(patch.cosmetics, fallbackCosmetics);
  }
  return out;
}

/** Validates an incoming chat message before appending to state. */
export function isValidChatMessage(msg: unknown): msg is ChatMessage {
  if (!isObj(msg)) return false;
  return (
    isStr(msg.id, 80) &&
    isStr(msg.senderId, 80) &&
    isStr(msg.senderName, 80) &&
    isStr(msg.senderRole, 80) &&
    typeof msg.senderColor === 'string' &&
    HEX_RE.test(msg.senderColor) &&
    isStr(msg.text, 2000) &&
    Number.isFinite(msg.timestamp) &&
    (msg.kind === 'chat' || msg.kind === 'system') &&
    Array.isArray(msg.reactions) &&
    msg.reactions.length <= 25 &&
    msg.reactions.every(
      (r) =>
        isObj(r) &&
        isStr(r.emoji, 16) &&
        Array.isArray(r.userIds) &&
        r.userIds.length <= 100 &&
        r.userIds.every((u) => isStr(u, 80))
    )
  );
}

export function isValidDecision(d: unknown): d is DecisionEntry {
  if (!isObj(d)) return false;
  return (
    isStr(d.id, 80) &&
    isStr(d.text, 2000) &&
    isStr(d.authorName, 80) &&
    isStr(d.authorRole, 80) &&
    Number.isFinite(d.timestamp)
  );
}
