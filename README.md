# Aerolette War Room

Interactive 3D spatial conference room for the **Aerolette Groups** founding team—styled with soft rounded clay/toy 3D props in Three.js, Discord-style voice & stage controls, and a live editable startup planning board.

## What's Inside

- **Clay-Toy 3D Spatial Conference Room (`src/components/room/`)**
  - Rounded beveled furniture & miniature props inspired by a soft matte-satin studio diorama (sky-blue laptop, yellow desk lamp, red-and-blue Aerolette rocket, globe, pastel highlighters, water pitcher, red notebook, calculator, rubber duck, potted plants, floating orange balloon, live wall clock).
  - Click any **chair** (or use **WASD / Arrow keys**) to walk smoothly and sit down.
  - Click **Take Stage** (or the **podium**) to walk up, turn toward the room, and activate the spotlight + speaking pulse ring.
  - **Raise Hand** queue lets teammates line up in order and be brought to the podium one by one.
  - Live dynamic **Front Wall Whiteboard** reflecting your agenda, phase gate progress, pipeline stats, open tasks, and pinned decisions—click it to edit the Planner.
- **Voice & Chat (`src/audio/`, `src/components/voice/`)**
  - Floating bottom bar with **Chat-Only / Voice-Enabled** mode toggle, **Mic Mute**, **Push-to-Talk (Space)**, **Deafen**, **Take Stage**, **Raise Hand Queue**, and a **Test Ring** pulse button for mic-free testing.
  - WebRTC peer-to-peer audio mesh + Web Audio API speaking-level detector with graceful permission fallback.
  - Collapsible right-side chat drawer with timestamps, role tags, emoji reactions, typing indicator, slash commands (`/stage`, `/seat`, `/hand`, `/plan`), and **Pin as Decision**.
- **Live Editable Startup Planner (`src/components/planner/`)**
  - **Roadmap & Phase Gates:** Aerolette Technologies (Phase 1), Fashion (Phase 2 — Nethra), Food Fleet (Phase 3 — AT UL Athithya) with editable owners, statuses, milestones, and numeric go/no-go gates.
  - **4-Projects/Month Pipeline Board:** Drag-and-drop Kanban (`Lead → Contacted → Call → Proposal → Won`) with quick-move buttons, add/edit/delete cards (includes `January Prospective Client`), and an interactive **Outreach Math Calculator**.
  - **Team Tasks & Decisions Log:** Action items across Hemanth, Mukila, Nethra, and Athithya plus auto-collected pinned decisions.
  - **Export / Import:** One-click Copy Markdown, download `.md` or `.json`, and import `.json` to restore a session.
- **Dual-Mode Realtime Sync (`src/store/realtime/`)**
  - Works out of the box with zero backend via `BroadcastChannel` (multi-tab instant sync) + `localStorage` persistence.
  - Optional Node.js + Socket.io server (`server/index.mjs`) for multi-device multiplayer sync and WebRTC signaling.

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Frontend-only demo mode (instant multi-tab sync)
```bash
npm run dev
```
Open `http://localhost:5173`. You can open a second tab to test live multi-tab avatar movement, stage handoffs, chat, reactions, pinned decisions, and planner edits immediately.

### 3. Full multiplayer + WebRTC mode
Run the Socket.io sync & signaling server in one terminal:
```bash
npm run server
```
Run the frontend in a second terminal:
```bash
npm run dev
```
Then click the **Local Sync** pill in the top bar and choose **Try Socket.io** (or set `VITE_SIGNALING_URL=http://your-host:3001` before starting Vite so clients connect automatically).

## Build & Type Check
```bash
npm run typecheck
npm run build
npm run preview
```

## Folder Structure
```text
AWR/
├── server/index.mjs              # Node.js + Socket.io sync & WebRTC signaling server
└── src/
    ├── audio/voiceEngine.ts      # WebRTC P2P mesh + Web Audio API speaking detector
    ├── components/
    │   ├── planner/              # Roadmap, Pipeline Kanban + Math Calc, Tasks & Decisions, Export
    │   ├── room/                 # Three.js clay-toy scene, props, whiteboard texture, avatars
    │   ├── ui/                   # TopBar and Founding Team / Custom Profile Modal
    │   └── voice/                # Floating VoiceBar and collapsible ChatDrawer
    ├── data/seed.ts              # Founding team, chair slots, and Aerolette plan seed
    ├── store/                    # Zustand stores + RealtimeAdapter (local + socket)
    ├── types/index.ts            # Shared TypeScript interfaces
    └── utils/                    # Export/import formatters and helpers
```
