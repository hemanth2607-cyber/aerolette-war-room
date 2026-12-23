import type {
  AvatarCosmetics,
  ChatMessage,
  DecisionEntry,
  PlannerStateData,
  RoomMember,
  SoundEffectId,
  Vec2,
} from '../types';

const isObj = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown, max = 500): v is string =>
  typeof v === 'string' && v.length <= max;
const isVec2 = (v: unknown): v is Vec2 =>
  isObj(v) && Number.isFinite(v.x) && Number.isFinite(v.z);
const strings = (v: unknown, keys: string[]) =>
  isObj(v) && keys.every((k) => typeof v[k] === 'string');
const list = (v: unknown, keys: string[]) =>
  Array.isArray(v) && v.length <= 500 && v.every((i) => strings(i, keys));

const SFX_IDS = new Set<string>(['clap', 'laugh', 'cricket', 'sadhorn']);
const HAIR_STYLES = new Set(['short', 'bun', 'bob', 'spiky', 'curly', 'none']);
const HAIR_COLORS = new Set(['dark', 'brown', 'auburn', 'blonde', 'silver']);
const HEADWEAR = new Set(['none', 'headband', 'bow', 'crown', 'headphones', 'cap']);
const OUTFITS = new Set(['hoodie', 'dress', 'blazer', 'vest']);
const BADGES = new Set(['none', 'flower', 'star', 'heart', 'sparkle']);
const HEX_RE = /^#[0-9a-fA-F]{3,8}$/;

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

/** Rejects planner data that would crash the UI (imports, peers, old storage). */
export function isValidPlanner(p: unknown): p is PlannerStateData {
  if (!isObj(p) || typeof p.agenda !== 'string' || typeof p.updatedBy !== 'string') return false;
  const math = p.outreachMath;
  return (
    Number.isFinite(p.updatedAt) &&
    list(p.phases, ['id', 'title', 'subtitle', 'status', 'ownerName']) &&
    (p.phases as Record<string, unknown>[]).every((x) => list(x.gates, ['id', 'label', 'metric'])) &&
    list(p.pipeline, ['id', 'company', 'stage']) &&
    list(p.tasks, ['id', 'title']) &&
    list(p.decisions, ['id', 'text', 'authorName']) &&
    isObj(math) &&
    ['outreachPerWeek', 'replyRatePct', 'proposalRatePct', 'closeRatePct'].every((k) =>
      Number.isFinite(math[k])
    )
  );
}

/** Validates an incoming remote RoomMember before inserting into Zustand / Three.js. */
export function isValidMember(m: unknown): m is RoomMember {
  if (!isObj(m)) return false;
  return (
    isStr(m.id, 80) &&
    m.id.length > 0 &&
    isStr(m.name, 80) &&
    isStr(m.role, 80) &&
    typeof m.avatarColor === 'string' &&
    HEX_RE.test(m.avatarColor) &&
    typeof m.accentColor === 'string' &&
    HEX_RE.test(m.accentColor) &&
    isVec2(m.position) &&
    isVec2(m.targetPosition) &&
    Number.isFinite(m.rotation) &&
    (m.chairId === null || m.chairId === undefined || isStr(m.chairId, 60)) &&
    typeof m.onStage === 'boolean' &&
    typeof m.isMuted === 'boolean' &&
    typeof m.isDeafened === 'boolean' &&
    typeof m.isSpeaking === 'boolean' &&
    Number.isFinite(m.audioLevel) &&
    (m.handRaisedAt === null || Number.isFinite(m.handRaisedAt)) &&
    typeof m.isOnline === 'boolean'
  );
}

/** Filters an incoming member patch to safe, well-typed fields only. */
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
  if (Number.isFinite(patch.rotation)) out.rotation = patch.rotation as number;
  if (patch.chairId === null || isStr(patch.chairId, 60)) out.chairId = patch.chairId as string | null;
  if (typeof patch.onStage === 'boolean') out.onStage = patch.onStage;
  if (typeof patch.isMuted === 'boolean') out.isMuted = patch.isMuted;
  if (typeof patch.isDeafened === 'boolean') out.isDeafened = patch.isDeafened;
  if (typeof patch.isSpeaking === 'boolean') out.isSpeaking = patch.isSpeaking;
  if (Number.isFinite(patch.audioLevel)) {
    out.audioLevel = Math.max(0, Math.min(1, patch.audioLevel as number));
  }
  if (patch.handRaisedAt === null || Number.isFinite(patch.handRaisedAt)) {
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
    msg.reactions.every(
      (r) =>
        isObj(r) &&
        isStr(r.emoji, 16) &&
        Array.isArray(r.userIds) &&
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
