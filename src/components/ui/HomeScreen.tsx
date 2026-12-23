import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Crown,
  Loader2,
  Lock,
  Plus,
  Rocket,
  ShieldCheck,
  Sparkles,
  Video,
} from 'lucide-react';
import { useRoomStore } from '../../store/roomStore';
import { shouldUseRemoteServer } from '../../store/realtime/manager';
import { formatMeetingCode, isValidMeetingCode } from '../../utils/meetingCode';

const SHOWCASE_SLIDES = [
  {
    title: 'Host stays in control',
    body: 'Transfer author rights to another teammate or disband the room cleanly when your meeting wraps up.',
  },
  {
    title: 'Real-time 3D conference room',
    body: 'Walk around with WASD, pick from 10 seats, take the spotlight podium, and customize your avatar cosmetics live.',
  },
  {
    title: 'Shared startup whiteboard',
    body: 'Click the front wall screen anytime to edit Aerolette’s phase gates, 4/mo pipeline, tasks, and pinned decisions.',
  },
];

function formatLiveClock(date: Date): string {
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const day = date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  return `${time} • ${day}`;
}

export function HomeScreen() {
  const [codeInput, setCodeInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [clockText, setClockText] = useState(() => formatLiveClock(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => setClockText(formatLiveClock(new Date())), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const id = window.setInterval(
      () => setSlideIdx((i) => (i + 1) % SHOWCASE_SLIDES.length),
      5500
    );
    return () => window.clearInterval(id);
  }, []);

  const handleStartMeeting = async () => {
    setError(null);
    setIsCreating(true);
    try {
      const res = await useRoomStore.getState().createMeeting();
      if (!res.ok) {
        setError(res.error || 'Could not start a new meeting.');
      }
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidMeetingCode(codeInput)) {
      setError('Enter a valid 12-character code (e.g. A7K9-M2P4-X8R3).');
      return;
    }
    setError(null);
    setIsJoining(true);
    try {
      const res = await useRoomStore.getState().joinExistingMeeting(codeInput);
      if (!res.ok) {
        setError(res.error || 'Meeting does not exist.');
      }
    } finally {
      setIsJoining(false);
    }
  };

  const handleCodeChange = (val: string) => {
    setCodeInput(formatMeetingCode(val));
    if (error) setError(null);
  };

  const activeSlide = SHOWCASE_SLIDES[slideIdx];
  const remoteConfigured = shouldUseRemoteServer();

  return (
    <div className="war-scroll relative flex h-screen w-screen flex-col overflow-y-auto bg-[#1c202c] text-[#f8fafc]">
      {/* Subtle ambient sky-blue & soft indigo studio glows (Stitch design system) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/4 h-[520px] w-[620px] rounded-full bg-[#65b5ff]/10 blur-[140px]" />
        <div className="absolute right-0 -bottom-32 h-[440px] w-[540px] rounded-full bg-[#818cf8]/10 blur-[140px]" />
      </div>

      {/* Minimal Top Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-6 py-5 lg:px-10">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#65b5ff] via-blue-500 to-indigo-500 shadow-lg shadow-[#65b5ff]/20">
            <Rocket className="h-5 w-5 text-white" />
          </div>
          <div className="leading-tight">
            <span className="font-display block text-base font-semibold tracking-tight text-white">
              Aerolette War Room
            </span>
            <span className="block text-[11px] font-medium text-slate-400">
              Aerolette Groups
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden text-xs font-medium text-slate-300 md:inline">
            {clockText}
          </span>
          <span className="hidden rounded-full border border-white/10 bg-[#262b3b]/80 px-3 py-1 text-[11px] font-medium text-slate-200 backdrop-blur-md sm:inline-flex">
            Desktop HQ
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#57d1a5]/25 bg-[#57d1a5]/10 px-3 py-1 text-[11px] font-semibold text-[#8cf0ca]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#57d1a5]" />
            {remoteConfigured ? 'Sync Ready' : 'Local Ready'}
          </span>
        </div>
      </header>

      {/* Main Centered 2-Column Google Meet / Zoom Hero */}
      <main className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 items-center gap-12 px-6 py-8 lg:grid-cols-12 lg:gap-10 lg:px-10 lg:py-4">
        {/* Left Column: Action Panel */}
        <section className="flex flex-col items-start lg:col-span-6">
          <h1 className="font-display text-4xl leading-[1.12] font-bold tracking-[-0.02em] text-white sm:text-5xl">
            Spatial meetings for Aerolette Groups.
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-400">
            Walk into your 3D war room, talk in real time, and edit the startup roadmap together on the live whiteboard.
          </p>

          {/* Primary Action Row (Start + Code Input + Join) */}
          <div className="mt-8 flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              onClick={() => void handleStartMeeting()}
              disabled={isCreating || isJoining}
              className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-[#65b5ff] px-6 text-sm font-bold text-[#1c202c] shadow-lg shadow-[#65b5ff]/20 transition hover:bg-[#82c4ff] active:scale-[0.98] disabled:opacity-60"
            >
              {isCreating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4 stroke-[2.6]" />
              )}
              <span>{isCreating ? 'Creating…' : 'Start a Meeting'}</span>
            </button>

            <form
              onSubmit={(e) => void handleJoinMeeting(e)}
              className="flex min-w-0 flex-1 items-center gap-2"
            >
              <div className="relative min-w-0 flex-1">
                <Video className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  placeholder="Enter 12-char code (XXXX-XXXX-XXXX)"
                  autoComplete="off"
                  spellCheck={false}
                  className={`h-12 w-full rounded-full border bg-[#141722] pr-4 pl-10 font-mono text-xs font-semibold tracking-[0.08em] text-white placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
                    error
                      ? 'border-rose-400/70 focus:border-rose-400 focus:ring-rose-400/20'
                      : 'border-white/12 focus:border-[#65b5ff] focus:ring-[#65b5ff]/20'
                  }`}
                />
              </div>

              <button
                type="submit"
                disabled={!isValidMeetingCode(codeInput) || isJoining || isCreating}
                className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-full border border-white/12 bg-[#262b3b] px-5 text-sm font-semibold text-white transition hover:border-[#65b5ff]/50 hover:bg-[#2f3549] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isJoining && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Join</span>
              </button>
            </form>
          </div>

          {/* Inline Validation Error (e.g. "Meeting does not exist.") */}
          {error && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
              <span>{error}</span>
            </div>
          )}

          {/* Divider */}
          <div className="my-7 h-px w-full bg-white/10" />

          {/* Helper text + Compact Feature Badges */}
          <p className="text-xs text-slate-400">
            Only active meetings created by a host can be joined. Enter a valid 12-character code to connect.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#262b3b]/80 px-3 py-1.5 text-[11px] font-medium text-slate-200">
              <Crown className="h-3.5 w-3.5 text-amber-300" />
              Host Controls &amp; Disband
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#262b3b]/80 px-3 py-1.5 text-[11px] font-medium text-slate-200">
              <Lock className="h-3.5 w-3.5 text-[#65b5ff]" />
              12-Char Private Codes
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#262b3b]/80 px-3 py-1.5 text-[11px] font-medium text-slate-200">
              <ShieldCheck className="h-3.5 w-3.5 text-[#57d1a5]" />
              Live Whiteboard Planner
            </span>
          </div>
        </section>

        {/* Right Column: Elevated Stitch Showcase Card */}
        <section className="flex flex-col items-center lg:col-span-6">
          <div className="relative w-full max-w-[580px] overflow-hidden rounded-3xl border border-white/10 bg-[#262b3b] shadow-[0_24px_60px_rgba(0,0,0,0.38)]">
            <div className="relative aspect-[4/3] w-full overflow-hidden">
              <img
                src="/home-room-preview.jpg"
                alt="Aerolette War Room 3D isometric conference room preview"
                className="h-full w-full object-cover transition duration-700 hover:scale-[1.02]"
              />
              {/* Subtle vignette bottom gradient */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#1c202c]/70 to-transparent" />

              {/* Overlaid floating glass pills */}
              <div className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#1c202c]/75 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
                <Sparkles className="h-3 w-3 text-[#65b5ff]" />
                3D Spatial Room
              </div>
              <div className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#1c202c]/75 px-3 py-1 text-[11px] font-medium text-slate-100 backdrop-blur-md">
                <span className="h-1.5 w-1.5 rounded-full bg-[#57d1a5]" />
                10 Seats • Voice &amp; Chat
              </div>
            </div>
          </div>

          {/* Caption + 3-dot carousel */}
          <div className="mt-5 max-w-md text-center">
            <h2 className="font-display text-base font-semibold text-white">
              {activeSlide.title}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {activeSlide.body}
            </p>
            <div className="mt-3 flex items-center justify-center gap-2">
              {SHOWCASE_SLIDES.map((s, idx) => (
                <button
                  key={s.title}
                  onClick={() => setSlideIdx(idx)}
                  aria-label={s.title}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === slideIdx
                      ? 'w-6 bg-[#65b5ff]'
                      : 'w-1.5 bg-white/25 hover:bg-white/45'
                  }`}
                />
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="relative z-10 mx-auto w-full max-w-7xl px-6 py-4 text-center text-[11px] text-slate-500 lg:px-10">
        Aerolette Groups • Desktop &amp; laptop browsers only
      </footer>
    </div>
  );
}
