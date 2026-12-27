import type {
  ChairSlot,
  ChatMessage,
  PlannerStateData,
  RoomMember,
  RoomObstacle,
  TeamPreset,
  Vec2,
} from '../types';

export const ROOM_ID = 'aerolette-war-room';

export const ROOM_BOUNDS = {
  minX: -10.5,
  maxX: 10.5,
  minZ: -4.9,
  maxZ: 7.4,
};

/**
 * Straight vertical conference table (rotated 90 degrees so the long axis runs front-to-back).
 * Generous length so all 5 chairs on each side have crisp breathing room between them.
 */
export const TABLE_CENTER: Vec2 = { x: 0.4, z: 0.72 };
export const TABLE_SIZE = { width: 2.4, length: 7.4 }; // X width, Z length
export const TABLE_HALF_EXTENTS = { x: 1.24, z: 3.74 };

export const STAGE_POSITION: Vec2 = { x: -4.65, z: -3.15 };
export const STAGE_ROTATION = 0.58; // faces toward the conference table

export const PODIUM_OFFSET = { x: 0.45, z: 0.72 };
export const CREDENZA_POS: Vec2 = { x: 6.25, z: -3.55 };
export const BALLOON_POS: Vec2 = { x: -6.15, z: -2.15 };

export const PLANT_LOCATIONS: { id: string; x: number; z: number; scale: number; pot: string; leaf: string }[] = [
  { id: 'plant-left', x: -6.95, z: -3.55, scale: 1.08, pot: '#e27d5f', leaf: '#46b084' },
  { id: 'plant-right', x: 6.95, z: 2.55, scale: 0.94, pot: '#e8e2d8', leaf: '#52bd8f' },
  { id: 'plant-corner', x: -6.45, z: 3.15, scale: 0.78, pot: '#65b5ff', leaf: '#3fa37a' },
];

/**
 * Unified collision obstacles shared by both the 3D scene and avatar movement physics.
 * Every physical floor prop has a matching hitbox here.
 */
export const ROOM_OBSTACLES: RoomObstacle[] = [
  // Conference table
  {
    id: 'table',
    kind: 'box',
    x: TABLE_CENTER.x,
    z: TABLE_CENTER.z,
    halfX: TABLE_HALF_EXTENTS.x,
    halfZ: TABLE_HALF_EXTENTS.z,
  },
  // Shorter podium lectern in front of the stage standing spot
  {
    id: 'podium',
    kind: 'box',
    x: STAGE_POSITION.x + PODIUM_OFFSET.x,
    z: STAGE_POSITION.z + PODIUM_OFFSET.z,
    halfX: 0.46,
    halfZ: 0.36,
  },
  // Right-side credenza cabinet
  {
    id: 'credenza',
    kind: 'box',
    x: CREDENZA_POS.x,
    z: CREDENZA_POS.z,
    halfX: 1.42,
    halfZ: 0.68,
  },
  // Floating orange balloon & base string
  {
    id: 'balloon',
    kind: 'circle',
    x: BALLOON_POS.x,
    z: BALLOON_POS.z,
    radius: 0.56,
  },
  // Potted plants (generous radius covering both pot rim & protruding leaves)
  ...PLANT_LOCATIONS.map((p) => ({
    id: p.id,
    kind: 'circle' as const,
    x: p.x,
    z: p.z,
    radius: 0.62 * p.scale,
  })),
];

export const AVATAR_RADIUS = 0.56;

/* ---------------- Townhall Auditorium Layout (150 Audience Seats + Raised Oak Stage) ---------------- */

export const AUDITORIUM_MAX_AUDIENCE = 150;

export const AUDITORIUM_STAGE = {
  centerX: 0,
  centerZ: -5.4,
  width: 15.2,
  depth: 5.8,
  elevation: 0.92,
  // Walkable bounds on top of the spacious wooden stage (speaker only)
  minX: -6.7,
  maxX: 6.7,
  minZ: -7.5,
  maxZ: -3.2,
  spawnPos: { x: 0, z: -5.1 },
  spawnRotation: 0, // faces +Z straight out toward the 150-seat audience
};

export const AUDITORIUM_ROWS = 10;
export const AUDITORIUM_ROW_Z_START = 0.9;
export const AUDITORIUM_ROW_Z_STEP = 2.05;
export const AUDITORIUM_TIER_STEP = 0.34;
export const AUDITORIUM_SEAT_X_SPACING = 1.42;

