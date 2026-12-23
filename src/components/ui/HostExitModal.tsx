import { useState } from 'react';
import { Crown, LogOut, Trash2, X } from 'lucide-react';
import { voiceEngine } from '../../audio/voiceEngine';
import { useRoomStore } from '../../store/roomStore';

export function HostExitModal() {
  const isOpen = useRoomStore((s) => s.isHostExitModalOpen);
  const selfId = useRoomStore((s) => s.selfId);
  const members = useRoomStore((s) => s.members);
  const others = members.filter((m) => m.id !== selfId && m.isOnline);

  const [selectedHostId, setSelectedHostId] = useState<string>(others[0]?.id ?? '');

  if (!isOpen) return null;

  const validSelected =
    others.find((m) => m.id === selectedHostId)?.id ?? others[0]?.id ?? '';

  const handleTransferAndLeave = () => {
    if (!validSelected) return;
    voiceEngine.stopVoice();
    useRoomStore.getState().transferHostAndLeave(validSelected);
  };

  const handleDisband = () => {
    voiceEngine.stopVoice();
    useRoomStore.getState().disbandMeeting();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141720]/75 p-4 backdrop-blur-md">
      <div className="animate-float-in relative w-full max-w-md rounded-3xl border border-white/15 bg-[#252938]/98 p-6 shadow-2xl">
        <button
          onClick={() => useRoomStore.getState().setHostExitModalOpen(false)}
          title="Stay in meeting"
          className="absolute top-4 right-4 rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300 ring-1 ring-amber-400/35">
            <Crown className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              You&apos;re the Meeting Author
            </h2>
            <p className="text-xs text-slate-400">
              {others.length > 0
                ? 'Pass author control to someone else before leaving, or disband the meeting.'
                : 'No one else is in the room. Disband to close this meeting.'}
            </p>
          </div>
        </div>

        {others.length > 0 && (
          <div className="mt-5 space-y-2.5">
            <p className="text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
              Choose New Author
            </p>
            <div className="war-scroll max-h-44 space-y-1.5 overflow-y-auto pr-1">
              {others.map((m) => {
                const active = m.id === validSelected;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedHostId(m.id)}
                    className={`flex w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left transition ${
                      active
                        ? 'border-sky-400 bg-sky-400/15 ring-1 ring-sky-400/30'
                        : 'border-white/10 bg-[#2d3242] hover:border-white/25'
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-slate-950"
                      style={{ backgroundColor: m.avatarColor }}
                    >
                      {Array.from(m.name)[0]?.toUpperCase() ?? '?'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-white">{m.name}</p>
                      <p className="truncate text-[10px] text-slate-400">{m.role}</p>
                    </div>
                    {active && (
                      <span className="rounded-full bg-sky-400/20 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                        Selected
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              onClick={handleTransferAndLeave}
              disabled={!validSelected}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-400 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-sky-300 disabled:opacity-40"
            >
              <LogOut className="h-4 w-4" />
              Make Author &amp; Leave
            </button>
          </div>
        )}

        <div className="mt-3 flex flex-col gap-2">
          <button
            onClick={handleDisband}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-400/40 bg-rose-500/20 py-2.5 text-sm font-bold text-rose-200 transition hover:bg-rose-500 hover:text-white"
          >
            <Trash2 className="h-4 w-4" />
            Disband Meeting for Everyone
          </button>

          <button
            onClick={() => useRoomStore.getState().setHostExitModalOpen(false)}
            className="w-full rounded-2xl border border-white/10 bg-white/6 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/12 hover:text-white"
          >
            Stay in Meeting
          </button>
        </div>
      </div>
    </div>
  );
}
