import { useState } from 'react';
import { ArrowRight, Plus, Rocket, Video } from 'lucide-react';
import { useRoomStore } from '../../store/roomStore';
import {
  formatMeetingCode,
  generateMeetingCode,
  isValidMeetingCode,
} from '../../utils/meetingCode';

interface HomeScreenProps {
  initialCode?: string;
}

export function HomeScreen({ initialCode = '' }: HomeScreenProps) {
  const [codeInput, setCodeInput] = useState(
    initialCode ? formatMeetingCode(initialCode) : ''
  );
  const [error, setError] = useState<string | null>(null);

  const handleStartMeeting = () => {
    const newCode = generateMeetingCode();
    useRoomStore.getState().enterMeetingRoom(newCode, true);
  };

  const handleJoinMeeting = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidMeetingCode(codeInput)) {
      setError('Enter a valid 12-character meeting code (e.g. A7K9-M2P4-X8R3).');
      return;
    }
    setError(null);
    useRoomStore.getState().enterMeetingRoom(formatMeetingCode(codeInput), false);
  };

  const handleCodeChange = (val: string) => {
    setCodeInput(formatMeetingCode(val));
    if (error) setError(null);
  };

  return (
    <div className="war-scroll relative flex h-screen w-screen flex-col items-center justify-center overflow-y-auto bg-[#242834] px-6 py-10 text-slate-100">
      {/* Soft ambient studio glow matching the 3D War Room palette */}
      <div className="pointer-events-none absolute -top-32 left-1/2 h-[420px] w-[680px] -translate-x-1/2 rounded-full bg-sky-500/12 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-24 right-1/4 h-[320px] w-[420px] rounded-full bg-indigo-500/12 blur-[120px]" />

      <div className="animate-float-in relative z-10 w-full max-w-md text-center">
        {/* Brand mark */}
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-500 shadow-2xl shadow-sky-500/25">
          <Rocket className="h-8 w-8 text-white" />
        </div>

        <h1 className="font-display mt-5 text-3xl font-semibold tracking-tight text-white">
          Aerolette War Room
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          3D spatial conference room for Aerolette Groups. Start a new meeting or join with a 12-character code.
        </p>

        {/* Main Card */}
        <div className="mt-8 rounded-3xl border border-white/12 bg-[#2b3040]/92 p-6 shadow-2xl backdrop-blur-xl">
          {/* Start a Meeting */}
          <button
            onClick={handleStartMeeting}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-400 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-sky-400/25 transition hover:bg-sky-300 active:scale-[0.99]"
          >
            <Plus className="h-4.5 w-4.5 stroke-[2.6]" />
            Start a Meeting
          </button>

          <div className="my-5 flex items-center gap-3 text-[11px] font-medium text-slate-500">
            <span className="h-px flex-1 bg-white/10" />
            OR JOIN WITH CODE
            <span className="h-px flex-1 bg-white/10" />
          </div>

          {/* Join a Meeting */}
          <form onSubmit={handleJoinMeeting} className="space-y-3">
            <div className="relative">
              <Video className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={codeInput}
                onChange={(e) => handleCodeChange(e.target.value)}
                placeholder="XXXX-XXXX-XXXX"
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-2xl border border-white/15 bg-[#1e222f] py-3 pr-4 pl-10 text-center font-mono text-sm font-semibold tracking-[0.14em] text-white placeholder:tracking-[0.12em] placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>

            {error && (
              <p className="text-xs font-medium text-rose-300">{error}</p>
            )}

            <button
              type="submit"
              disabled={!isValidMeetingCode(codeInput)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/8 py-3 text-sm font-semibold text-white transition hover:bg-white/14 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>Join a Meeting</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>

        <p className="mt-5 text-[11px] text-slate-500">
          Desktop &amp; laptop browsers only • 12-character codes isolate each meeting room
        </p>
      </div>
    </div>
  );
}
