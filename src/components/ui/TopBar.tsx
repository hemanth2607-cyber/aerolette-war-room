import { useState } from 'react';
import {
  Check,
  ClipboardList,
  Copy,
  Crown,
  Link2,
  MessageSquare,
  Rocket,
  Users,
} from 'lucide-react';
import { usePlannerStore } from '../../store/plannerStore';
import { useRoomStore } from '../../store/roomStore';
import { getInviteUrl } from '../../utils/meetingCode';

export function TopBar() {
  const [copied, setCopied] = useState(false);

  const members = useRoomStore((s) => s.members);
  const selfId = useRoomStore((s) => s.selfId);
  const hostMemberId = useRoomStore((s) => s.hostMemberId);
  const isCreatedHost = useRoomStore((s) => s.isCreatedHost);
  const meetingCode = useRoomStore((s) => s.meetingCode);
  const meetingName = useRoomStore((s) => s.meetingName);
  const meetingMode = useRoomStore((s) => s.meetingMode);
  const syncMode = useRoomStore((s) => s.syncMode);
  const isChatOpen = useRoomStore((s) => s.isChatOpen);
  const isPlannerOpen = useRoomStore((s) => s.isPlannerOpen);
  const agenda = usePlannerStore((s) => s.planner.agenda);

  const isHost = Boolean(selfId && hostMemberId === selfId) || (!hostMemberId && isCreatedHost);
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
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-sky-500 shadow-lg shadow-teal-500/20">
          <Rocket className="h-4 w-4 text-white" />
        </div>
        <div className="min-w-0 leading-tight">
          <h1 className="font-display truncate text-sm font-semibold tracking-wide text-white">
            {meetingName || 'Aerolette War Room'}
          </h1>
          <p className="hidden truncate text-[10px] text-slate-400 sm:block">
            {meetingMode === 'auditorium' ? 'Townhall Auditorium • 150 Seats' : 'Conference Room'}
          </p>
        </div>
      </div>

      {/* Meeting Code Pill */}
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

      {/* Live Agenda Pill */}
      <button
        onClick={() => useRoomStore.getState().setPlannerOpen(true, 'board')}
        title="Click to open board & screen controls"
        className="hidden max-w-xs min-w-0 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-left text-xs text-slate-200 transition hover:border-teal-400/40 hover:bg-white/[0.1] xl:flex"
      >
        <span className="shrink-0 rounded-full bg-teal-400/20 px-2 py-0.5 text-[10px] font-bold text-teal-300">
          AGENDA
        </span>
        <span className="truncate">{agenda}</span>
      </button>

      {/* Right controls */}
      <div className="flex items-center gap-1.5">
        {/* Clean always-live status dot (no Socket.io / Local toggle clutter) */}
        <div
          className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold md:flex ${
            syncMode === 'socket'
              ? 'border-emerald-400/30 bg-emerald-400/12 text-emerald-200'
              : 'border-amber-400/30 bg-amber-400/12 text-amber-200'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              syncMode === 'socket' ? 'bg-emerald-400' : 'animate-pulse bg-amber-400'
            }`}
          />
          <span>{syncMode === 'socket' ? 'Live' : 'Connecting…'}</span>
        </div>

        {/* Presence Count */}
        <div className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 sm:flex">
          <Users className="h-3.5 w-3.5 text-slate-400" />
          <span>
            {members.length}
            {meetingMode === 'auditorium' ? '/150' : ''}
          </span>
        </div>

        {/* Board / Screen Toggle */}
        <button
          onClick={() => useRoomStore.getState().setPlannerOpen(!isPlannerOpen)}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
            isPlannerOpen
              ? 'bg-teal-400 text-slate-950'
              : 'border border-white/10 bg-white/8 text-slate-100 hover:bg-white/15'
          }`}
        >
          <ClipboardList className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Board</span>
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

        {/* Cosmetics */}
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
            {isHost && <Crown className="h-3 w-3 shrink-0 text-amber-300" />}
          </button>
        )}
      </div>
    </header>
  );
}
