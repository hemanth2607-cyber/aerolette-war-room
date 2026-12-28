# Aerolette War Room

Interactive 3D spatial meeting platform built with **React, TypeScript, Vite, Tailwind CSS, Three.js, Express, and Socket.io**.

Launch either a **10-seat Conference Room** or a **150-seat Townhall Auditorium**, present live apps or multi-page documents on a shared **Smart Board**, talk over **WebRTC voice**, and chat with **floating speech bubbles** above every avatar.

---

## Features

- **Home Screen & Private Rooms (`src/components/ui/HomeScreen.tsx`)**
  - Dual dark-and-light animated horizon powered by a customized **React Bits `Lightfall`** WebGL2 background (`src/components/ui/Lightfall.tsx`).
  - Create named rooms with optional **meeting agenda**, **password protection** (async `scrypt` hashing + per-IP rate limiting), and a **12-character invite code** (`XXXX-XXXX-XXXX`).
  - Join existing rooms via code or direct `?room=XXXX-XXXX-XXXX` invite URL. Refreshing while inside a room rejoins that same meeting cleanly.
  - Author/Host controls: **Transfer Host** or **Disband**, `F5`/`Ctrl+R` + `beforeunload` warning guard, and a **15-second host grace period** + **20-second empty-room grace period** on unexpected disconnects/refreshes.

- **Two 3D Spatial Room Modes (`src/components/room/`)**
  - **Conference Room (10 seats):** Spacious clay-toy studio room with a 90° vertical conference table, 10 spaced chairs (5 left / 5 right), shorter speaker podium, unified collision hitboxes (`src/utils/collision.ts`), WASD/arrow movement, click-to-sit, and a Raise Hand stage queue.
  - **Townhall Auditorium (up to 150 seats):** Spacious tiered hall with raised warm-oak center stage, stairs, acoustic slate walls, observation booth window, ceiling light baffles, and 150 instanced seats. Audience members have locked seats and a **forward-facing camera angle** (`±43°`); the Host walks the stage, speaks, and controls whether audience chat is open or locked.
  - **Customer-Ready Join & Cosmetics:** Pick any display name, optional role (`e.g. Kumar` / `viewer`), any avatar color, outfit, hair style/shade, headwear, badge, and glasses (`ProfileModal.tsx` & `CosmeticsModal.tsx`). Mid-meeting edits stay cosmetics-only.
  - **Desktop-only guard:** Mobile devices see a clean incompatibility notice.

- **Unified Smart Board & Live Presenting**
  - **Board / Deals / Tasks (`src/components/planner/`):** Starts completely clean and empty — add your own agenda, goal cards & checklists, Kanban deals, outreach math calculator, action items, decisions, and JSON/Markdown export & import. Synced via atomic **per-item `planner:op` events** so multiple people in Conference mode can edit simultaneously without overwriting each other.
  - **Upload (`UploadTab.tsx`, `documentRenderer.ts`):** Stream binary files up to **105 MB** directly to temporary server disk storage with HTTP `Range` (`206`) streaming. Supports **PDF** (`pdfjs-dist`), **PPTX** (`jszip` XML slide + embedded image rendering), **TXT/MD** pagination, and images (`PNG/JPG/WEBP/GIF`). Includes synced **Prev / Next (`‹ / ›`)** slide arrows.
  - **Write (`WriteTab.tsx`):** Compose a formatted note (`Dark` / `White` / `Ocean` theme) directly onto the 3D screen.
  - **Present (`screenShareEngine.ts`):** Zoom/Meet-style `getDisplayMedia()` screen/app/tab sharing over a dedicated WebRTC channel (`rtc:screen-signal`) rendered live as a `THREE.VideoTexture` on the 3D Smart Board.
  - **Hover `Full Screen` Overlay (`ScreenFullscreenOverlay.tsx`):** Hover over the 3D screen in either mode to open a crisp full-viewport view with synced slide arrows (`Left`/`Right`), `Esc` to exit, audio mute toggle, and Download.

- **Voice, Soundboard & Chat (`src/audio/`, `src/components/voice/`)**
  - WebRTC two-way peer audio (`voiceEngine.ts`) with Perfect Negotiation, ICE queueing, transceiver `replaceTrack()` reuse, optional TURN server support, Push-to-Talk (`Space`), Deafen, speaking-level glow rings, and mic-free visual test pulse.
  - Real-time **Soundboard** (`public/sfx/*.mp3`: Clap, Laugh, Cricket, Sad Horn) synced across the room.
  - Collapsible right-side **Chat Drawer** with role tags, timestamps, emoji reactions, **Pin as Decision**, join/leave system notes, and **Roblox-style floating speech bubbles** above avatars' heads in both modes.