/**
 * 150 audience seats arranged in 10 gently tiered stadium rows × 15 seats per row:
 * [5 Left]  <stair aisle>  [5 Center]  <stair aisle>  [5 Right]
 */
function buildAuditoriumSeats(): ChairSlot[] {
  const slots: ChairSlot[] = [];
  // X centers for each block with crisp spacious stair aisles between blocks
  const xPositions: number[] = [
    // Left block (5)
    -11.84, -10.42, -9.0, -7.58, -6.16,
    // Center block (5)
    -2.84, -1.42, 0, 1.42, 2.84,
    // Right block (5)
    6.16, 7.58, 9.0, 10.42, 11.84,
  ];
  for (let r = 0; r < AUDITORIUM_ROWS; r++) {
    const z = AUDITORIUM_ROW_Z_START + r * AUDITORIUM_ROW_Z_STEP;
    const elevation = r * AUDITORIUM_TIER_STEP;
    for (let c = 0; c < xPositions.length; c++) {
      const idx = r * xPositions.length + c + 1;
      const rowLetter = String.fromCharCode(65 + r);
      slots.push({
        id: `aud-${idx}`,
        label: `${rowLetter}${c + 1}`,
        position: { x: xPositions[c], z },
        elevation,
        rotation: Math.PI, // faces -Z straight toward the center stage & big screen
        accentColor: '#5c6270',
      });
    }
  }
  return slots;
}

export const AUDITORIUM_SEATS: ChairSlot[] = buildAuditoriumSeats();

/**
 * 10 chairs arranged cleanly: 5 on the left side, 5 on the right side, zero at front/back ends.
 * Spaced 1.42 units apart (each chair w/ armrests is ~0.97) for clear gaps between every chair.
 */
const SIDE_Z = [-2.12, -0.7, 0.72, 2.14, 3.56];
const LEFT_COLORS = ['#65b5ff', '#57d1a5', '#ffc84a', '#ff7d8e', '#a78bfa'];
const RIGHT_COLORS = ['#a78bfa', '#ff9b54', '#65b5ff', '#57d1a5', '#ff7d8e'];

export const CHAIR_SLOTS: ChairSlot[] = [
  ...SIDE_Z.map((z, i) => ({
    id: `chair-left-${i + 1}`,
    label: `Left ${i + 1}`,
    position: { x: TABLE_CENTER.x - 1.98, z },
    rotation: Math.PI / 2,
    accentColor: LEFT_COLORS[i],
    defaultOwnerId: i === 0 ? 'hemanth' : i === 2 ? 'nethra' : undefined,
  })),
  ...SIDE_Z.map((z, i) => ({
    id: `chair-right-${i + 1}`,
    label: `Right ${i + 1}`,
    position: { x: TABLE_CENTER.x + 1.98, z },
    rotation: -Math.PI / 2,
    accentColor: RIGHT_COLORS[i],
    defaultOwnerId: i === 0 ? 'mukila' : i === 2 ? 'athithya' : undefined,
  })),
];

export const FOUNDING_TEAM: TeamPreset[] = [
  {
    id: 'hemanth',
    name: 'G Hemanth',
    shortName: 'Hemanth',
    role: 'Founder & CTO',
    division: 'Aerolette Technologies',
    avatarColor: '#5baeff',
    accentColor: '#cfe8ff',
    avatarStyle: 'glasses',
    cosmetics: {
      hairStyle: 'short',
      hairColor: 'dark',
      headwear: 'none',
      outfit: 'hoodie',
      badge: 'star',
      glasses: true,
    },
    preferredChairId: 'chair-left-1',
  },
  {
    id: 'mukila',
    name: 'Mukila',
    shortName: 'Mukila',
    role: 'CEO',
    division: 'Aerolette Groups',
    avatarColor: '#9f85ff',
    accentColor: '#e4dcff',
    avatarStyle: 'bun',
    cosmetics: {
      hairStyle: 'bun',
      hairColor: 'dark',
      headwear: 'headband',
      outfit: 'blazer',
      badge: 'sparkle',
      glasses: false,
    },
    preferredChairId: 'chair-right-1',
  },
  {
    id: 'nethra',
    name: 'Nethra',
    shortName: 'Nethra',
    role: 'Co-Founder & CLO',
    division: 'Fashion Lead',
    avatarColor: '#ff768a',
    accentColor: '#ffd9df',
    avatarStyle: 'headphones',
    cosmetics: {
      hairStyle: 'bob',
      hairColor: 'dark',
      headwear: 'bow',
      outfit: 'dress',
      badge: 'flower',
      glasses: false,
    },
    preferredChairId: 'chair-left-3',
  },
  {
    id: 'athithya',
    name: 'AT UL Athithya',
    shortName: 'Athithya',
    role: 'Co-Founder',
    division: 'Food Fleet Lead',
    avatarColor: '#ff964f',
    accentColor: '#ffe1c9',
    avatarStyle: 'cap',
    cosmetics: {
      hairStyle: 'spiky',
      hairColor: 'dark',
      headwear: 'cap',
      outfit: 'vest',
      badge: 'none',
      glasses: false,
    },
    preferredChairId: 'chair-right-3',
  },
  {
    id: 'parshv',
    name: 'Parshv',
    shortName: 'Parshv',
    role: 'Technical Strategist & Systems Architect',
    division: 'Architecture & Systems',
    avatarColor: '#2dd4bf',
    accentColor: '#ccfbf1',
    avatarStyle: 'glasses',
    cosmetics: {
      hairStyle: 'short',
      hairColor: 'dark',
      headwear: 'none',
      outfit: 'blazer',
      badge: 'sparkle',
      glasses: true,
    },
    preferredChairId: 'chair-left-2',
  },
];

