import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  EyeOff,
  Hand,
  LayoutDashboard,
  Mic,
  MicOff,
  Presentation,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { usePlannerStore } from '../../store/plannerStore';
import { useRoomStore } from '../../store/roomStore';
import { WarRoomScene } from './WarRoomScene';

function isTypingInInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function SpatialRoom() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<WarRoomScene | null>(null);
  const badgeElsRef = useRef<Record<string, HTMLDivElement | null>>({});
  const wbPillRef = useRef<HTMLButtonElement | null>(null);
  const hoverTooltipRef = useRef<HTMLDivElement | null>(null);

  const [webglError, setWebglError] = useState<string | null>(null);
  const [, setBubbleTick] = useState(0);

  const members = useRoomStore((s) => s.members);
  const selfId = useRoomStore((s) => s.selfId);
  const isCreatedHost = useRoomStore((s) => s.isCreatedHost);
  const meetingMode = useRoomStore((s) => s.meetingMode);
  const hostMemberId = useRoomStore((s) => s.hostMemberId);
  const activeSpeakerId = useRoomStore((s) => s.activeSpeakerId);
  const hasJoined = useRoomStore((s) => s.hasJoined);
  const showNametags = useRoomStore((s) => s.showNametags);
  const screenContent = useRoomStore((s) => s.screenContent);
  const speechBubbles = useRoomStore((s) => s.speechBubbles);
  const planner = usePlannerStore((s) => s.planner);

  const isHost =
    Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
  const isAuditoriumAudience = meetingMode === 'auditorium' && !isHost;

  // Expire Roblox-style speech bubbles smoothly without polling when idle
  useEffect(() => {
    const active = Object.values(speechBubbles).some((b) => b.until > Date.now());
    if (!active) return undefined;
    const id = window.setInterval(() => setBubbleTick((n) => n + 1), 500);
    return () => window.clearInterval(id);
  }, [speechBubbles]);

  // Initialize Three.js scene for the current meeting mode
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    try {
      const warRoom = new WarRoomScene(el, meetingMode, {
        onClickChair: (chairId) => {
          useRoomStore.getState().sitInChair(chairId);
        },
        onClickWhiteboard: () => {
          const cur = useRoomStore.getState().screenContent;
          const targetTab =
            cur.kind === 'upload' ? 'upload' : cur.kind === 'note' ? 'write' : 'board';
          useRoomStore.getState().setPlannerOpen(true, targetTab);
        },
        onClickPodium: () => {
          const room = useRoomStore.getState();
          if (room.meetingMode === 'auditorium') return;
          if (room.activeSpeakerId === room.selfId) {
            room.returnToSeat();
          } else {
            room.takeStage();
          }
        },
        onClickFloor: (pos) => {
          useRoomStore.getState().walkToPoint(pos);
        },
        onProjectedBadges: (list, wb) => {
          for (const b of list) {
            const node = badgeElsRef.current[b.id];
            if (!node) continue;
            if (b.visible) {
              node.style.opacity = '1';
              node.style.transform = `translate(-50%, -100%) translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px)`;
            } else {
              node.style.opacity = '0';
            }
          }
          const wbEl = wbPillRef.current;
          if (wbEl) {
            if (wb.visible) {
              wbEl.style.opacity = '1';
              wbEl.style.transform = `translate(-50%, -100%) translate(${wb.x.toFixed(1)}px, ${wb.y.toFixed(1)}px)`;
            } else {
              wbEl.style.opacity = '0';
            }
          }
        },
        onHoverChange: (hint) => {
          const tip = hoverTooltipRef.current;
          if (!tip) return;
          if (hint.kind) {
            tip.style.opacity = '1';
            tip.style.transform = `translate(${(hint.x + 14).toFixed(0)}px, ${(hint.y - 34).toFixed(0)}px)`;
            tip.textContent = hint.label;
          } else {
            tip.style.opacity = '0';
          }
        },
      });

      sceneRef.current = warRoom;
      const room = useRoomStore.getState();
      const amHostNow =
        Boolean(room.selfId && room.hostMemberId === room.selfId) ||
        (!room.hostMemberId && room.isCreatedHost);
      warRoom.setAudienceViewLocked(room.meetingMode === 'auditorium' && !amHostNow);
      warRoom.updateMembers(room.members, room.activeSpeakerId);
      warRoom.updateScreen(
        usePlannerStore.getState().planner,
        room.screenContent
      );

      return () => {
        warRoom.dispose();
        sceneRef.current = null;
      };
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : 'Unable to initialize 3D WebGL room.'
      );
      return undefined;
    }
  }, [meetingMode]);

  useEffect(() => {
    sceneRef.current?.setAudienceViewLocked(isAuditoriumAudience);
  }, [isAuditoriumAudience]);

  useEffect(() => {
    sceneRef.current?.updateMembers(members, activeSpeakerId);
  }, [members, activeSpeakerId]);

  useEffect(() => {
    sceneRef.current?.updateScreen(planner, screenContent);
  }, [planner, screenContent]);

  // Smooth WASD / Arrow keyboard movement loop (Host-only on stage in Auditorium!)
  useEffect(() => {
    if (!hasJoined) return;
    const pressed = new Set<string>();

    const isModalOpen = () => {
      const s = useRoomStore.getState();
      return s.isPlannerOpen || s.isCosmeticsModalOpen || s.isProfileModalOpen;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e.target) || isModalOpen()) return;
      const key = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        pressed.add(key);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (pressed.delete(key) && pressed.size === 0) {
        useRoomStore.getState().flushMovementSync();
      }
    };

    const onBlur = () => {
      if (pressed.size > 0) {
        pressed.clear();
        useRoomStore.getState().flushMovementSync();
      }
    };

    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (pressed.size > 0 && !isModalOpen()) {
        let dx = 0;
        let dz = 0;
        if (pressed.has('w') || pressed.has('arrowup')) dz -= 1;
        if (pressed.has('s') || pressed.has('arrowdown')) dz += 1;
        if (pressed.has('a') || pressed.has('arrowleft')) dx -= 1;
        if (pressed.has('d') || pressed.has('arrowright')) dx += 1;
        if (dx !== 0 || dz !== 0) {
          const len = Math.hypot(dx, dz);
          const speed = (useRoomStore.getState().meetingMode === 'auditorium' ? 5.2 : 4.2) * dt;
          useRoomStore.getState().nudgeSelf((dx / len) * speed, (dz / len) * speed);
        }
      }
      raf = requestAnimationFrame(step);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    raf = requestAnimationFrame(step);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      cancelAnimationFrame(raf);
    };
  }, [hasJoined]);

  const queueOrder = new Map<string, number>();
  members
    .filter((m) => m.handRaisedAt !== null)
    .sort((a, b) => (a.handRaisedAt ?? 0) - (b.handRaisedAt ?? 0))
    .forEach((m, i) => queueOrder.set(m.id, i + 1));

  const nowTs = Date.now();

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#2b2f3c] select-none">
      {/* Three.js Canvas Host */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Graceful WebGL fallback */}
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#282b36] p-6 text-center">
          <div className="max-w-md rounded-2xl border border-[#3e4356] bg-[#2e3241] p-6 shadow-2xl">
            <h2 className="font-display text-lg text-white">3D Canvas Unavailable</h2>
            <p className="mt-2 text-sm text-slate-300">{webglError}</p>
            <button
              onClick={() => useRoomStore.getState().setPlannerOpen(true)}
              className="mt-4 rounded-xl bg-sky-400 px-4 py-2 text-sm font-semibold text-slate-950"
            >
              Open Board &amp; Screen
            </button>
          </div>
        </div>
      )}

      {/* Subtle Floating Screen Anchor */}
      <button
        ref={wbPillRef}
        onClick={() => {
          const cur = useRoomStore.getState().screenContent;
          const tab = cur.kind === 'upload' ? 'upload' : cur.kind === 'note' ? 'write' : 'board';
          useRoomStore.getState().setPlannerOpen(true, tab);
        }}
        style={{ opacity: 0, willChange: 'transform' }}
        className="pointer-events-auto absolute top-0 left-0 flex items-center gap-1.5 rounded-full border border-teal-300/40 bg-[#1a252a]/90 px-3 py-1 text-[11px] font-semibold text-teal-200 shadow-lg backdrop-blur-md transition-colors hover:border-teal-300 hover:bg-teal-400 hover:text-slate-950"
      >
        <LayoutDashboard className="h-3 w-3" />
        {screenContent.kind === 'upload'
          ? 'Viewing Upload'
          : screenContent.kind === 'note'
          ? 'Viewing Note'
          : 'Board & Screen'}
      </button>

      {/* Projected Roblox-Style Speech Bubbles & Compact Name Tags */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {members.map((m) => {
          const qRank = queueOrder.get(m.id);
          const isActiveSpeaker = activeSpeakerId === m.id;
          const bubble = speechBubbles[m.id];
          const showBubble = bubble && bubble.until > nowTs;
          return (
            <div
              key={m.id}
              ref={(el) => {
                badgeElsRef.current[m.id] = el;
              }}
              style={{ opacity: 0, willChange: 'transform' }}
              className="pointer-events-none absolute top-0 left-0 flex flex-col items-center gap-1"
            >
              {/* Roblox-Style Floating Speech Bubble above head */}
              {showBubble && (
                <div className="animate-float-in relative mb-0.5 max-w-[210px] rounded-2xl border border-slate-200/90 bg-white px-2.5 py-1.5 text-center text-[11px] font-medium leading-snug text-slate-900 shadow-xl">
                  <span className="break-words">{bubble.text}</span>
                  <span className="absolute -bottom-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-r border-b border-slate-200/90 bg-white" />
                </div>
              )}

              {showNametags && (
                <>
                  {qRank !== undefined && (
                    <div className="flex items-center gap-0.5 rounded-full bg-amber-400 px-1.5 py-0.2 text-[9px] font-bold text-slate-950 shadow">
                      <Hand className="h-2.5 w-2.5" />#{qRank}
                    </div>
                  )}

                  {isActiveSpeaker && (
                    <div className="flex items-center gap-0.5 rounded-full bg-gradient-to-r from-amber-300 to-emerald-300 px-1.5 py-0.2 text-[8.5px] font-bold text-slate-950 shadow">
                      <Sparkles className="h-2 w-2" />
                      STAGE
                    </div>
                  )}

                  <div
                    title={`${m.name} • ${m.role}`}
                    className={`flex items-center gap-1 rounded-full border px-1.5 py-0.5 shadow-md backdrop-blur-md transition ${
                      m.isSpeaking
                        ? 'border-emerald-300 bg-emerald-950/85 ring-2 ring-emerald-400/50'
                        : m.isSelf
                        ? 'border-sky-300/60 bg-[#222736]/86'
                        : 'border-white/15 bg-[#222736]/80'
                    }`}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: m.avatarColor }}
                    />
                    <span className="max-w-[84px] truncate text-[9.5px] font-semibold leading-none text-white">
                      {m.name}
                    </span>
                    {hostMemberId === m.id && (
                      <span className="rounded bg-amber-400/25 px-1 py-0.2 text-[7.5px] font-bold text-amber-200">
                        HOST
                      </span>
                    )}
                    {m.isSpeaking ? (
                      <span className="flex items-center gap-0.5">
                        <span className="h-2 w-0.5 animate-pulse rounded-full bg-emerald-300" />
                        <span className="h-2.5 w-0.5 animate-pulse rounded-full bg-emerald-400" />
                      </span>
                    ) : m.isMuted ? (
                      <MicOff className="h-2.5 w-2.5 text-rose-400" />
                    ) : (
                      <Mic className="h-2.5 w-2.5 text-emerald-300" />
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Direct DOM-Ref Hover Tooltip */}
      <div
        ref={hoverTooltipRef}
        style={{ opacity: 0, willChange: 'transform' }}
        className="pointer-events-none absolute top-0 left-0 z-20 rounded-lg border border-white/15 bg-[#1e222f]/95 px-2.5 py-1 text-xs font-medium text-white shadow-xl backdrop-blur-md"
      />

      {/* Compact Camera Controls */}
      <div className="pointer-events-auto absolute top-3 left-3 z-10 flex items-center gap-1.5 rounded-2xl border border-white/10 bg-[#232735]/80 p-1 shadow-lg backdrop-blur-md">
        <button
          onClick={() => sceneRef.current?.resetCamera()}
          title="Reset camera angle"
          className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:bg-white/10 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5 text-sky-300" />
          <span className="hidden sm:inline">Hall View</span>
        </button>
        <button
          onClick={() => sceneRef.current?.focusStage()}
          title="Focus speaker stage"
          className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:bg-white/10 hover:text-white"
        >
          <Presentation className="h-3.5 w-3.5 text-amber-300" />
          <span className="hidden sm:inline">Stage</span>
        </button>
        <button
          onClick={() => sceneRef.current?.focusWhiteboard()}
          title="Focus big screen"
          className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:bg-white/10 hover:text-white"
        >
          <Camera className="h-3.5 w-3.5 text-emerald-300" />
          <span className="hidden sm:inline">Screen</span>
        </button>
        <div className="h-4 w-px bg-white/15" />
        <button
          onClick={() => useRoomStore.getState().toggleNametags()}
          title={showNametags ? 'Hide name tags' : 'Show name tags'}
          className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium transition ${
            showNametags
              ? 'bg-sky-400/20 text-sky-200 hover:bg-sky-400/30'
              : 'text-slate-400 hover:bg-white/10 hover:text-white'
          }`}
        >
          {showNametags ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">Tags</span>
        </button>
      </div>

      {/* Subtle Bottom-Left Controls Hint */}
      <div className="pointer-events-none absolute bottom-22 left-3 z-10 hidden items-center gap-2 rounded-xl border border-white/10 bg-[#232735]/72 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur-md md:flex">
        {meetingMode === 'auditorium' ? (
          <span>
            {isAuditoriumAudience
              ? 'Townhall Auditorium • Front-facing view toward stage & screen'
              : 'Townhall Auditorium (Host) • WASD to walk stage • Full hall camera'}
          </span>
        ) : (
          <>
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white">
              WASD
            </span>
            <span>walk</span>
            <span className="text-white/25">•</span>
            <span>Click chairs / floor / podium / screen</span>
          </>
        )}
      </div>
    </div>
  );
}
