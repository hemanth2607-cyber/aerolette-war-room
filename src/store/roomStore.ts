import { create } from 'zustand';
import {
  AUDITORIUM_SEATS,
  AUDITORIUM_STAGE,
  CHAIR_SLOTS,
  ROOM_ID,
  STAGE_POSITION,
  STAGE_ROTATION,
  createSeedMessages,
} from '../data/seed';
import { resolveRoomCollisions } from '../utils/collision';
import { formatMeetingCode, getInviteUrl, normalizeMeetingCode } from '../utils/meetingCode';
import {
  isValidChatMessage,
  isValidDecision,
  isValidMember,
  isValidScreenContent,
  isValidSfx,
  sanitizeCosmetics,
  sanitizeMemberPatch,
} from '../utils/validate';
import { soundboard } from '../audio/soundboard';
import type {
  AvatarCosmetics,
  AvatarStyle,
  ChatMessage,
  DecisionEntry,
  MeetingMode,
  MicPermissionState,
  RealtimeEvent,
  RoomMember,
  ScreenContent,
  ScreenNoteTheme,
  SoundEffectId,
  SyncMode,
  Vec2,
  VoiceMode,
} from '../types';
import { createId } from '../utils/id';
import { usePlannerStore } from './plannerStore';
import { realtimeManager } from './realtime/manager';

const CHAT_STORAGE_KEY_PREFIX = 'awr:chat:v2:';
let chatStorageKey = 'awr:chat:v2';
let activeMeetingPassword = '';
const PROFILE_STORAGE_KEY = 'awr:profile:v2';
const NAMETAGS_STORAGE_KEY = 'awr:nametags:v1';
const LOCAL_MEETINGS_KEY = 'awr:active-meetings:v1';

interface LocalMeetingRecord {
  createdAt: number;
  hostMemberId: string | null;
  name?: string;
  agenda?: string;
  mode?: MeetingMode;
  allowAudienceChat?: boolean;
  password?: string;
}

function loadLocalMeetings(): Record<string, LocalMeetingRecord> {
  try {
    const raw = localStorage.getItem(LOCAL_MEETINGS_KEY);
    if (raw) return JSON.parse(raw) as Record<string, LocalMeetingRecord>;
  } catch {
    // ignore
  }
  return {};
}