export const AVATAR_COLOR_OPTIONS = [
  { color: '#5baeff', accent: '#cfe8ff', label: 'Sky' },
  { color: '#9f85ff', accent: '#e4dcff', label: 'Lavender' },
  { color: '#ff768a', accent: '#ffd9df', label: 'Coral' },
  { color: '#ff964f', accent: '#ffe1c9', label: 'Tangerine' },
  { color: '#57d1a5', accent: '#d2f7e9', label: 'Mint' },
  { color: '#ffc84a', accent: '#fff0c2', label: 'Sunny' },
  { color: '#f472b6', accent: '#fce7f3', label: 'Rose' },
  { color: '#2dd4bf', accent: '#ccfbf1', label: 'Teal' },
  { color: '#818cf8', accent: '#e0e7ff', label: 'Indigo' },
  { color: '#a3e635', accent: '#ecfccb', label: 'Lime' },
  { color: '#fb923c', accent: '#ffedd5', label: 'Peach' },
  { color: '#38bdf8', accent: '#e0f2fe', label: 'Aqua' },
];

export const HAIR_COLOR_HEX: Record<string, string> = {
  dark: '#2f2938',
  brown: '#5b3b2c',
  auburn: '#8a3d2b',
  blonde: '#d6ab56',
  silver: '#aeb6c9',
};

/**
 * Real-users-only room: founding team avatars only appear once they actually connect.
 */
export function createSeedMembers(_selfId: string): RoomMember[] {
  return [];
}