- **Security & Session Controls (`server/index.mjs`)**
  - Socket-bound identity, server-side Auditorium host-only locks on `member:upsert`, `member:patch`, `stage:set`, `planner:replace`, `planner:op`, `chat:pin`, `screen:set`, and `screen:page` (including refusing uploads/deletes whenever `hostMemberId` is `null`).
  - Per-join random **`sessionToken`** required for file upload, download, and deletion (`X-Session-Token` or `?token=`).
  - Public `GET /api/meetings/:code` never exposes `screenContent` or file URLs.
  - Server-derived chat `senderName`, `senderRole`, and `kind: 'chat'` to prevent impersonation.
  - Per-IP rate limiting on room creation, `/verify`, **and** `room:join` password checks, ghost-socket guards after async `scrypt`, 30-minute abandoned room sweeper, host-routed `state:request` (prevents snapshot floods), CSP headers (`vercel.json` & `server/index.mjs`), and `Cross-Origin-Resource-Policy: cross-origin` for canvas media.

---

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Full live server + frontend (local development)
Terminal 1 — backend sync, uploads & WebRTC signaling (`http://localhost:3001`):
```bash
npm run server
```
Terminal 2 — Vite frontend (`http://localhost:5173`):
```bash
npm run dev
```

### 3. Single-port production build
```bash
npm run typecheck
npm run build
npm run server
```
`server/index.mjs` serves `dist/`, Socket.io, and `/api/*` on a single port (`PORT`, default `3001`).

---

## Environment Variables

| Variable | Side | Purpose |
| :--- | :--- | :--- |
| `VITE_SIGNALING_URL` | Frontend (Vercel) | Backend server URL (e.g. `https://aerolette-war-room-server.onrender.com`) |
| `VITE_TURN_URL` | Frontend (optional) | TURN server URL for restrictive NATs/corporate Wi-Fi |
| `VITE_TURN_USERNAME` | Frontend (optional) | TURN username |
| `VITE_TURN_CREDENTIAL` | Frontend (optional) | TURN credential |
| `PORT` | Backend (Render) | HTTP/Socket.io port (default `3001`) |
| `CORS_ORIGIN` | Backend (Render) | Allowed frontend origin(s), comma-separated |

---

## Deployment

- **Frontend:** Vercel (`vercel.json`, auto-deploys from `main`)
- **Backend:** Render (`render.yaml`, Node `>=20`, health check `/health`, auto-deploys from `main`)
- **UI Registry:** `@react-bits` configured in `components.json` (`@/` alias in `tsconfig.json` & `vite.config.ts`)

---

## Folder Structure

```text
AWR/
├── server/
│   └── index.mjs                         # Express + Socket.io sync, auth, rate limits & 105MB streaming uploads
├── public/
│   ├── sfx/                              # Real MP3 soundboard effects
│   └── *.jpg / *.jpeg                    # Logo and HomeScreen 3D preview slides
├── src/
│   ├── audio/
│   │   ├── soundboard.ts                 # MP3 soundboard player
│   │   ├── voiceEngine.ts                # WebRTC two-way audio + speaking detector + shared RTC config
│   │   └── screenShareEngine.ts          # WebRTC live screen/app/tab presenting (VideoTexture stream)
│   ├── components/
│   │   ├── planner/                      # Board, Deals Kanban + Math, Tasks/Decisions, Upload, Write, Export
│   │   ├── room/                         # 3D Conference & Auditorium scenes, Smart Board, Full Screen overlay
│   │   ├── ui/                           # HomeScreen, Lightfall, ProfileModal, CosmeticsModal, HostExitModal, TopBar
│   │   └── voice/                        # VoiceBar (mic, PTT, Present, SFX, Leave/Disband) & ChatDrawer
│   ├── data/seed.ts                      # Room geometry, seat slots, color options & clean empty planner seed
│   ├── store/
│   │   ├── plannerStore.ts               # Zustand planner store (awr:planner:v3, debounced sync & clamping)
│   │   ├── roomStore.ts                  # Zustand room/meeting/screen/bubbles store (awr:profile:v2)
│   │   └── realtime/                     # RealtimeManager, SocketIoAdapter (per-tab sessionStorage key), LocalAdapter
│   ├── types/index.ts                    # Shared TypeScript interfaces
│   └── utils/                            # collision.ts, documentRenderer.ts, export.ts, meetingCode.ts, validate.ts
├── components.json                       # shadcn / @react-bits registry config
├── render.yaml                           # Render blueprint
└── vercel.json                           # Vercel config & CSP headers
```
