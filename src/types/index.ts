export type AvatarStyle = 'round' | 'glasses' | 'cap' | 'bun' | 'headphones';

export type HairStyle = 'short' | 'bun' | 'bob' | 'spiky' | 'curly' | 'none';
export type HairColorId = 'dark' | 'brown' | 'auburn' | 'blonde' | 'silver';
export type HeadwearId = 'none' | 'headband' | 'bow' | 'crown' | 'headphones' | 'cap';
export type OutfitId = 'hoodie' | 'dress' | 'blazer' | 'vest';
export type BadgeId = 'none' | 'flower' | 'star' | 'heart' | 'sparkle';

export interface AvatarCosmetics {
  hairStyle: HairStyle;
  hairColor: HairColorId;
  headwear: HeadwearId;
  outfit: OutfitId;
  badge: BadgeId;
  glasses: boolean;
}

export interface Vec2 {
  x: number;
  z: number;
}

export type MeetingMode = 'conference' | 'auditorium';

export type ScreenNoteTheme = 'slate' | 'light' | 'sky';

export type ScreenContent =
  | { kind: 'planner' }
  | {
      kind: 'upload';
      id: string;
      fileName: string;
      mimeType: string;
      size: number;
      url: string;
      uploadedBy: string;
      uploadedAt: number;
      pageCount?: number;
      currentPage?: number;
    }
  | {
      kind: 'note';
      title: string;
      body: string;
      theme: ScreenNoteTheme;
      updatedBy: string;
      updatedAt: number;
    }
  | {
      kind: 'screenshare';
      presenterId: string;
      presenterName: string;
      startedAt: number;
    };

export interface ChairSlot {
  id: string;
  label: string;
  position: Vec2;
  /** Optional floor/tier height for stepped auditorium seating */
  elevation?: number;
  /** Facing angle in radians (0 = +Z toward front/camera, Math.PI = -Z toward whiteboard) */
  rotation: number;
  accentColor: string;
  defaultOwnerId?: string;
}

export interface TeamPreset {
  id: string;
  name: string;
  shortName: string;
  role: string;
  division: string;
  avatarColor: string;
  accentColor: string;
  avatarStyle: AvatarStyle;
  cosmetics: AvatarCosmetics;
  preferredChairId: string;
}

export interface RoomMember {
  id: string;
  name: string;
  role: string;
  division?: string;
  avatarColor: string;
  accentColor: string;
  avatarStyle: AvatarStyle;
  cosmetics: AvatarCosmetics;
  position: Vec2;
  targetPosition: Vec2;
  rotation: number;
  chairId: string | null;
  onStage: boolean;
  isMuted: boolean;
  isDeafened: boolean;
  isSpeaking: boolean;
  audioLevel: number; // 0..1
  handRaisedAt: number | null;
  isOnline: boolean;
  isSimulated?: boolean;
  isSelf?: boolean;
  lastSeen: number;
}

export interface ChatReaction {
  emoji: string;
  userIds: string[];
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  senderColor: string;
  text: string;
  timestamp: number;
  kind: 'chat' | 'system';
  reactions: ChatReaction[];
  pinnedDecisionId?: string;
}

export type VoiceMode = 'chat-only' | 'voice';
export type MicPermissionState = 'unknown' | 'granted' | 'denied' | 'unavailable';
export type SyncMode = 'local' | 'socket' | 'connecting';

/* ---------------- Planner Models ---------------- */

export type PhaseStatus = 'planning' | 'active' | 'at-risk' | 'completed' | 'locked';

export interface PhaseGate {
  id: string;
  label: string;
  metric: string;
  checked: boolean;
}

export interface RoadmapPhase {
  id: string;
  phaseNumber: number;
  title: string;
  subtitle: string;
  ownerId: string;
  ownerName: string;
  accentColor: string;
  status: PhaseStatus;
  targetMilestone: string;
  summary: string;
  gates: PhaseGate[];
}

export type PipelineStage = 'lead' | 'contacted' | 'call' | 'proposal' | 'won';

export interface PipelineCard {
  id: string;
  company: string;
  contact: string;
  valueLabel: string;
  stage: PipelineStage;
  ownerName: string;
  nextStep: string;
  updatedAt: number;
}

export interface OutreachMath {
  outreachPerWeek: number;
  replyRatePct: number;
  proposalRatePct: number;
  closeRatePct: number;
}

export type TaskPriority = 'low' | 'medium' | 'high';