export function createSeedPlanner(): PlannerStateData {
  const now = Date.now();
  return {
    agenda: 'Kickoff Sprint: Align Goals, Assign Owners & Lock Launch Milestones',
    phases: [
      {
        id: 'phase-1',
        phaseNumber: 1,
        title: 'Core Product Launch',
        subtitle: 'MVP readiness -> customer pilot',
        ownerId: 'host',
        ownerName: 'Host',
        accentColor: '#0f9d8f',
        status: 'active',
        targetMilestone: 'Ship v1 to first pilot customers',
        summary:
          'Finalize the core experience, run live QA sessions, and onboard initial pilot teams smoothly.',
        gates: [
          {
            id: 'g1-1',
            label: 'Pilot customers onboarded',
            metric: '5 teams',
            checked: false,
          },
          {
            id: 'g1-2',
            label: 'Demo deck & onboarding guide ready',
            metric: '100% ready',
            checked: true,
          },
          {
            id: 'g1-3',
            label: 'Core workflow QA passed',
            metric: 'v1 release',
            checked: false,
          },
          {
            id: 'g1-4',
            label: 'Customer satisfaction benchmark met',
            metric: '>= 4.5 / 5',
            checked: false,
          },
        ],
      },
      {
        id: 'phase-2',
        phaseNumber: 2,
        title: 'Growth & Marketing',
        subtitle: 'Launch campaign & demand pipeline',
        ownerId: 'growth',
        ownerName: 'Growth Lead',
        accentColor: '#65b5ff',
        status: 'planning',
        targetMilestone: 'Validate repeatable acquisition funnel',
        summary:
          'Launch website, demo clips, and outreach sequences to convert inbound leads into active rooms.',
        gates: [
          {
            id: 'g2-1',
            label: 'Landing page & launch video live',
            metric: 'Published',
            checked: false,
          },
          {
            id: 'g2-2',
            label: 'Weekly outbound & partner demos',
            metric: '10 / week',
            checked: false,
          },
          {
            id: 'g2-3',
            label: 'Waitlist signups converted',
            metric: '>= 50 users',
            checked: false,
          },
        ],
      },
      {
        id: 'phase-3',
        phaseNumber: 3,
        title: 'Operations & Scale',
        subtitle: 'Reliability, support & expansion',
        ownerId: 'ops',
        ownerName: 'Operations Lead',
        accentColor: '#ff964f',
        status: 'locked',
        targetMilestone: 'Scale multi-room capacity smoothly',
        summary:
          'Standardize customer support, billing workflows, and infrastructure monitoring as adoption grows.',
        gates: [
          {
            id: 'g3-1',
            label: 'Support & incident playbook ready',
            metric: 'Approved',
            checked: false,
          },
          {
            id: 'g3-2',
            label: 'Uptime & latency target sustained',
            metric: '>= 99.5%',
            checked: false,
          },
          {
            id: 'g3-3',
            label: 'Monthly expansion review completed',
            metric: '60 days positive',
            checked: false,
          },
        ],
      },
    ],
    pipeline: [
      {
        id: 'pipe-1',
        company: 'Acme Ventures',
        contact: 'Operations Lead',
        valueLabel: 'Team Plan',
        stage: 'proposal',
        ownerName: 'Host',
        nextStep: 'Finalize scope deck & send quote',
        updatedAt: now - 1000 * 60 * 32,
      },
      {
        id: 'pipe-2',
        company: 'Northstar Labs',
        contact: 'Head of Product',
        valueLabel: 'Enterprise Pilot',
        stage: 'call',
        ownerName: 'Product Lead',
        nextStep: 'Run live auditorium demo on call',
        updatedAt: now - 1000 * 60 * 110,
      },
      {
        id: 'pipe-3',
        company: 'Brightline Media',
        contact: 'Creative Director',
        valueLabel: 'Studio Workspace',
        stage: 'contacted',
        ownerName: 'Growth Lead',
        nextStep: 'Follow up with 2 case studies',
        updatedAt: now - 1000 * 60 * 240,
      },
      {
        id: 'pipe-4',
        company: 'Beacon Studio',
        contact: 'Founder',
        valueLabel: 'Starter Team',
        stage: 'lead',
        ownerName: 'Operations Lead',
        nextStep: 'Share 15-min trial invite link',
        updatedAt: now - 1000 * 60 * 360,
      },
      {
        id: 'pipe-5',
        company: 'Summit Advisory',
        contact: 'Managing Partner',
        valueLabel: 'Annual License',
        stage: 'won',
        ownerName: 'Host',
        nextStep: 'Schedule onboarding kickoff',
        updatedAt: now - 1000 * 60 * 600,
      },
    ],
    outreachMath: {
      outreachPerWeek: 45,
      replyRatePct: 18,
      proposalRatePct: 40,
      closeRatePct: 31,
    },
    tasks: [
      {
        id: 'task-1',
        title: 'Finalize live demo script & walkthrough checklist',
        assigneeName: 'Host',
        assigneeColor: '#0f9d8f',
        priority: 'high',
        dueLabel: 'This Fri',
        done: false,
        createdAt: now - 1000 * 60 * 180,
      },
      {
        id: 'task-2',
        title: 'Send tailored proposal to Acme Ventures',
        assigneeName: 'Product Lead',
        assigneeColor: '#65b5ff',
        priority: 'high',
        dueLabel: 'Tomorrow',
        done: false,
        createdAt: now - 1000 * 60 * 140,
      },
      {
        id: 'task-3',
        title: 'Publish launch highlights & customer invite kit',
        assigneeName: 'Growth Lead',
        assigneeColor: '#9f85ff',
        priority: 'medium',
        dueLabel: 'Next Wed',
        done: false,
        createdAt: now - 1000 * 60 * 95,
      },
    ],
    decisions: [
      {
        id: 'dec-seed-1',
        text: 'Use the Board tab to keep everyone aligned on goals, deals, and live screen presentations.',
        authorName: 'Host',
        authorRole: 'Organizer',
        timestamp: now - 1000 * 60 * 22,
      },
    ],
    updatedAt: 0, // an untouched seed must never beat a real edit
    updatedBy: 'Host',
  };
}

/**
 * Start with a clean empty chat — no fake pre-written messages.
 */
export function createSeedMessages(): ChatMessage[] {
  return [];
}
