import { useState } from 'react';
import {
  Check,
  ClipboardList,
  Copy,
  Crown,
  Link2,
  Lock,
  MessageSquare,
  Server,
  Users,
  Wifi,
} from 'lucide-react';
import { usePlannerStore } from '../../store/plannerStore';
import { useRoomStore } from '../../store/roomStore';
import { realtimeManager } from '../../store/realtime/manager';
import { getInviteUrl } from '../../utils/meetingCode';

export function TopBar() {
  const [showSyncPopover, setShowSyncPopover] = useState(false);
  const [copied, setCopied] = useState(false);

  const members = useRoomStore((s) => s.members);
  const selfId = useRoomStore((s) => s.selfId);
  const hostMemberId = useRoomStore((s) => s.hostMemberId);
  const isCreatedHost = useRoomStore((s) => s.isCreatedHost);
  const meetingCode = useRoomStore((s) => s.meetingCode);
  const meetingName = useRoomStore((s) => s.meetingName);
  const isPasswordProtected = useRoomStore((s) => s.isPasswordProtected);
  const isHost = Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
  const syncMode = useRoomStore((s) => s.syncMode);
  const syncDetail = useRoomStore((s) => s.syncDetail);
  const isChatOpen = useRoomStore((s) => s.isChatOpen);
  const isPlannerOpen = useRoomStore((s) => s.isPlannerOpen);
  const agenda = usePlannerStore((s) => s.planner.agenda);

  const self = members.find((m) => m.id === selfId);

  const copyMeetingCode = async () => {
    if (!meetingCode) return;
    try {
      await navigator.clipboard.writeText(meetingCode);
      setCopied(true);
      useRoomStore.getState().pushToast(`Copied code ${meetingCode}`, 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      useRoomStore.getState().pushToast(meetingCode, 'info');
    }
  };

  const copyInviteLink = async () => {
    if (!meetingCode) return;
    const link = getInviteUrl(meetingCode);
    try {
      await navigator.clipboard.writeText(link);
      useRoomStore.getState().pushToast('Copied invite link!', 'success');
    } catch {
      useRoomStore.getState().pushToast(link, 'info');
    }
  };

  return (
    <header className="relative z-40 flex h-13 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#202431]/95 px-3 backdrop-blur-xl sm:px-4">
      {/* Brand */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/25 bg-[#fbfaf6] shadow-lg shadow-sky-500/10">
          <img
            src="/aerolette-logo.jpeg"
            alt="Aerolette logo"
            className="h-full w-full scale-[1.18] object-cover"
          />
        </div>
        <div className="min-w-0 leading-tight">
          <h1 className="font-display flex items-center gap-1.5 truncate text-sm font-semibold tracking-wide text-white">
            <span className="truncate">{meetingName || 'Aerolette War Room'}</span>
            {isPasswordProtected && (
              <Lock className="h-3 w-3 shrink-0 text-sky-300" aria-label="Password protected room" />
            )}
          </h1>
          <p className="hidden truncate text-[10px] text-slate-400 sm:block">
            Aerolette Groups • Spatial HQ
          </p>
        </div>
      </div>

      {/* Meeting Code Pill (Google Meet–style copyable 12-char code & invite link) */}
      {meetingCode && (
        <div className="flex items-center gap-1 rounded-full border border-sky-400/30 bg-sky-400/10 px-2 py-1">
          <button
            onClick={() => void copyMeetingCode()}
            title="Copy 12-character meeting code"
            className="flex items-center gap-1.5 rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-wider text-sky-200 transition hover:text-white"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-300" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-sky-300" />
            )}
            <span>{meetingCode}</span>
          </button>
          <button
            onClick={() => void copyInviteLink()}
            title="Copy direct invite link"
            className="rounded-full p-1 text-sky-300 transition hover:bg-sky-400/20 hover:text-white"
          >
            <Link2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Live Agenda Pill (opens planner) */}
      <button
        onClick={() => useRoomStore.getState().setPlannerOpen(true, 'roadmap')}
        title="Click to edit active meeting agenda & roadmap"
        className="hidden max-w-md min-w-0 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-left text-xs text-slate-200 transition hover:border-sky-400/40 hover:bg-white/[0.1] lg:flex"
      >
        <span className="shrink-0 rounded-full bg-sky-400/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
          AGENDA
        </span>
        <span className="truncate">{agenda}</span>
      </button>

      {/* Right controls */}
      <div className="flex items-center gap-1.5">
        {/* Sync Status Button */}
        <div className="relative">
          <button
            onClick={() => setShowSyncPopover((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-semibold transition ${
              syncMode === 'socket'
                ? 'border-emerald-400/35 bg-emerald-400/15 text-emerald-200'
                : 'border-white/10 bg-white/6 text-slate-300 hover:bg-white/12'
            }`}
          >
            {syncMode === 'socket' ? (
              <Server className="h-3.5 w-3.5 text-emerald-300" />
            ) : (
              <Wifi className="h-3.5 w-3.5 text-sky-300" />
            )}
            <span className="hidden sm:inline">
              {syncMode === 'socket'
                ? 'Live Server'
                : syncMode === 'connecting'
                ? 'Connecting…'
                : 'Local Sync'}
            </span>
          </button>

          {showSyncPopover && (
            <div className="animate-float-in absolute top-11 right-0 z-50 w-72 rounded-2xl border border-white/15 bg-[#232735]/98 p-3.5 shadow-2xl">
              <p className="text-xs font-semibold text-white">Realtime Sync Adapter</p>
              <p className="mt-1 text-[11px] text-slate-400">{syncDetail}</p>
              <p className="mt-2 rounded-lg bg-black/25 px-2.5 py-1.5 font-mono text-[10px] text-slate-300">
                Server: {realtimeManager.getServerUrl()}
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => {
                    useRoomStore.getState().connectRealtime(true);
                    setShowSyncPopover(false);
                  }}
                  className="flex-1 rounded-xl bg-sky-400 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-sky-300"
                >
                  Try Socket.io
                </button>
                <button
                  onClick={() => {
                    useRoomStore.getState().switchToLocalSync();
                    setShowSyncPopover(false);
                  }}
                  className="flex-1 rounded-xl border border-white/15 bg-white/5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
                >
                  Local Only
                </button>
              </div>
              <p className="mt-2 text-[10px] text-slate-500">
                Run <span className="font-mono text-slate-300">npm run server</span> for
                cross-device multiplayer &amp; WebRTC signaling.
              </p>
            </div>
          )}
        </div>

        {/* Presence Count */}
        <div className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 md:flex">
          <Users className="h-3.5 w-3.5 text-slate-400" />
          <span>{members.length}</span>
        </div>

        {/* Planner Drawer Toggle */}
        <button
          onClick={() => useRoomStore.getState().setPlannerOpen(!isPlannerOpen)}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
            isPlannerOpen
              ? 'bg-sky-400 text-slate-950'
              : 'border border-white/10 bg-white/8 text-slate-100 hover:bg-white/15'
          }`}
        >
          <ClipboardList className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Planner</span>
        </button>

        {/* Chat Drawer Toggle */}
        <button
          onClick={() => useRoomStore.getState().setChatOpen(!isChatOpen)}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
            isChatOpen
              ? 'bg-white/18 text-white ring-1 ring-white/25'
              : 'border border-white/10 bg-white/8 text-slate-100 hover:bg-white/15'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Chat</span>
        </button>

        {/* Cosmetics Button (only cosmetics are editable during a live meeting) */}
        {self && (
          <button
            onClick={() => useRoomStore.getState().setCosmeticsModalOpen(true)}
            title="Customize cosmetics (dress, hair, hairband, badge, glasses)"
            className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/6 p-0.5 pr-2.5 transition hover:border-sky-300/60"
          >
            <span
              className="flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold text-slate-950"
              style={{ backgroundColor: self.avatarColor }}
            >
              {Array.from(self.name)[0]?.toUpperCase() ?? '?'}
            </span>
            <span className="hidden max-w-[90px] truncate text-[11px] font-semibold text-white md:inline">
              {self.name}
            </span>
            {isHost && (
              <Crown className="h-3 w-3 shrink-0 text-amber-300" />
            )}
          </button>
        )}
      </div>
    </header>
  );
}