export interface TeamTask {
  id: string;
  title: string;
  assigneeName: string;
  assigneeColor: string;
  priority: TaskPriority;
  dueLabel: string;
  done: boolean;
  createdAt: number;
}

export interface DecisionEntry {
  id: string;
  text: string;
  authorName: string;
  authorRole: string;
  timestamp: number;
  sourceMessageId?: string;
}

export interface PlannerStateData {
  agenda: string;
  phases: RoadmapPhase[];
  pipeline: PipelineCard[];
  outreachMath: OutreachMath;
  tasks: TeamTask[];
  decisions: DecisionEntry[];
  updatedAt: number;
  updatedBy: string;
}

/* ---------------- Realtime Protocol ---------------- */

export interface SignalingMessage {
  roomId: string;
  fromId: string;
  toId: string;
  kind: 'offer' | 'answer' | 'ice' | 'bye';
  payload: RTCSessionDescriptionInit | RTCIceCandidateInit;
}

export type SoundEffectId = 'clap' | 'laugh' | 'cricket' | 'sadhorn';

export interface ObstacleBox {
  id: string;
  kind: 'box';
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
}

export interface ObstacleCircle {
  id: string;
  kind: 'circle';
  x: number;
  z: number;
  radius: number;
}

export type RoomObstacle = ObstacleBox | ObstacleCircle;

export type PlannerOp =
  | { kind: 'agenda'; agenda: string; by: string }
  | { kind: 'phase:add'; phase: RoadmapPhase; by: string }
  | { kind: 'phase:update'; phaseId: string; patch: Partial<Omit<RoadmapPhase, 'id' | 'gates'>>; by: string }
  | { kind: 'phase:delete'; phaseId: string; by: string }
  | { kind: 'gate:add'; phaseId: string; gate: PhaseGate; by: string }
  | { kind: 'gate:toggle'; phaseId: string; gateId: string; by: string }
  | { kind: 'gate:update'; phaseId: string; gateId: string; patch: { label?: string; metric?: string }; by: string }
  | { kind: 'gate:remove'; phaseId: string; gateId: string; by: string }
  | { kind: 'pipe:add'; card: PipelineCard; by: string }
  | { kind: 'pipe:update'; cardId: string; patch: Partial<Omit<PipelineCard, 'id'>>; by: string }
  | { kind: 'pipe:delete'; cardId: string; by: string }
  | { kind: 'math'; patch: Partial<OutreachMath>; by: string }
  | { kind: 'task:add'; task: TeamTask; by: string }
  | { kind: 'task:update'; taskId: string; patch: Partial<Omit<TeamTask, 'id' | 'createdAt'>>; by: string }
  | { kind: 'task:toggle'; taskId: string; by: string }
  | { kind: 'task:delete'; taskId: string; by: string }
  | { kind: 'decision:add'; decision: DecisionEntry }
  | { kind: 'decision:delete'; decisionId: string; by: string };

export type RealtimeEvent =
  | { type: 'member:upsert'; member: RoomMember }
  | { type: 'member:patch'; id: string; patch: Partial<RoomMember> }
  | { type: 'member:remove'; id: string }
  | { type: 'stage:set'; memberId: string | null }
  | { type: 'chat:add'; message: ChatMessage }
  | { type: 'chat:react'; messageId: string; emoji: string; userId: string }
  | { type: 'chat:pin'; messageId: string; decision: DecisionEntry }
  | { type: 'typing'; userId: string; userName: string; isTyping: boolean }
  | { type: 'planner:replace'; planner: PlannerStateData }
  | { type: 'planner:op'; op: PlannerOp }
  | { type: 'state:request'; fromId: string }
  | {
      type: 'state:snapshot';
      targetId: string;
      members: RoomMember[];
      messages: ChatMessage[];
      planner: PlannerStateData;
      activeSpeakerId: string | null;
      meetingMode?: MeetingMode;
      allowAudienceChat?: boolean;
      screenContent?: ScreenContent;
    }
  | { type: 'chat:permission'; allowAudienceChat: boolean }
  | { type: 'screen:set'; content: ScreenContent }
  | { type: 'screen:page'; page: number; pageCount?: number }
  | { type: 'host:changed'; hostMemberId: string }
  | { type: 'meeting:disbanded'; reason: string }
  | { type: 'sfx:play'; sfx: SoundEffectId; byName: string }
  | { type: 'rtc:signal'; signal: SignalingMessage }
  | { type: 'rtc:screen-signal'; signal: SignalingMessage };