function saveLocalMeetings(map: Record<string, LocalMeetingRecord>): void {
  try {
    localStorage.setItem(LOCAL_MEETINGS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

void CHAT_STORAGE_KEY_PREFIX;

let lastMoveSyncAt = 0;
let pendingMovePatch: Partial<RoomMember> | null = null;
let moveFlushTimer: number | null = null;

function sendThrottledMove(selfId: string, patch: Partial<RoomMember>): void {
  const now = performance.now();
  pendingMovePatch = patch;
  if (now - lastMoveSyncAt >= 80) {
    lastMoveSyncAt = now;
    pendingMovePatch = null;
    realtimeManager.send({ type: 'member:patch', id: selfId, patch });
    return;
  }
  if (moveFlushTimer === null) {
    moveFlushTimer = window.setTimeout(() => {
      moveFlushTimer = null;
      if (pendingMovePatch) {
        lastMoveSyncAt = performance.now();
        realtimeManager.send({ type: 'member:patch', id: selfId, patch: pendingMovePatch });
        pendingMovePatch = null;
      }
    }, 85);
  }
}

export interface UserProfileChoice {
  id: string;
  name: string;
  role: string;
  division?: string;
  avatarColor: string;
  accentColor: string;
  avatarStyle: AvatarStyle;
  cosmetics?: AvatarCosmetics;
  preferredChairId?: string;
}

const DEFAULT_COSMETICS: AvatarCosmetics = {
  hairStyle: 'short',
  hairColor: 'dark',
  headwear: 'none',
  outfit: 'hoodie',
  badge: 'none',
  glasses: false,
};

export interface ToastItem {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'warning';
}

function loadChatMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(chatStorageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as ChatMessage[];
      if (Array.isArray(parsed)) return parsed.filter(isValidChatMessage);
    }
  } catch {
    // ignore
  }
  return createSeedMessages();
}

function loadShowNametags(): boolean {
  try {
    const raw = localStorage.getItem(NAMETAGS_STORAGE_KEY);
    if (raw === 'false') return false;
  } catch {
    // ignore
  }
  return true;
}

function persistChatMessages(messages: ChatMessage[]): void {
  try {
    localStorage.setItem(chatStorageKey, JSON.stringify(messages.slice(-120)));
  } catch {
    // ignore
  }
}

export function loadSavedProfile(): UserProfileChoice | null {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as UserProfileChoice;
      if (parsed?.id && parsed?.name) return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function saveProfile(profile: UserProfileChoice): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}



interface RoomStoreState {
  roomId: string;
  meetingCode: string | null;
  meetingName: string | null;
  meetingMode: MeetingMode;
  allowAudienceChat: boolean;
  screenContent: ScreenContent;
  speechBubbles: Record<string, { text: string; until: number }>;
  isPasswordProtected: boolean;
  pendingJoin: { code: string; name: string | null } | null;
  isCreatedHost: boolean;
  hostMemberId: string | null;
  isHostExitModalOpen: boolean;
  hasJoined: boolean;
  selfId: string;
  members: RoomMember[];
  messages: ChatMessage[];
  activeSpeakerId: string | null;
  typingUsers: Record<string, { name: string; until: number }>;
  syncMode: SyncMode;
  syncDetail: string;

  // Voice UI state (engine lives in src/audio/voiceEngine.ts)
  voiceMode: VoiceMode;
  pushToTalk: boolean;
  pttActive: boolean;
  micPermission: MicPermissionState;
  micError: string | null;

  // Active drawer / UI state
  isChatOpen: boolean;
  isPlannerOpen: boolean;
  isScreenFullscreen: boolean;
  plannerTab: 'board' | 'deals' | 'tasks' | 'upload' | 'write';
  isProfileModalOpen: boolean;
  isCosmeticsModalOpen: boolean;
  showNametags: boolean;
  toasts: ToastItem[];

  // Actions
  createMeeting: (options?: {
    name?: string;
    agenda?: string;
    mode?: MeetingMode;
    password?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  joinExistingMeeting: (
    code: string,
    password?: string
  ) => Promise<{ ok: boolean; error?: string; requiresPassword?: boolean; name?: string | null }>;
  enterMeetingRoom: (
    code: string,
    isHost: boolean,
    meta?: {
      name?: string | null;
      agenda?: string | null;
      mode?: MeetingMode;
      allowAudienceChat?: boolean;
      screenContent?: ScreenContent;
      hasPassword?: boolean;
      password?: string;
    }
  ) => void;
  setAllowAudienceChat: (allow: boolean) => void;
  setScreenNote: (title: string, body: string, theme: ScreenNoteTheme) => void;
  setScreenUploadContent: (content: ScreenContent) => void;
  setScreenShareActive: (presenterId: string, presenterName: string) => void;
  setScreenPage: (page: number, pageCount?: number) => void;
  setScreenPageCountLocal: (pageCount: number) => void;
  setScreenFullscreen: (open: boolean) => void;
  clearScreenContent: () => Promise<void>;
  setPendingJoin: (pending: { code: string; name: string | null } | null) => void;
  joinAsProfile: (profile: UserProfileChoice) => void;
  requestLeaveConference: () => void;
  setHostExitModalOpen: (open: boolean) => void;
  transferHostAndLeave: (newHostMemberId: string) => void;
  disbandMeeting: () => void;
  leaveConference: () => void;
  announceLeave: () => void;
  updateSelfCosmetics: (patch: Partial<AvatarCosmetics>) => void;
  setChatOpen: (open: boolean) => void;
  setPlannerOpen: (open: boolean, tab?: 'board' | 'deals' | 'tasks' | 'upload' | 'write') => void;
  setPlannerTab: (tab: 'board' | 'deals' | 'tasks' | 'upload' | 'write') => void;
  setProfileModalOpen: (open: boolean) => void;
  setCosmeticsModalOpen: (open: boolean) => void;
  toggleNametags: () => void;
  playSoundEffect: (sfx: SoundEffectId) => void;
  pushToast: (text: string, tone?: 'info' | 'success' | 'warning') => void;
  dismissToast: (id: string) => void;

  // Spatial movement
  sitInChair: (chairId: string) => void;
  walkToPoint: (point: Vec2) => void;
  nudgeSelf: (dx: number, dz: number) => void;
  flushMovementSync: () => void;
  takeStage: (memberId?: string) => void;
  returnToSeat: (memberId?: string) => void;
  toggleRaiseHand: () => void;
  lowerHandFor: (memberId: string) => void;
  callNextInQueue: () => void;

  // Voice toggles
  setVoiceMode: (mode: VoiceMode) => void;
  setPushToTalk: (enabled: boolean) => void;
  setPttActive: (active: boolean) => void;
  setMicPermission: (perm: MicPermissionState, error?: string | null) => void;
  toggleMute: () => void;
  setSelfMuted: (muted: boolean) => void;
  toggleDeafen: () => void;
  setMemberAudioLevel: (id: string, level: number, isSpeaking: boolean) => void;
  setLocalAudioPulse: (level: number, isSpeaking: boolean) => void;

  // Chat
  sendChatMessage: (text: string) => void;
  addSystemNote: (text: string) => void;
  toggleReaction: (messageId: string, emoji: string) => void;
  pinMessageAsDecision: (messageId: string) => void;
  broadcastTyping: (isTyping: boolean) => void;

  // Sync control
  connectRealtime: (tryServer?: boolean) => void;
  switchToLocalSync: () => void;
  handleRealtimeEvent: (event: RealtimeEvent) => void;
  simulatePeerPulse: (memberId: string) => void;
  setSimulatedRosterVisible: (visible: boolean) => void;
}

let lastLocalSfxAt = 0;

export const useRoomStore = create<RoomStoreState>((set, get) => {
  const pushSystemMessageLocal = (text: string, broadcast = false) => {
    const msg: ChatMessage = {
      id: createId('sys'),
      senderId: 'system',
      senderName: 'System',
      senderRole: 'War Room',
      senderColor: '#65b5ff',
      text,
      timestamp: Date.now(),
      kind: 'system',
      reactions: [],
    };
    const next = [...get().messages, msg].slice(-120);
    persistChatMessages(next);
    set({ messages: next });
    if (broadcast) {
      realtimeManager.send({ type: 'chat:add', message: msg });
    }
  };

  return {
    roomId: ROOM_ID,
    meetingCode: null,
    meetingName: null,
    meetingMode: 'conference',
    allowAudienceChat: true,
    screenContent: { kind: 'planner' },
    speechBubbles: {},
    isPasswordProtected: false,
    pendingJoin: null,
    isCreatedHost: false,
    hostMemberId: null,
    isHostExitModalOpen: false,
    hasJoined: false,
    selfId: '',
    members: [],
    messages: loadChatMessages(),
    activeSpeakerId: null,
    typingUsers: {},
    syncMode: 'connecting',
    syncDetail: 'Connecting to live server…',

    voiceMode: 'chat-only',
    pushToTalk: false,
    pttActive: false,
    micPermission: 'unknown',
    micError: null,

    isChatOpen: true,
    isPlannerOpen: false,
    isScreenFullscreen: false,
    plannerTab: 'board',
    isProfileModalOpen: true,
    isCosmeticsModalOpen: false,
    showNametags: loadShowNametags(),
    toasts: [],

    createMeeting: async (options) => {
      const name = (options?.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 40) || 'Aerolette War Room';
      const agenda = (options?.agenda ?? '').trim().replace(/\s+/g, ' ').slice(0, 200);
      const mode: MeetingMode = options?.mode === 'auditorium' ? 'auditorium' : 'conference';
      const password = (options?.password ?? '').slice(0, 64);
      const serverRes = await realtimeManager.createMeetingOnServer({
        name,
        agenda,
        mode,
        password,
      });
      if (serverRes.ok) {
        get().enterMeetingRoom(serverRes.code, true, {
          name: serverRes.name,
          agenda: serverRes.agenda,
          mode: serverRes.mode,
          allowAudienceChat: serverRes.allowAudienceChat,
          screenContent: { kind: 'planner' },
          hasPassword: serverRes.hasPassword,
          password,
        });
        return { ok: true };
      }
      if (serverRes.error !== 'local') {
        return { ok: false, error: serverRes.error };
      }
      const { generateMeetingCode } = await import('../utils/meetingCode');
      const code = generateMeetingCode();
      const raw = normalizeMeetingCode(code);
      const localMap = loadLocalMeetings();
      localMap[`awr-${raw}`] = {
        createdAt: Date.now(),
        hostMemberId: null,
        name,
        mode,
        allowAudienceChat: mode === 'conference',
        ...(agenda ? { agenda } : {}),
        ...(password ? { password } : {}),
      };
      saveLocalMeetings(localMap);
      get().enterMeetingRoom(code, true, {
        name,
        agenda,
        mode,
        allowAudienceChat: mode === 'conference',
        screenContent: { kind: 'planner' },
        hasPassword: Boolean(password),
        password,
      });
      return { ok: true };
    },

    joinExistingMeeting: async (code, password) => {
      const formatted = formatMeetingCode(code);
      const raw = normalizeMeetingCode(code);
      const roomKey = `awr-${raw}`;
      if (raw.length !== 12) {
        return { ok: false, error: 'Enter a valid 12-character meeting code.' };
      }
      const info = await realtimeManager.getMeetingInfo(formatted);
      if (info.status === 'missing') {
        return { ok: false, error: 'Meeting does not exist.' };
      }
      if (info.status === 'offline') {
        const localMap = loadLocalMeetings();
        const local = localMap[roomKey];
        if (!local) {
          return {
            ok: false,
            error: 'Server is waking up — please wait a few seconds and try again.',
          };
        }
        if (local.password) {
          if (!password) {
            return {
              ok: false,
              requiresPassword: true,
              name: local.name ?? null,
            };
          }
          if (local.password !== password) {
            return { ok: false, error: 'Incorrect password.', name: local.name ?? null };
          }
        }
        get().enterMeetingRoom(formatted, false, {
          name: local.name ?? 'Aerolette War Room',
          agenda: local.agenda ?? '',
          mode: local.mode ?? 'conference',
          allowAudienceChat: local.allowAudienceChat ?? (local.mode !== 'auditorium'),
          hasPassword: Boolean(local.password),
          password: password ?? '',
        });
        return { ok: true };
      }
      if (info.hasPassword) {
        if (!password) {
          return {
            ok: false,
            requiresPassword: true,
            name: info.name,
          };
        }
        const verdict = await realtimeManager.verifyMeetingPassword(formatted, password);
        if (verdict === 'missing') {
          return { ok: false, error: 'Meeting does not exist.' };
        }
        if (verdict === 'wrong') {
          return { ok: false, error: 'Incorrect password.', name: info.name };
        }
      }
      get().enterMeetingRoom(formatted, false, {
        name: info.name ?? 'Aerolette War Room',
        agenda: info.agenda ?? '',
        mode: info.mode,
        allowAudienceChat: info.allowAudienceChat,
        screenContent: info.screenContent,
        hasPassword: info.hasPassword,
        password: password ?? '',
      });
      return { ok: true };
    },

    enterMeetingRoom: (code, isHost, meta) => {
      const formatted = formatMeetingCode(code);
      const raw = normalizeMeetingCode(code);
      const nextRoomId = `awr-${raw}`;
      chatStorageKey = `awr:chat:v2:${nextRoomId}`;
      activeMeetingPassword = meta?.password ?? '';
      try {
        window.history.replaceState(null, '', getInviteUrl(formatted));
      } catch {
        // ignore history errors
      }
      const nextMode: MeetingMode = meta?.mode === 'auditorium' ? 'auditorium' : 'conference';
      set({
        roomId: nextRoomId,
        meetingCode: formatted,
        meetingName: meta?.name ?? (nextMode === 'auditorium' ? 'Townhall Auditorium' : 'Aerolette War Room'),
        meetingMode: nextMode,
        allowAudienceChat:
          typeof meta?.allowAudienceChat === 'boolean'
            ? meta.allowAudienceChat
            : nextMode === 'conference',
        screenContent: meta?.screenContent ?? { kind: 'planner' },
        speechBubbles: {},
        isPasswordProtected: Boolean(meta?.hasPassword),
        pendingJoin: null,
        isCreatedHost: isHost,
        hostMemberId: null,
        isHostExitModalOpen: false,
        hasJoined: false,
        members: [],
        messages: loadChatMessages(),
        typingUsers: {},
        activeSpeakerId: null,
        isProfileModalOpen: true,
        isCosmeticsModalOpen: false,
        isPlannerOpen: false,
      });
      usePlannerStore.getState().loadRoom(nextRoomId);
      // C4: Only stamp initial agenda when creating the meeting — never wipe an active room's planner on join!
      if (isHost && meta?.agenda && meta.agenda.trim()) {
        usePlannerStore.getState().setAgenda(meta.agenda.trim(), 'Host');
      }
      get().connectRealtime(false);
      if (isHost) {
        get().pushToast(`Room created: ${meta?.name ?? 'Aerolette War Room'}`, 'success');
      }
    },

    setAllowAudienceChat: (allow) => {
      const { selfId, hostMemberId, isCreatedHost } = get();
      const amHost =
        Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
      if (!amHost) return;
      set({ allowAudienceChat: allow });
      realtimeManager.send({ type: 'chat:permission', allowAudienceChat: allow });
      get().pushToast(
        allow ? 'Audience chat unlocked.' : 'Audience chat locked (Host only).',
        'info'
      );
    },

    setScreenNote: (title, body, theme) => {
      const self = get().members.find((m) => m.id === get().selfId);
      const content: ScreenContent = {
        kind: 'note',
        title: title.trim().slice(0, 140),
        body: body.slice(0, 1800),
        theme,
        updatedBy: self?.name ?? 'Team',
        updatedAt: Date.now(),
      };
      set({ screenContent: content });
      realtimeManager.send({ type: 'screen:set', content });
      get().pushToast('Note shown on the big screen!', 'success');
    },

    setScreenUploadContent: (content) => {
      set({ screenContent: content });
    },

    setScreenShareActive: (presenterId, presenterName) => {
      const content: ScreenContent = {
        kind: 'screenshare',
        presenterId,
        presenterName,
        startedAt: Date.now(),
      };
      set({ screenContent: content });
      realtimeManager.send({ type: 'screen:set', content });
    },

    setScreenPage: (page, pageCount) => {
      const { meetingMode, selfId, hostMemberId, isCreatedHost, screenContent } = get();
      if (screenContent.kind !== 'upload') return;
      const isHost =
        Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
      if (meetingMode === 'auditorium' && !isHost) return;
      const maxPages = pageCount ?? screenContent.pageCount ?? 2000;
      const clamped = Math.max(1, Math.min(maxPages, Math.floor(page)));
      set({
        screenContent: {
          ...screenContent,
          currentPage: clamped,
          ...(pageCount ? { pageCount } : {}),
        },
      });
      realtimeManager.send({
        type: 'screen:page',
        page: clamped,
        ...(pageCount ? { pageCount } : {}),
      });
    },

    setScreenPageCountLocal: (pageCount) => {
      const cur = get().screenContent;
      if (cur.kind !== 'upload' || cur.pageCount === pageCount) return;
      set({ screenContent: { ...cur, pageCount } });
    },

    setScreenFullscreen: (open) => set({ isScreenFullscreen: open }),

    clearScreenContent: async () => {
      const code = get().meetingCode;
      set({ screenContent: { kind: 'planner' } });
      realtimeManager.send({ type: 'screen:set', content: { kind: 'planner' } });
      if (code) {
        await realtimeManager.removeScreenUpload(code);
      }
      get().pushToast('Removed from screen — back to board.', 'info');
    },

    setPendingJoin: (pending) => set({ pendingJoin: pending }),

    joinAsProfile: (profile) => {
      saveProfile(profile);
      const prevSelfId = get().selfId;
      const existingNonSelf = get().members.filter(
        (m) => m.id !== prevSelfId && m.id !== profile.id && !m.isSimulated
      );

      const mode = get().meetingMode;
      const shouldBeLocalHost = get().isCreatedHost && !get().hostMemberId;
      const seatPool = mode === 'auditorium' ? AUDITORIUM_SEATS : CHAIR_SLOTS;
      const takenChairIds = new Set(existingNonSelf.map((m) => m.chairId).filter(Boolean));

      let seat: (typeof seatPool)[number] | undefined;
      let startPos: Vec2;
      let startRot: number;
      let onStage = false;

      if (mode === 'auditorium' && shouldBeLocalHost) {
        // Author/Host starts on the spacious raised wooden stage facing the 150-seat audience
        onStage = true;
        startPos = { ...AUDITORIUM_STAGE.spawnPos };
        startRot = AUDITORIUM_STAGE.spawnRotation;
      } else {
        const preferred =
          mode === 'conference' && profile.preferredChairId
            ? seatPool.find((c) => c.id === profile.preferredChairId)
            : undefined;
        seat =
          (preferred && !takenChairIds.has(preferred.id) ? preferred : undefined) ??
          seatPool.find((c) => !takenChairIds.has(c.id));

        if (mode === 'auditorium' && !seat) {
          get().pushToast('This auditorium is full (150/150 seats).', 'warning');
          return;
        }

        const overflowIdx = Math.max(0, existingNonSelf.filter((m) => !m.chairId).length);
        const overflowPos = resolveRoomCollisions(
          { x: -1.2 + (overflowIdx % 5) * 1.15, z: 5.25 },
          existingNonSelf,
          profile.id,
          null
        );
        startPos = seat ? { ...seat.position } : overflowPos;
        startRot = seat ? seat.rotation : Math.PI;
      }

      const freeColorOpt = {
        color: profile.avatarColor,
        accent: profile.accentColor,
      };

      const selfMember: RoomMember = {
        id: profile.id,
        name: profile.name,
        role: profile.role,
        division: profile.division,
        avatarColor: freeColorOpt.color,
        accentColor: freeColorOpt.accent,
        avatarStyle: profile.avatarStyle,
        cosmetics: { ...DEFAULT_COSMETICS, ...(profile.cosmetics ?? {}) },
        position: startPos,
        targetPosition: startPos,
        rotation: startRot,
        chairId: seat ? seat.id : null,
        onStage,
        isMuted: true,
        isDeafened: false,
        isSpeaking: false,
        audioLevel: 0,
        handRaisedAt: null,
        isOnline: true,
        isSelf: true,
        lastSeen: Date.now(),
      };

      const nextMembers = [selfMember, ...existingNonSelf];
      set({
        hasJoined: true,
        selfId: profile.id,
        hostMemberId: shouldBeLocalHost ? profile.id : get().hostMemberId,
        activeSpeakerId: onStage ? profile.id : get().activeSpeakerId,
        members: nextMembers,
        isProfileModalOpen: false,
      });
      if (shouldBeLocalHost) {
        const localMap = loadLocalMeetings();
        if (localMap[get().roomId]) {
          localMap[get().roomId].hostMemberId = profile.id;
          saveLocalMeetings(localMap);
        }
      }

      // Broadcast join & request latest snapshot from any other open tab/client
      if (prevSelfId && prevSelfId !== profile.id) {
        realtimeManager.send({ type: 'member:remove', id: prevSelfId });
      }
      realtimeManager.send({
        type: 'member:upsert',
        member: { ...selfMember, isSelf: false, isSimulated: false },
      });
      realtimeManager.send({ type: 'state:request', fromId: profile.id });

      pushSystemMessageLocal(
        `${profile.name} (${profile.role}) joined the War Room.`,
        true
      );
      get().pushToast(`Joined as ${profile.name}`, 'success');
    },

    requestLeaveConference: () => {
      const { selfId, hostMemberId, isCreatedHost } = get();
      const amHost =
        Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
      if (amHost) {
        // Author MUST transfer host role to someone else or disband before leaving
        set({ isHostExitModalOpen: true });
        return;
      }
      if (!window.confirm('Leave this conference room?')) return;
      get().leaveConference();
    },

    setHostExitModalOpen: (open) => set({ isHostExitModalOpen: open }),

    transferHostAndLeave: (newHostMemberId) => {
      const { selfId, members, roomId } = get();
      const target = members.find((m) => m.id === newHostMemberId && m.id !== selfId);
      if (!target) {
        get().pushToast('Select another participant to become author.', 'warning');
        return;
      }
      const sentViaSocket = realtimeManager.transferHost(newHostMemberId, (res) => {
        if (!res.ok) {
          get().pushToast(res.message || 'Could not transfer host.', 'warning');
          return;
        }
        get().leaveConference();
      });
      if (!sentViaSocket) {
        // Local multi-tab fallback
        const localMap = loadLocalMeetings();
        if (localMap[roomId]) {
          localMap[roomId].hostMemberId = newHostMemberId;
          saveLocalMeetings(localMap);
        }
        realtimeManager.send({ type: 'host:changed', hostMemberId: newHostMemberId });
        set({ hostMemberId: newHostMemberId });
        get().leaveConference();
      }
    },

    disbandMeeting: () => {
      const { roomId, selfId, hostMemberId, isCreatedHost } = get();
      const amHost =
        Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
      if (!amHost) {
        get().pushToast('Only the author can disband this meeting.', 'warning');
        return;
      }
      const sentViaSocket = realtimeManager.disbandMeeting((res) => {
        if (!res.ok) {
          get().pushToast(res.message || 'Could not disband meeting.', 'warning');
          return;
        }
        get().leaveConference();
        get().pushToast('Meeting disbanded for everyone.', 'info');
      });
      if (!sentViaSocket) {
        const localMap = loadLocalMeetings();
        delete localMap[roomId];
        saveLocalMeetings(localMap);
        realtimeManager.send({
          type: 'meeting:disbanded',
          reason: 'The host disbanded this meeting.',
        });
        get().leaveConference();
        get().pushToast('Meeting disbanded for everyone.', 'info');
      }
    },

    leaveConference: () => {
      const { selfId, activeSpeakerId } = get();
      if (moveFlushTimer !== null) {
        window.clearTimeout(moveFlushTimer);
        moveFlushTimer = null;
      }
      pendingMovePatch = null;
      if (selfId) {
        if (activeSpeakerId === selfId) {
          realtimeManager.send({ type: 'stage:set', memberId: null });
        }
        realtimeManager.send({ type: 'member:remove', id: selfId });
      }
      // H1: Always stop mic & screen capture on leave or remote disband
      leaveCleanupCallbacks.forEach((fn) => {
        try {
          fn();
        } catch {
          // ignore
        }
      });
      realtimeManager.stop();
      try {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('room');
        window.history.replaceState(null, '', cleanUrl.toString());
      } catch {
        // ignore
      }
      activeMeetingPassword = '';
      set({
        roomId: ROOM_ID,
        meetingCode: null,
        meetingName: null,
        meetingMode: 'conference',
        allowAudienceChat: true,
        screenContent: { kind: 'planner' },
        speechBubbles: {},
        isPasswordProtected: false,
        pendingJoin: null,
        isCreatedHost: false,
        hostMemberId: null,
        isHostExitModalOpen: false,
        hasJoined: false,
        selfId: '',
        members: [],
        messages: [],
        typingUsers: {},
        activeSpeakerId: null,
        voiceMode: 'chat-only',
        pushToTalk: false,
        pttActive: false,
        micPermission: 'unknown',
        micError: null,
        isProfileModalOpen: false,
        isCosmeticsModalOpen: false,
        isPlannerOpen: false,
        isScreenFullscreen: false,
      });
      get().pushToast('You left the conference.', 'info');
    },

    announceLeave: () => {
      const { selfId } = get();
      if (!selfId) return;
      realtimeManager.send({ type: 'member:remove', id: selfId });
    },

    updateSelfCosmetics: (patch) => {
      const { selfId, members } = get();
      const self = members.find((m) => m.id === selfId);
      if (!self) return;
      const nextCosmetics: AvatarCosmetics = {
        ...DEFAULT_COSMETICS,
        ...(self.cosmetics ?? {}),
        ...patch,
      };
      set({
        members: members.map((m) =>
          m.id === selfId ? { ...m, cosmetics: nextCosmetics } : m
        ),
      });
      realtimeManager.send({
        type: 'member:patch',
        id: selfId,
        patch: { cosmetics: nextCosmetics },
      });
    },

    setChatOpen: (open) => set({ isChatOpen: open }),
    setPlannerOpen: (open, tab) =>
      set((s) => ({
        isPlannerOpen: open,
        plannerTab: tab ?? s.plannerTab,
      })),
    setPlannerTab: (tab) => set({ plannerTab: tab }),
    setProfileModalOpen: (open) => {
      // During an active meeting, only cosmetics can be changed
      if (open && get().hasJoined) {
        set({ isCosmeticsModalOpen: true });
        return;
      }
      set({ isProfileModalOpen: open });
    },
    setCosmeticsModalOpen: (open) => set({ isCosmeticsModalOpen: open }),

    toggleNametags: () => {
      const next = !get().showNametags;
      try {
        localStorage.setItem(NAMETAGS_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      set({ showNametags: next });
    },

    playSoundEffect: (sfx) => {
      const now = Date.now();
      if (now - lastLocalSfxAt < 1200) return;
      lastLocalSfxAt = now;
      const self = get().members.find((m) => m.id === get().selfId);
      const byName = self?.name ?? 'Someone';
      if (!self?.isDeafened) {
        soundboard.play(sfx);
      }
      realtimeManager.send({ type: 'sfx:play', sfx, byName });
    },

    pushToast: (text, tone = 'info') => {
      const id = createId('toast');
      set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, tone }] }));
      window.setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 3400);
    },

    dismissToast: (id) =>
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    sitInChair: (chairId) => {
      if (get().meetingMode === 'auditorium') {
        get().pushToast('Seats are locked in Townhall Auditorium.', 'info');
        return;
      }
      const chair = CHAIR_SLOTS.find((c) => c.id === chairId);
      const { selfId, members, activeSpeakerId } = get();
      if (!chair || !selfId) return;

      // Block sitting on any seat occupied OR reserved by someone currently on stage
      const occupant = members.find(
        (m) => m.chairId === chairId && m.id !== selfId && m.isOnline
      );
      if (occupant) {
        get().pushToast(
          occupant.onStage
            ? `${occupant.name}'s seat is reserved while on stage.`
            : `${occupant.name} is already sitting there. Choose an empty seat.`,
          'warning'
        );
        return;
      }

      const nextMembers = members.map((m) => {
        if (m.id === selfId) {
          return {
            ...m,
            position: { ...chair.position },
            targetPosition: { ...chair.position },
            rotation: chair.rotation,
            chairId: chair.id,
            onStage: false,
            lastSeen: Date.now(),
          };
        }
        return m;
      });

      const nextSpeaker = activeSpeakerId === selfId ? null : activeSpeakerId;
      set({ members: nextMembers, activeSpeakerId: nextSpeaker });
      realtimeManager.send({
        type: 'member:patch',
        id: selfId,
        patch: {
          targetPosition: chair.position,
          rotation: chair.rotation,
          chairId: chair.id,
          onStage: false,
        },
      });
      if (activeSpeakerId === selfId) {
        realtimeManager.send({ type: 'stage:set', memberId: null });
      }
    },

    walkToPoint: (point) => {
      const { selfId, members, activeSpeakerId, meetingMode, hostMemberId, isCreatedHost } = get();
      if (!selfId) return;
      const self = members.find((m) => m.id === selfId);
      if (!self) return;

      if (meetingMode === 'auditorium') {
        const amHost =
          Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
        if (!amHost) return;
        const clampedStage: Vec2 = {
          x: Math.max(AUDITORIUM_STAGE.minX, Math.min(AUDITORIUM_STAGE.maxX, point.x)),
          z: Math.max(AUDITORIUM_STAGE.minZ, Math.min(AUDITORIUM_STAGE.maxZ, point.z)),
        };
        const dx = clampedStage.x - self.position.x;
        const dz = clampedStage.z - self.position.z;
        const rotation = Math.hypot(dx, dz) > 0.04 ? Math.atan2(dx, dz) : self.rotation;
        set({
          members: members.map((m) =>
            m.id === selfId
              ? { ...m, targetPosition: clampedStage, rotation, chairId: null, onStage: true, lastSeen: Date.now() }
              : m
          ),
        });
        realtimeManager.send({
          type: 'member:patch',
          id: selfId,
          patch: { targetPosition: clampedStage, rotation, chairId: null, onStage: true },
        });
        return;
      }

      const clamped = resolveRoomCollisions(point, members, selfId, null);

      const dx = clamped.x - self.position.x;
      const dz = clamped.z - self.position.z;
      const rotation = Math.hypot(dx, dz) > 0.04 ? Math.atan2(dx, dz) : self.rotation;

      set({
        members: members.map((m) =>
          m.id === selfId
            ? {
                ...m,
                targetPosition: clamped,
                rotation,
                chairId: null,
                onStage: false,
                lastSeen: Date.now(),
              }
            : m
        ),
        activeSpeakerId: activeSpeakerId === selfId ? null : activeSpeakerId,
      });

      realtimeManager.send({
        type: 'member:patch',
        id: selfId,
        patch: {
          targetPosition: clamped,
          rotation,
          chairId: null,
          onStage: false,
        },
      });
      if (activeSpeakerId === selfId) {
        realtimeManager.send({ type: 'stage:set', memberId: null });
      }
    },

    nudgeSelf: (dx, dz) => {
      const { selfId, members, activeSpeakerId, meetingMode, hostMemberId, isCreatedHost } = get();
      const self = members.find((m) => m.id === selfId);
      if (!self) return;

      if (meetingMode === 'auditorium') {
        const amHost =
          Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
        if (!amHost) return;
        const nextPos: Vec2 = {
          x: Math.max(AUDITORIUM_STAGE.minX, Math.min(AUDITORIUM_STAGE.maxX, self.position.x + dx)),
          z: Math.max(AUDITORIUM_STAGE.minZ, Math.min(AUDITORIUM_STAGE.maxZ, self.position.z + dz)),
        };
        const rotation = Math.hypot(dx, dz) > 0.001 ? Math.atan2(dx, dz) : self.rotation;
        set({
          members: members.map((m) =>
            m.id === selfId
              ? { ...m, position: nextPos, targetPosition: nextPos, rotation, chairId: null, onStage: true, lastSeen: Date.now() }
              : m
          ),
        });
        sendThrottledMove(selfId, {
          position: nextPos,
          targetPosition: nextPos,
          rotation,
          chairId: null,
          onStage: true,
        });
        return;
      }

      // When leaving a chair via WASD, allow sliding out of that chair's footprint only
      const nextPos = resolveRoomCollisions(
        {
          x: self.position.x + dx,
          z: self.position.z + dz,
        },
        members,
        selfId,
        self.chairId
      );
      const rotation = Math.hypot(dx, dz) > 0.001 ? Math.atan2(dx, dz) : self.rotation;
      const nextSpeaker = activeSpeakerId === selfId ? null : activeSpeakerId;

      set({
        members: members.map((m) =>
          m.id === selfId
            ? {
                ...m,
                position: nextPos,
                targetPosition: nextPos,
                rotation,
                chairId: null,
                onStage: false,
                lastSeen: Date.now(),
              }
            : m
        ),
        activeSpeakerId: nextSpeaker,
      });

      sendThrottledMove(selfId, {
        position: nextPos,
        targetPosition: nextPos,
        rotation,
        chairId: null,
        onStage: false,
      });
      if (activeSpeakerId === selfId) {
        realtimeManager.send({ type: 'stage:set', memberId: null });
      }
    },

    flushMovementSync: () => {
      const { selfId } = get();
      if (!selfId) return;
      if (moveFlushTimer !== null) {
        window.clearTimeout(moveFlushTimer);
        moveFlushTimer = null;
      }
      if (pendingMovePatch) {
        lastMoveSyncAt = performance.now();
        realtimeManager.send({ type: 'member:patch', id: selfId, patch: pendingMovePatch });
        pendingMovePatch = null;
      }
    },

    takeStage: (memberId) => {
      if (get().meetingMode === 'auditorium') {
        get().pushToast('Only the author speaks on stage in Townhall Auditorium.', 'info');
        return;
      }
      const { selfId, members, activeSpeakerId } = get();
      const targetId = memberId ?? selfId;
      if (!targetId) return;

      const targetMember = members.find((m) => m.id === targetId);
      if (!targetMember) return;

      const nextMembers = members.map((m) => {
        if (m.id === targetId) {
          return {
            ...m,
            onStage: true,
            position: { ...STAGE_POSITION },
            targetPosition: { ...STAGE_POSITION },
            rotation: STAGE_ROTATION,
            handRaisedAt: null,
            lastSeen: Date.now(),
          };
        }
        // Return previous speaker smoothly to their reserved seat or first empty seat
        if (m.id === activeSpeakerId && m.id !== targetId) {
          const taken = new Set(
            members.filter((x) => x.id !== m.id && x.isOnline).map((x) => x.chairId)
          );
          const ownSeat = CHAIR_SLOTS.find((c) => c.id === m.chairId && !taken.has(c.id));
          const freeSeat = ownSeat ?? CHAIR_SLOTS.find((c) => !taken.has(c.id));
          if (!freeSeat) {
            return { ...m, onStage: false, chairId: null };
          }
          return {
            ...m,
            onStage: false,
            chairId: freeSeat.id,
            position: { ...freeSeat.position },
            targetPosition: { ...freeSeat.position },
            rotation: freeSeat.rotation,
          };
        }
        return m;
      });

      set({ members: nextMembers, activeSpeakerId: targetId });
      realtimeManager.send({ type: 'stage:set', memberId: targetId });
      pushSystemMessageLocal(`${targetMember.name} took the speaker podium.`, true);
    },

    returnToSeat: (memberId) => {
      if (get().meetingMode === 'auditorium') {
        get().pushToast('Seats are locked in Townhall Auditorium.', 'info');
        return;
      }
      const { selfId, members, activeSpeakerId } = get();
      const targetId = memberId ?? selfId;
      if (!targetId) return;

      const member = members.find((m) => m.id === targetId);
      if (!member) return;

      const taken = new Set(
        members.filter((x) => x.id !== targetId && x.isOnline).map((x) => x.chairId)
      );
      const seat =
        CHAIR_SLOTS.find((c) => c.id === member.chairId && !taken.has(c.id)) ??
        CHAIR_SLOTS.find((c) => c.defaultOwnerId === member.id && !taken.has(c.id)) ??
        CHAIR_SLOTS.find((c) => !taken.has(c.id));

      const nextPos = seat ? { ...seat.position } : { x: 0.4, z: 5.25 };
      const nextRot = seat ? seat.rotation : Math.PI;

      set({
        members: members.map((m) =>
          m.id === targetId
            ? {
                ...m,
                onStage: false,
                chairId: seat ? seat.id : null,
                position: nextPos,
                targetPosition: nextPos,
                rotation: nextRot,
                lastSeen: Date.now(),
              }
            : m
        ),
        activeSpeakerId: activeSpeakerId === targetId ? null : activeSpeakerId,
      });

      realtimeManager.send({
        type: 'member:patch',
        id: targetId,
        patch: {
          onStage: false,
          chairId: seat ? seat.id : null,
          position: nextPos,
          targetPosition: nextPos,
          rotation: nextRot,
        },
      });
      if (activeSpeakerId === targetId) {
        realtimeManager.send({ type: 'stage:set', memberId: null });
      }
    },

    toggleRaiseHand: () => {
      const { selfId, members } = get();
      const self = members.find((m) => m.id === selfId);
      if (!self) return;

      const nextHand = self.handRaisedAt ? null : Date.now();
      set({
        members: members.map((m) =>
          m.id === selfId ? { ...m, handRaisedAt: nextHand } : m
        ),
      });
      realtimeManager.send({
        type: 'member:patch',
        id: selfId,
        patch: { handRaisedAt: nextHand },
      });
      if (nextHand) {
        pushSystemMessageLocal(`${self.name} raised a hand to speak.`, true);
      }
    },

    lowerHandFor: (memberId) => {
      set((s) => ({
        members: s.members.map((m) =>
          m.id === memberId ? { ...m, handRaisedAt: null } : m
        ),
      }));
      realtimeManager.send({
        type: 'member:patch',
        id: memberId,
        patch: { handRaisedAt: null },
      });
    },

    callNextInQueue: () => {
      const queued = get()
        .members.filter((m) => m.handRaisedAt !== null)
        .sort((a, b) => (a.handRaisedAt ?? 0) - (b.handRaisedAt ?? 0));
      if (queued.length === 0) return;
      get().takeStage(queued[0].id);
    },

    setVoiceMode: (mode) => set({ voiceMode: mode }),
    setPushToTalk: (enabled) => set({ pushToTalk: enabled, pttActive: false }),
    setPttActive: (active) => set({ pttActive: active }),
    setMicPermission: (perm, error = null) =>
      set({ micPermission: perm, micError: error }),

    toggleMute: () => {
      const { selfId, members, meetingMode, hostMemberId, isCreatedHost } = get();
      const self = members.find((m) => m.id === selfId);
      if (!self) return;
      const amHost =
        Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
      if (meetingMode === 'auditorium' && !amHost && self.isMuted) {
        get().pushToast('Only the host can speak in Townhall Auditorium.', 'warning');
        return;
      }
      get().setSelfMuted(!self.isMuted);
    },

    setSelfMuted: (muted) => {
      const { selfId, meetingMode, hostMemberId, isCreatedHost } = get();
      if (!selfId) return;
      const amHost =
        Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
      if (meetingMode === 'auditorium' && !amHost && !muted) return;
      set((s) => ({
        members: s.members.map((m) =>
          m.id === selfId
            ? {
                ...m,
                isMuted: muted,
                isSpeaking: muted ? false : m.isSpeaking,
                audioLevel: muted ? 0 : m.audioLevel,
              }
            : m
        ),
      }));
      realtimeManager.send({
        type: 'member:patch',
        id: selfId,
        patch: { isMuted: muted, isSpeaking: muted ? false : undefined },
      });
    },

    toggleDeafen: () => {
      const { selfId, members } = get();
      const self = members.find((m) => m.id === selfId);
      if (!self) return;
      const nextDeaf = !self.isDeafened;
      set((s) => ({
        members: s.members.map((m) =>
          m.id === selfId
            ? {
                ...m,
                isDeafened: nextDeaf,
                isMuted: nextDeaf ? true : m.isMuted,
                isSpeaking: nextDeaf ? false : m.isSpeaking,
              }
            : m
        ),
      }));
      realtimeManager.send({
        type: 'member:patch',
        id: selfId,
        patch: {
          isDeafened: nextDeaf,
          isMuted: nextDeaf ? true : self.isMuted,
          isSpeaking: nextDeaf ? false : self.isSpeaking,
          audioLevel: nextDeaf ? 0 : self.audioLevel,
        },
      });
    },

    setLocalAudioPulse: (level, isSpeaking) => {
      const id = get().selfId;
      if (!id) return;
      set((s) => ({
        members: s.members.map((m) =>
          m.id === id ? { ...m, audioLevel: level, isSpeaking } : m
        ),
      }));
    },

    setMemberAudioLevel: (id, level, isSpeaking) => {
      const before = get().members.find((m) => m.id === id);
      if (id === get().selfId && before && before.isSpeaking !== isSpeaking) {
        realtimeManager.send({ type: 'member:patch', id, patch: { isSpeaking, audioLevel: level } });
      }
      set((s) => {
        const target = s.members.find((m) => m.id === id);
        if (!target) return s;
        if (
          target.isSpeaking === isSpeaking &&
          Math.abs(target.audioLevel - level) < 0.04
        ) {
          return s;
        }
        return {
          members: s.members.map((m) =>
            m.id === id ? { ...m, audioLevel: level, isSpeaking } : m
          ),
        };
      });
    },

    sendChatMessage: (text) => {
      const trimmed = text.trim().slice(0, 2000);
      if (!trimmed) return;
      const { selfId, members, meetingMode, allowAudienceChat, hostMemberId, isCreatedHost } = get();
      const self = members.find((m) => m.id === selfId);
      if (!self) return;

      const amHost =
        Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
      if (meetingMode === 'auditorium' && !allowAudienceChat && !amHost) {
        get().pushToast('Chat is currently disabled by the host.', 'warning');
        return;
      }

      // Support quick slash commands for delightful meeting UX
      if (trimmed === '/stage' && meetingMode === 'conference') {
        get().takeStage();
        return;
      }
      if (trimmed === '/seat' && meetingMode === 'conference') {
        get().returnToSeat();
        return;
      }
      if (trimmed === '/hand') {
        get().toggleRaiseHand();
        return;
      }
      if (trimmed === '/plan') {
        get().setPlannerOpen(true);
        return;
      }

      const message: ChatMessage = {
        id: createId('msg'),
        senderId: self.id,
        senderName: self.name,
        senderRole: self.role,
        senderColor: self.avatarColor,
        text: trimmed,
        timestamp: Date.now(),
        kind: 'chat',
        reactions: [],
      };
      const next = [...get().messages, message].slice(-120);
      persistChatMessages(next);
      set((s) => ({
        messages: next,
        speechBubbles: {
          ...s.speechBubbles,
          [self.id]: { text: trimmed.slice(0, 120), until: Date.now() + 5500 },
        },
      }));
      realtimeManager.send({ type: 'chat:add', message });
      get().broadcastTyping(false);
    },

    addSystemNote: (text) => {
      pushSystemMessageLocal(text, true);
    },

    toggleReaction: (messageId, emoji) => {
      const { selfId } = get();
      if (!selfId) return;
      const next = get().messages.map((msg) => {
        if (msg.id !== messageId) return msg;
        const found = msg.reactions.find((r) => r.emoji === emoji);
        if (!found) {
          return {
            ...msg,
            reactions: [...msg.reactions, { emoji, userIds: [selfId] }],
          };
        }
        const has = found.userIds.includes(selfId);
        const userIds = has
          ? found.userIds.filter((u) => u !== selfId)
          : [...found.userIds, selfId];
        return {
          ...msg,
          reactions:
            userIds.length === 0
              ? msg.reactions.filter((r) => r.emoji !== emoji)
              : msg.reactions.map((r) =>
                  r.emoji === emoji ? { ...r, userIds } : r
                ),
        };
      });
      persistChatMessages(next);
      set({ messages: next });
      realtimeManager.send({ type: 'chat:react', messageId, emoji, userId: selfId });
    },

    pinMessageAsDecision: (messageId) => {
      const msg = get().messages.find((m) => m.id === messageId);
      if (!msg || msg.kind === 'system') return;
      if (msg.pinnedDecisionId) {
        get().pushToast('Already pinned to Decisions Log.', 'info');
        return;
      }

      const decision: DecisionEntry = {
        id: createId('dec'),
        text: msg.text,
        authorName: msg.senderName,
        authorRole: msg.senderRole,
        timestamp: Date.now(),
        sourceMessageId: msg.id,
      };

      const next = get().messages.map((m) =>
        m.id === messageId ? { ...m, pinnedDecisionId: decision.id } : m
      );
      persistChatMessages(next);
      set({ messages: next });

      usePlannerStore.getState().addDecision(decision, false);
      realtimeManager.send({ type: 'chat:pin', messageId, decision });
      get().pushToast('Pinned to Meeting Decisions Log!', 'success');
    },

    broadcastTyping: (isTyping) => {
      const self = get().members.find((m) => m.id === get().selfId);
      if (!self) return;
      realtimeManager.send({
        type: 'typing',
        userId: self.id,
        userName: self.name,
        isTyping,
      });
    },

    connectRealtime: (tryServer = false) => {
      realtimeManager.start(
        get().roomId,
        (event) => get().handleRealtimeEvent(event),
        (mode, detail) => {
          set({ syncMode: mode, syncDetail: detail });
          // Announce again on every (re)connect: the server forgets us on disconnect.
          const { hasJoined, selfId, members } = get();
          const self = members.find((m) => m.id === selfId);
          if (mode === 'socket' && hasJoined && self) {
            realtimeManager.send({ type: 'member:upsert', member: { ...self, isSelf: false } });
            realtimeManager.send({ type: 'state:request', fromId: selfId });
          }
        },
        tryServer,
        (err) => {
          if (err.code === 'meeting_not_found' || err.code === 'invalid_code') {
            leaveCleanupCallbacks.forEach((fn) => {
              try {
                fn();
              } catch {
                // ignore
              }
            });
            realtimeManager.stop();
            try {
              const cleanUrl = new URL(window.location.href);
              cleanUrl.searchParams.delete('room');
              window.history.replaceState(null, '', cleanUrl.toString());
            } catch {
              // ignore
            }
            set({
              meetingCode: null,
              hasJoined: false,
              selfId: '',
              members: [],
              isProfileModalOpen: false,
            });
            get().pushToast(err.message || 'Meeting does not exist.', 'warning');
            return;
          }
          if (err.code === 'wrong_password') {
            const code = get().meetingCode;
            const name = get().meetingName;
            leaveCleanupCallbacks.forEach((fn) => {
              try {
                fn();
              } catch {
                // ignore
              }
            });
            realtimeManager.stop();
            activeMeetingPassword = '';
            set({
              meetingCode: null,
              meetingName: null,
              isPasswordProtected: false,
              pendingJoin: code ? { code, name } : null,
              hasJoined: false,
              selfId: '',
              members: [],
              isProfileModalOpen: false,
            });
            get().pushToast('Incorrect password.', 'warning');
            return;
          }
          if (err.code === 'presenter_busy') {
            presenterBusyHandler?.();
            get().pushToast(err.message || 'Someone else is already presenting.', 'warning');
            return;
          }
          if (err.code === 'member_taken') {
            set({
              hasJoined: false,
              selfId: '',
              isProfileModalOpen: true,
              members: get().members.filter((m) => !m.isSelf),
            });
          }
          get().pushToast(err.message || 'Room error occurred.', 'warning');
        },
        activeMeetingPassword,
        (meta) => {
          set((s) => {
            const nextMode: MeetingMode =
              meta.mode === 'auditorium'
                ? 'auditorium'
                : meta.mode === 'conference'
                ? 'conference'
                : s.meetingMode;
            return {
              meetingMode: nextMode,
              allowAudienceChat:
                typeof meta.allowAudienceChat === 'boolean'
                  ? meta.allowAudienceChat
                  : s.allowAudienceChat,
              hostMemberId:
                typeof meta.hostMemberId === 'string' && meta.hostMemberId.length > 0
                  ? meta.hostMemberId
                  : s.hostMemberId,
              isCreatedHost: meta.isHostClient ? true : s.isCreatedHost,
            };
          });
        }
      );
    },

    switchToLocalSync: () => {
      realtimeManager.useLocalOnly();
    },

    handleRealtimeEvent: (event) => {
      const { selfId } = get();
      switch (event.type) {
        case 'member:upsert': {
          if (!isValidMember(event.member) || event.member.id === selfId) return;
          const wasPresent = get().members.some((m) => m.id === event.member.id);
          set((s) => {
            const exists = s.members.some((m) => m.id === event.member.id);
            const incoming: RoomMember = {
              ...event.member,
              cosmetics: sanitizeCosmetics(event.member.cosmetics, DEFAULT_COSMETICS),
              isSelf: false,
              isSimulated: false,
            };
            return {
              members: exists
                ? s.members.map((m) => (m.id === incoming.id ? incoming : m))
                : [...s.members, incoming],
            };
          });
          if (!wasPresent) {
            pushSystemMessageLocal(
              `${event.member.name} (${event.member.role}) joined the War Room.`,
              false
            );
          }
          break;
        }
        case 'member:patch': {
          if (event.id === selfId || typeof event.id !== 'string') return;
          const safePatch = sanitizeMemberPatch(event.patch, DEFAULT_COSMETICS);
          if (Object.keys(safePatch).length === 0) return;
          const prevMember = get().members.find((m) => m.id === event.id);
          const raisedNow =
            prevMember &&
            prevMember.handRaisedAt === null &&
            typeof safePatch.handRaisedAt === 'number';
          set((s) => ({
            members: s.members.map((m) =>
              m.id === event.id
                ? { ...m, ...safePatch, id: m.id, isSelf: m.isSelf, lastSeen: Date.now() }
                : m
            ),
          }));
          if (raisedNow && prevMember) {
            pushSystemMessageLocal(`${prevMember.name} raised their hand.`, false);
          }
          break;
        }
        case 'member:remove': {
          const departing = get().members.find((m) => m.id === event.id && !m.isSelf);
          set((s) => {
            const nextTyping = { ...s.typingUsers };
            delete nextTyping[event.id];
            return {
              members: s.members.filter((m) => m.id !== event.id || m.isSelf),
              typingUsers: nextTyping,
              activeSpeakerId: s.activeSpeakerId === event.id ? null : s.activeSpeakerId,
            };
          });
          if (departing) {
            pushSystemMessageLocal(
              `${departing.name} (${departing.role}) left the War Room.`,
              false
            );
          }
          break;
        }
        case 'stage:set': {
          if (event.memberId !== null && typeof event.memberId !== 'string') return;
          const prevSpeaker = get().activeSpeakerId;
          const nextSpeakerMember = event.memberId
            ? get().members.find((m) => m.id === event.memberId)
            : undefined;
          set((s) => ({
            activeSpeakerId: event.memberId,
            members: s.members.map((m) => {
              if (event.memberId && m.id === event.memberId) {
                return {
                  ...m,
                  onStage: true,
                  position: { ...STAGE_POSITION },
                  targetPosition: { ...STAGE_POSITION },
                  rotation: STAGE_ROTATION,
                  handRaisedAt: null,
                };
              }
              if (prevSpeaker && m.id === prevSpeaker && m.id !== event.memberId) {
                const taken = new Set(
                  s.members.filter((x) => x.id !== m.id && x.isOnline).map((x) => x.chairId)
                );
                const seat =
                  CHAIR_SLOTS.find((c) => c.id === m.chairId && !taken.has(c.id)) ??
                  CHAIR_SLOTS.find((c) => !taken.has(c.id));
                const nextPos = seat ? { ...seat.position } : { x: 0.4, z: 5.25 };
                return {
                  ...m,
                  onStage: false,
                  chairId: seat ? seat.id : null,
                  position: nextPos,
                  targetPosition: nextPos,
                  rotation: seat ? seat.rotation : Math.PI,
                };
              }
              return m;
            }),
          }));
          if (event.memberId && event.memberId !== prevSpeaker && nextSpeakerMember) {
            pushSystemMessageLocal(`${nextSpeakerMember.name} took the speaker podium.`, false);
          }
          break;
        }
        case 'chat:add': {
          if (!isValidChatMessage(event.message)) return;
          set((s) => {
            if (s.messages.some((m) => m.id === event.message.id)) return s;
            const next = [...s.messages, event.message].slice(-120);
            persistChatMessages(next);
            const nextBubbles =
              event.message.kind === 'chat'
                ? {
                    ...s.speechBubbles,
                    [event.message.senderId]: {
                      text: event.message.text.slice(0, 120),
                      until: Date.now() + 5500,
                    },
                  }
                : s.speechBubbles;
            return { messages: next, speechBubbles: nextBubbles };
          });
          break;
        }
        case 'chat:permission': {
          if (typeof event.allowAudienceChat === 'boolean') {
            set({ allowAudienceChat: event.allowAudienceChat });
          }
          break;
        }
        case 'screen:set': {
          if (isValidScreenContent(event.content)) {
            set({ screenContent: event.content });
          }
          break;
        }
        case 'screen:page': {
          const cur = get().screenContent;
          if (cur.kind !== 'upload') break;
          const nextPage = Number(event.page);
          if (!Number.isInteger(nextPage) || nextPage < 1 || nextPage > 2000) break;
          const nextCount =
            typeof event.pageCount === 'number' &&
            Number.isInteger(event.pageCount) &&
            event.pageCount >= 1 &&
            event.pageCount <= 2000
              ? event.pageCount
              : cur.pageCount;
          set({
            screenContent: {
              ...cur,
              currentPage: nextPage,
              ...(nextCount ? { pageCount: nextCount } : {}),
            },
          });
          break;
        }
        case 'chat:react': {
          if (
            typeof event.messageId !== 'string' ||
            typeof event.emoji !== 'string' ||
            event.emoji.length > 16 ||
            typeof event.userId !== 'string'
          ) {
            return;
          }
          set((s) => {
            const next = s.messages.map((msg) => {
              if (msg.id !== event.messageId) return msg;
              const found = msg.reactions.find((r) => r.emoji === event.emoji);
              if (!found) {
                return {
                  ...msg,
                  reactions: [
                    ...msg.reactions,
                    { emoji: event.emoji, userIds: [event.userId] },
                  ],
                };
              }
              const has = found.userIds.includes(event.userId);
              const userIds = has
                ? found.userIds.filter((u) => u !== event.userId)
                : [...found.userIds, event.userId];
              return {
                ...msg,
                reactions:
                  userIds.length === 0
                    ? msg.reactions.filter((r) => r.emoji !== event.emoji)
                    : msg.reactions.map((r) =>
                        r.emoji === event.emoji ? { ...r, userIds } : r
                      ),
              };
            });
            persistChatMessages(next);
            return { messages: next };
          });
          break;
        }
        case 'chat:pin': {
          if (typeof event.messageId !== 'string' || !isValidDecision(event.decision)) return;
          set((s) => {
            const next = s.messages.map((m) =>
              m.id === event.messageId
                ? { ...m, pinnedDecisionId: event.decision.id }
                : m
            );
            persistChatMessages(next);
            return { messages: next };
          });
          usePlannerStore.getState().addDecision(event.decision, false);
          break;
        }
        case 'typing': {
          if (
            event.userId === selfId ||
            typeof event.userId !== 'string' ||
            typeof event.userName !== 'string'
          ) {
            return;
          }
          set((s) => {
            const next = { ...s.typingUsers };
            if (event.isTyping) {
              next[event.userId] = {
                name: event.userName.slice(0, 80),
                until: Date.now() + 3000,
              };
            } else {
              delete next[event.userId];
            }
            return { typingUsers: next };
          });
          break;
        }
        case 'planner:replace': {
          usePlannerStore.getState().applyRemotePlanner(event.planner);
          break;
        }
        case 'planner:op': {
          usePlannerStore.getState().applyRemoteOp(event.op);
          break;
        }
        case 'state:request': {
          if (event.fromId === selfId || !get().hasJoined) return;
          realtimeManager.send({
            type: 'state:snapshot',
            targetId: event.fromId,
            members: get().members.filter((m) => !m.isSimulated),
            messages: get().messages,
            planner: usePlannerStore.getState().planner,
            activeSpeakerId: get().activeSpeakerId,
            meetingMode: get().meetingMode,
            allowAudienceChat: get().allowAudienceChat,
            screenContent: get().screenContent,
          });
          break;
        }
        case 'state:snapshot': {
          if (event.targetId !== selfId) return;
          usePlannerStore.getState().applyRemotePlanner(event.planner);
          let reassignedSeatPatch: Partial<RoomMember> | null = null;
          set((s) => {
            const merged = new Map<string, RoomMember>();
            for (const m of s.members) merged.set(m.id, m);
            if (Array.isArray(event.members)) {
              for (const remote of event.members) {
                if (!isValidMember(remote) || remote.id === selfId) continue;
                merged.set(remote.id, {
                  ...remote,
                  cosmetics: sanitizeCosmetics(remote.cosmetics, DEFAULT_COSMETICS),
                  isSelf: false,
                  isSimulated: false,
                });
              }
            }
            const mergedMsgs = [...s.messages];
            if (Array.isArray(event.messages)) {
              for (const rm of event.messages) {
                if (isValidChatMessage(rm) && !mergedMsgs.some((m) => m.id === rm.id)) {
                  mergedMsgs.push(rm);
                }
              }
            }
            mergedMsgs.sort((a, b) => a.timestamp - b.timestamp);
            persistChatMessages(mergedMsgs);
            // Re-resolve our own seat if a remote peer already holds it in the snapshot
            const effectiveMode = event.meetingMode ?? s.meetingMode;
            const seatPool = effectiveMode === 'auditorium' ? AUDITORIUM_SEATS : CHAIR_SLOTS;
            const self = merged.get(selfId);
            if (self) {
              const otherMembers = Array.from(merged.values()).filter((m) => m.id !== selfId);
              const takenSeats = new Set(otherMembers.map((m) => m.chairId).filter(Boolean));
              let updatedSelf = self;
              if (self.chairId && takenSeats.has(self.chairId)) {
                const freeSeat = seatPool.find((c) => !takenSeats.has(c.id));
                const nextPos = freeSeat ? { ...freeSeat.position } : { x: 0.4, z: 5.25 };
                updatedSelf = {
                  ...updatedSelf,
                  chairId: freeSeat ? freeSeat.id : null,
                  position: nextPos,
                  targetPosition: nextPos,
                  rotation: freeSeat ? freeSeat.rotation : Math.PI,
                };
                reassignedSeatPatch = {
                  chairId: updatedSelf.chairId,
                  position: updatedSelf.position,
                  targetPosition: updatedSelf.targetPosition,
                  rotation: updatedSelf.rotation,
                };
              }
              if (updatedSelf !== self) merged.set(selfId, updatedSelf);
            }
            return {
              members: Array.from(merged.values()),
              messages: mergedMsgs.slice(-120),
              meetingMode: effectiveMode,
              allowAudienceChat:
                typeof event.allowAudienceChat === 'boolean'
                  ? event.allowAudienceChat
                  : s.allowAudienceChat,
              screenContent: isValidScreenContent(event.screenContent)
                ? event.screenContent
                : s.screenContent,
              activeSpeakerId:
                typeof event.activeSpeakerId === 'string' || event.activeSpeakerId === null
                  ? event.activeSpeakerId
                  : s.activeSpeakerId,
            };
          });
          if (reassignedSeatPatch) {
            realtimeManager.send({
              type: 'member:patch',
              id: selfId,
              patch: reassignedSeatPatch,
            });
          }
          break;
        }
        case 'host:changed': {
          if (typeof event.hostMemberId === 'string' && event.hostMemberId.length > 0) {
            set({ hostMemberId: event.hostMemberId });
            const nextHost = get().members.find((m) => m.id === event.hostMemberId);
            if (nextHost) {
              get().pushToast(`${nextHost.name} is now the meeting author.`, 'info');
            }
          }
          break;
        }
        case 'meeting:disbanded': {
          const reason =
            typeof event.reason === 'string'
              ? event.reason
              : 'The host disbanded this meeting.';
          const localMap = loadLocalMeetings();
          delete localMap[get().roomId];
          saveLocalMeetings(localMap);
          get().leaveConference();
          get().pushToast(reason, 'warning');
          break;
        }
        case 'sfx:play': {
          if (!isValidSfx(event.sfx)) return;
          const byName = typeof event.byName === 'string' ? event.byName.slice(0, 80) : 'Someone';
          const self = get().members.find((m) => m.id === selfId);
          if (!self?.isDeafened) {
            soundboard.play(event.sfx);
          }
          get().pushToast(`${byName} played ${event.sfx}`, 'info');
          break;
        }
        case 'rtc:signal': {
          // Handled by voiceEngine via subscriber
          voiceSignalHandler?.(event);
          break;
        }
        case 'rtc:screen-signal': {
          screenSignalHandler?.(event);
          break;
        }
      }
    },

    simulatePeerPulse: (memberId) => {
      set((s) => ({
        members: s.members.map((m) =>
          m.id === memberId
            ? {
                ...m,
                isMuted: false,
                isSpeaking: true,
                audioLevel: 0.72,
              }
            : m
        ),
      }));
      window.setTimeout(() => {
        set((s) => ({
          members: s.members.map((m) =>
            m.id === memberId
              ? { ...m, isSpeaking: false, audioLevel: 0 }
              : m
          ),
        }));
      }, 2200);
    },

    setSimulatedRosterVisible: (_visible) => {
      // Disabled: only real connected users appear in the room
    },
  };
});

let voiceSignalHandler: ((event: Extract<RealtimeEvent, { type: 'rtc:signal' }>) => void) | null = null;
let screenSignalHandler:
  | ((event: Extract<RealtimeEvent, { type: 'rtc:screen-signal' }>) => void)
  | null = null;
let presenterBusyHandler: (() => void) | null = null;
const leaveCleanupCallbacks = new Set<() => void>();

export function registerPresenterBusyHandler(handler: (() => void) | null): void {
  presenterBusyHandler = handler;
}

export function registerLeaveCleanup(fn: () => void): () => void {
  leaveCleanupCallbacks.add(fn);
  return () => leaveCleanupCallbacks.delete(fn);
}

export function registerVoiceSignalHandler(
  handler: ((event: Extract<RealtimeEvent, { type: 'rtc:signal' }>) => void) | null
): void {
  voiceSignalHandler = handler;
}

export function registerScreenSignalHandler(
  handler: ((event: Extract<RealtimeEvent, { type: 'rtc:screen-signal' }>) => void) | null
): void {
  screenSignalHandler = handler;
}
