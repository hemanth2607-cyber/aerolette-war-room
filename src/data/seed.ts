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
  minX: -8.0,
  maxX: 8.0,
  minZ: -4.8,
  maxZ: 5.8,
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
    agenda: 'Phase 1 Sprint: Lock 4 Projects/Month Engine & Jan Proposal',
    phases: [
      {
        id: 'phase-1',
        phaseNumber: 1,
        title: 'Aerolette Technologies',
        subtitle: 'Hybrid services -> productized SaaS',
        ownerId: 'hemanth',
        ownerName: 'G Hemanth',
        accentColor: '#65b5ff',
        status: 'active',
        targetMilestone: 'Hit 4 recurring/project builds per month',
        summary:
          'Deliver fast high-margin web/AI builds while packaging reusable templates and client workflows into SaaS.',
        gates: [
          {
            id: 'g1-1',
            label: 'Signed client builds per month',
            metric: '4 / month',
            checked: false,
          },
          {
            id: 'g1-2',
            label: 'Standardized discovery + proposal kit',
            metric: '100% ready',
            checked: true,
          },
          {
            id: 'g1-3',
            label: 'Productized SaaS core module shipped',
            metric: 'v1 pilot',
            checked: false,
          },
          {
            id: 'g1-4',
            label: 'Monthly net operating margin sustained',
            metric: '>= 35% x 2 mo',
            checked: false,
          },
        ],
      },
      {
        id: 'phase-2',
        phaseNumber: 2,
        title: 'Aerolette Fashion',
        subtitle: 'Limited-run drops & pre-orders',
        ownerId: 'nethra',
        ownerName: 'Nethra',
        accentColor: '#ff768a',
        status: 'planning',
        targetMilestone: 'Validate Drop #01 via 100% pre-order batch',
        summary:
          'Design cohesive small-batch apparel drops funded by pre-orders before committing inventory capital.',
        gates: [
          {
            id: 'g2-1',
            label: 'Phase 1 cashflow buffer secured',
            metric: '3 mo runway',
            checked: false,
          },
          {
            id: 'g2-2',
            label: 'Drop #01 tech packs & vendor quote',
            metric: '3 samples',
            checked: false,
          },
          {
            id: 'g2-3',
            label: 'Waitlist & pre-order demand test',
            metric: '>= 50 orders',
            checked: false,
          },
        ],
      },
      {
        id: 'phase-3',
        phaseNumber: 3,
        title: 'Aerolette Food Fleet',
        subtitle: '1 mobile truck / location pilot',
        ownerId: 'athithya',
        ownerName: 'AT UL Athithya',
        accentColor: '#ff964f',
        status: 'locked',
        targetMilestone: 'Launch single-unit pilot at high-footfall hub',
        summary:
          'Run a lean single-truck or kiosk location pilot with a tight signature menu and repeatable unit economics.',
        gates: [
          {
            id: 'g3-1',
            label: 'Permits, FSSAI & commissary checklist',
            metric: 'Approved',
            checked: false,
          },
          {
            id: 'g3-2',
            label: 'Hero menu food cost target',
            metric: '<= 32% COGS',
            checked: false,
          },
          {
            id: 'g3-3',
            label: 'Pilot location break-even trial',
            metric: '60 days positive',
            checked: false,
          },
        ],
      },
    ],
    pipeline: [
      {
        id: 'pipe-jan',
        company: 'January Prospective Client',
        contact: 'Operations Lead',
        valueLabel: 'Retainer + Build',
        stage: 'proposal',
        ownerName: 'Mukila',
        nextStep: 'Finalize scope deck & send milestone quote',
        updatedAt: now - 1000 * 60 * 32,
      },
      {
        id: 'pipe-2',
        company: 'Velvet Loom Studio',
        contact: 'Founding Partner',
        valueLabel: 'E-comm Revamp',
        stage: 'call',
        ownerName: 'G Hemanth',
        nextStep: 'Demo productized storefront starter on call',
        updatedAt: now - 1000 * 60 * 110,
      },
      {
        id: 'pipe-3',
        company: 'Kaveri Logistics Co.',
        contact: 'Managing Director',
        valueLabel: 'Internal Portal',
        stage: 'contacted',
        ownerName: 'Mukila',
        nextStep: 'Follow up with 2 case studies + call link',
        updatedAt: now - 1000 * 60 * 240,
      },
      {
        id: 'pipe-4',
        company: 'FreshCrumb Bakery',
        contact: 'Owner',
        valueLabel: 'Booking + POS Web',
        stage: 'lead',
        ownerName: 'AT UL Athithya',
        nextStep: 'Audit current ordering flow & DM mockup',
        updatedAt: now - 1000 * 60 * 360,
      },
      {
        id: 'pipe-5',
        company: 'NovaCraft Interiors',
        contact: 'Design Director',
        valueLabel: 'Phase 1 Pilot',
        stage: 'won',
        ownerName: 'G Hemanth',
        nextStep: 'Kickoff sprint & collect deposit',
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
        title: 'Ship reusable SaaS landing + client portal starter',
        assigneeName: 'G Hemanth',
        assigneeColor: '#5baeff',
        priority: 'high',
        dueLabel: 'This Fri',
        done: false,
        createdAt: now - 1000 * 60 * 180,
      },
      {
        id: 'task-2',
        title: 'Send tailored proposal to January Prospective Client',
        assigneeName: 'Mukila',
        assigneeColor: '#9f85ff',
        priority: 'high',
        dueLabel: 'Tomorrow',
        done: false,
        createdAt: now - 1000 * 60 * 140,
      },
      {
        id: 'task-3',
        title: 'Draft Drop #01 moodboard & sample vendor shortlist',
        assigneeName: 'Nethra',
        assigneeColor: '#ff768a',
        priority: 'medium',
        dueLabel: 'Next Wed',
        done: false,
        createdAt: now - 1000 * 60 * 95,
      },
      {
        id: 'task-4',
        title: 'Map 3 pilot footfall locations & food truck capex sheet',
        assigneeName: 'AT UL Athithya',
        assigneeColor: '#ff964f',
        priority: 'medium',
        dueLabel: 'Next Fri',
        done: false,
        createdAt: now - 1000 * 60 * 50,
      },
    ],
    decisions: [
      {
        id: 'dec-seed-1',
        text: 'Aerolette Technologies must prove 4 projects/month before unlocking Phase 2 inventory spend.',
        authorName: 'Mukila',
        authorRole: 'CEO',
        timestamp: now - 1000 * 60 * 48,
      },
      {
        id: 'dec-seed-2',
        text: 'All client builds reuse one modular codebase so every delivery accelerates the SaaS roadmap.',
        authorName: 'G Hemanth',
        authorRole: 'Founder & CTO',
        timestamp: now - 1000 * 60 * 22,
      },
    ],
    updatedAt: 0, // an untouched seed must never beat a real edit
    updatedBy: 'G Hemanth',
  };
}

/**
 * Start with a clean empty chat — no fake pre-written messages.
 */
export function createSeedMessages(): ChatMessage[] {
  return [];
}
