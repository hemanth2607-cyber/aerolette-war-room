import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useRoomStore } from '../../store/roomStore';
import type { MeetingMode } from '../../types';
import { formatMeetingCode, isValidMeetingCode } from '../../utils/meetingCode';
import Lightfall from './Lightfall';

const SHOWCASE_SLIDES = [
  {
    title: 'Host stays in control',
    body: 'Transfer author rights to another teammate or disband the room cleanly when your meeting wraps up.',
    image: '/home-slide-host.jpg',
    alt: 'Meeting host passing a glowing golden key across the conference table',
    topBadge: 'Host Controls',
    bottomBadge: 'Transfer • Disband Anytime',
  },
  {
    title: 'Real-time 3D conference room',
    body: 'Walk around with WASD, pick from 10 seats, take the spotlight podium, and customize your avatar cosmetics live.',
    image: '/home-room-preview.jpg',
    alt: 'Aerolette War Room 3D isometric conference room preview',
    topBadge: '3D Spatial Room',
    bottomBadge: '10 Seats • Voice & Chat',
  },
  {
    title: 'Shared startup whiteboard',
    body: 'Click the front wall screen anytime to edit Aerolette’s phase gates, 4/mo pipeline, tasks, and pinned decisions.',
    image: '/home-slide-whiteboard.jpg',
    alt: 'Founders collaborating at a glowing Kanban strategy whiteboard',
    topBadge: 'Live Whiteboard',
    bottomBadge: 'Roadmap • Kanban • Decisions',
  },
];

function formatLiveClock(date: Date): string {
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const day = date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  return `${time} • ${day}`;
}

/* ---------------- Create Room Popup ---------------- */

function CreateRoomModal({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [agenda, setAgenda] = useState('');
  const [mode, setMode] = useState<MeetingMode>('conference');
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Enter a name for the room.');
      return;
    }
    if (usePassword && password.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }
    setError(null);
    setIsCreating(true);
    try {
      const res = await useRoomStore.getState().createMeeting({
        name: cleanName,
        agenda: agenda.trim(),
        mode,
        password: usePassword ? password : '',
      });
      if (!res.ok) {
        setError(res.error || 'Could not create the room.');
        return;
      }
      onClose();
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e2e33]/45 p-4 backdrop-blur-sm">
      <div className="animate-float-in relative w-full max-w-md rounded-3xl border border-[#dbe8e5] bg-white p-6 shadow-[0_28px_70px_rgba(14,46,51,0.25)]">
        <button
          type="button"
          onClick={onClose}
          disabled={isCreating}
          title="Close"
          className="absolute top-4 right-4 rounded-full p-1.5 text-[#7b9497] transition hover:bg-[#eef5f4] hover:text-[#0e2e33]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e7f5f2] text-[#0f9d8f]">
            <Plus className="h-5 w-5" strokeWidth={2.4} />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-[#0e2e33]">Create a New Room</h2>
            <p className="text-xs text-[#5c7478]">Give your war room a name. Add a password if you need privacy.</p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          <div>
            <span className="text-[11px] font-semibold tracking-wide text-[#35555a] uppercase">
              Room Type
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('conference')}
                className={`flex flex-col items-start rounded-2xl border p-3 text-left transition ${
                  mode === 'conference'
                    ? 'border-[#0f9d8f] bg-[#e7f5f2] ring-2 ring-[#0f9d8f]/15'
                    : 'border-[#dbe8e5] bg-[#f7faf9] hover:border-[#b7d6d0]'
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#0e2e33]">
                  <Users className="h-3.5 w-3.5 text-[#0f9d8f]" />
                  Conference Room
                </span>
                <span className="mt-1 text-[10.5px] leading-snug text-[#5c7478]">
                  10 seats • Everyone speaks &amp; moves
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMode('auditorium')}
                className={`flex flex-col items-start rounded-2xl border p-3 text-left transition ${
                  mode === 'auditorium'
                    ? 'border-[#0f9d8f] bg-[#e7f5f2] ring-2 ring-[#0f9d8f]/15'
                    : 'border-[#dbe8e5] bg-[#f7faf9] hover:border-[#b7d6d0]'
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#0e2e33]">
                  <Layers className="h-3.5 w-3.5 text-[#0f9d8f]" />
                  Townhall Auditorium
                </span>
                <span className="mt-1 text-[10.5px] leading-snug text-[#5c7478]">
                  Up to 150 seats • Host speaks on stage
                </span>
              </button>
            </div>
          </div>

          <label className="block">
            <span className="text-[11px] font-semibold tracking-wide text-[#35555a] uppercase">
              Room Name
            </span>
            <input
              type="text"
              autoFocus
              required
              maxLength={40}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Aerolette Weekly Sync"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#dbe8e5] bg-[#f7faf9] px-3.5 text-sm font-medium text-[#0e2e33] placeholder:text-[#94a9ac] focus:border-[#0f9d8f] focus:bg-white focus:ring-2 focus:ring-[#0f9d8f]/15 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold tracking-wide text-[#35555a] uppercase">
              Meeting Agenda (shown on Whiteboard)
            </span>
            <input
              type="text"
              maxLength={200}
              value={agenda}
              onChange={(e) => {
                setAgenda(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Finalize Q1 roadmap & January client proposal"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#dbe8e5] bg-[#f7faf9] px-3.5 text-sm font-medium text-[#0e2e33] placeholder:text-[#94a9ac] focus:border-[#0f9d8f] focus:bg-white focus:ring-2 focus:ring-[#0f9d8f]/15 focus:outline-none"
            />
          </label>

          <div className="rounded-2xl border border-[#dbe8e5] bg-[#f7faf9] p-3.5">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#0f9d8f]" />
                <span className="text-sm font-semibold text-[#0e2e33]">Add a password (optional)</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={usePassword}
                onClick={() => {
                  setUsePassword((v) => !v);
                  setError(null);
                }}
                className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                  usePassword ? 'bg-[#0f9d8f]' : 'bg-[#c9d9d7]'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                    usePassword ? 'left-[22px]' : 'left-0.5'
                  }`}
                />
              </button>
            </label>

            {usePassword && (
              <div className="relative mt-3">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7b9497]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  maxLength={64}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Enter room password (min 4 characters)"
                  autoComplete="new-password"
                  className="h-11 w-full rounded-xl border border-[#dbe8e5] bg-white pr-11 pl-10 text-sm font-medium text-[#0e2e33] placeholder:text-[#94a9ac] focus:border-[#0f9d8f] focus:ring-2 focus:ring-[#0f9d8f]/15 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-[#7b9497] hover:text-[#0e2e33]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            )}
            <p className="mt-2 text-[11px] text-[#5c7478]">
              {usePassword
                ? 'People must enter this password before they can join the room.'
                : 'Anyone with the room code can join.'}
            </p>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isCreating}
              className="h-11 rounded-xl border border-[#dbe8e5] bg-white px-5 text-sm font-semibold text-[#35555a] transition hover:bg-[#f1f7f6] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isCreating || !name.trim()}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0f9d8f] px-6 text-sm font-bold text-white shadow-lg shadow-[#0f9d8f]/25 transition hover:bg-[#0c877b] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isCreating ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              <span>{isCreating ? 'Creating…' : 'Create Room'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ---------------- Join Password Popup ---------------- */

function JoinPasswordModal({
  code,
  roomName,
  onClose,
}: {
  code: string;
  roomName: string | null;
  onClose: () => void;
}) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Enter the room password.');
      return;
    }
    setError(null);
    setIsJoining(true);
    try {
      const res = await useRoomStore.getState().joinExistingMeeting(code, password);
      if (!res.ok) {
        setError(res.error || 'Could not join the room.');
        return;
      }
      onClose();
    } finally {
      setIsJoining(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e2e33]/45 p-4 backdrop-blur-sm">
      <div className="animate-float-in relative w-full max-w-md rounded-3xl border border-[#dbe8e5] bg-white p-6 shadow-[0_28px_70px_rgba(14,46,51,0.25)]">
        <button
          type="button"
          onClick={onClose}
          disabled={isJoining}
          title="Close"
          className="absolute top-4 right-4 rounded-full p-1.5 text-[#7b9497] transition hover:bg-[#eef5f4] hover:text-[#0e2e33]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e7f5f2] text-[#0f9d8f]">
            <Lock className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold tracking-tight text-[#0e2e33]">
              {roomName ? roomName : 'Private Room'}
            </h2>
            <p className="text-xs text-[#5c7478]">
              This room is password protected. Enter the password to join.
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-xl border border-[#dbe8e5] bg-[#f7faf9] px-3.5 py-2">
          <span className="text-[10px] font-semibold tracking-wider text-[#5c7478] uppercase">
            Room Code
          </span>
          <span className="font-mono text-xs font-bold tracking-[0.12em] text-[#0e2e33]">{code}</span>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
          <div className="relative">
            <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7b9497]" />
            <input
              type={showPassword ? 'text' : 'password'}
              autoFocus
              value={password}
              maxLength={64}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Enter room password"
              autoComplete="off"
              className="h-11 w-full rounded-xl border border-[#dbe8e5] bg-[#f7faf9] pr-11 pl-10 text-sm font-medium text-[#0e2e33] placeholder:text-[#94a9ac] focus:border-[#0f9d8f] focus:bg-white focus:ring-2 focus:ring-[#0f9d8f]/15 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              title={showPassword ? 'Hide password' : 'Show password'}
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-[#7b9497] hover:text-[#0e2e33]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isJoining}
              className="h-11 rounded-xl border border-[#dbe8e5] bg-white px-5 text-sm font-semibold text-[#35555a] transition hover:bg-[#f1f7f6] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isJoining || !password}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0f9d8f] px-6 text-sm font-bold text-white shadow-lg shadow-[#0f9d8f]/25 transition hover:bg-[#0c877b] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isJoining ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              <span>{isJoining ? 'Joining…' : 'Unlock & Join'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ---------------- Home Screen ---------------- */

export function HomeScreen() {
  const [codeInput, setCodeInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [clockText, setClockText] = useState(() => formatLiveClock(new Date()));

  const pendingJoin = useRoomStore((s) => s.pendingJoin);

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

  const handleJoinMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidMeetingCode(codeInput)) {
      setError('Enter a valid 12-character code (e.g. A7K9-M2P4-X8R3).');
      return;
    }
    setError(null);
    setIsJoining(true);
    try {
      const formatted = formatMeetingCode(codeInput);
      const res = await useRoomStore.getState().joinExistingMeeting(formatted);
      if (!res.ok) {
        if (res.requiresPassword) {
          useRoomStore.getState().setPendingJoin({ code: formatted, name: res.name ?? null });
          return;
        }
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

  const closePasswordPrompt = () => {
    useRoomStore.getState().setPendingJoin(null);
    try {
      const clean = new URL(window.location.href);
      clean.searchParams.delete('room');
      window.history.replaceState(null, '', clean.toString());
    } catch {
      // ignore
    }
  };

  const activeSlide = SHOWCASE_SLIDES[slideIdx];

  return (
    <div
      className="war-scroll relative flex h-screen w-screen flex-col overflow-y-auto text-white"
      style={{
        background:
          'linear-gradient(124deg, #061419 0%, #0b242b 36%, #113b42 54%, #dceee9 84%, #f4faf8 100%)',
      }}
    >
      {/* Unique Dual Dark + Light Aerolette Lightfall Backdrop (React Bits) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <Lightfall
          colors={['#5fe0cd', '#14b8a6', '#38bdf8', '#f0fdfa', '#fde68a', '#0f766e']}
          backgroundColor="#07191f"
          speed={0.42}
          streakCount={28}
          streakWidth={1.05}
          streakLength={1.25}
          glow={1.15}
          density={0.95}
          twinkle={0.45}
          zoom={1.1}
          backgroundGlow={0.35}
          headGlow={1.1}
          depth={0.9}
          bloom={0.85}
          opacity={0.78}
          mouseInteraction
          mouseStrength={0.6}
          mouseRadius={0.32}
          holdToWarp
          mixBlendMode="screen"
          className="h-full w-full"
        />

        {/* Sculpted Light-to-Dark Horizon Veil so both themes breathe harmoniously */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 12% 18%, rgba(6, 20, 25, 0.58) 0%, transparent 52%), linear-gradient(122deg, rgba(6, 20, 25, 0.72) 0%, rgba(11, 36, 43, 0.42) 48%, rgba(235, 247, 244, 0.72) 78%, rgba(247, 250, 249, 0.92) 100%)',
          }}
        />

        {/* Crisp subtle diagonal glass highlight where dark meets light */}
        <div className="absolute -top-32 right-[18%] h-[140%] w-px rotate-[28deg] bg-gradient-to-b from-transparent via-teal-200/45 to-transparent" />
      </div>

      {/* Top Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-6 py-5 lg:px-10">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl border border-white/25 bg-[#fbfaf6] shadow-[0_8px_24px_rgba(0,0,0,0.28)]">
            <img
              src="/aerolette-logo.jpeg"
              alt="Aerolette logo"
              className="h-full w-full scale-[1.18] object-cover"
            />
          </div>
          <div className="leading-tight">
            <span className="block text-base font-bold tracking-tight text-white">
              War Room
            </span>
            <span className="block text-[11px] font-medium tracking-[0.14em] text-teal-200/80 uppercase">
              Aerolette Groups
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden text-xs font-medium text-[#2c4b50] md:inline">{clockText}</span>
          <span className="hidden rounded-full border border-[#dbe8e5] bg-white/85 px-3 py-1 text-[11px] font-semibold text-[#0e2e33] shadow-sm backdrop-blur-md sm:inline-flex">
            Desktop HQ
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#9fd7cb] bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#0c7f74] shadow-sm backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0f9d8f]" />
            Live Server Ready
          </span>
        </div>
      </header>

      {/* Main Hero */}
      <main className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 items-center gap-12 px-6 py-8 lg:grid-cols-12 lg:gap-10 lg:px-10 lg:py-4">
        {/* Left Column (Dark Obsidian-Teal Zone) */}
        <section className="flex flex-col items-start lg:col-span-6">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-300/35 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-teal-100 shadow-sm backdrop-blur-md">
            <Sparkles className="h-3 w-3 text-[#5fe0cd]" />
            Private 3D meeting space
          </span>

          <h1 className="mt-5 text-4xl leading-[1.1] font-bold tracking-[-0.025em] text-white drop-shadow-[0_2px_18px_rgba(0,0,0,0.3)] sm:text-5xl">
            Structured, private rooms for your team to meet and plan.
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-teal-50/80">
            Launch a 10-seat Conference Room or a 150-seat Townhall Auditorium, present files or live notes on the big screen, and chat with speech bubbles above every avatar.
          </p>

          {/* Action Row */}
          <div className="mt-8 flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              onClick={() => setShowCreate(true)}
              disabled={isJoining}
              className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#14b8a6] px-6 text-sm font-bold text-[#062126] shadow-[0_12px_30px_rgba(20,184,166,0.38)] transition hover:bg-[#5fe0cd] active:scale-[0.98] disabled:opacity-60"
            >
              <Plus className="h-4 w-4 stroke-[2.6]" />
              <span>Create a Room</span>
            </button>

            <form
              onSubmit={(e) => void handleJoinMeeting(e)}
              className="flex min-w-0 flex-1 items-center gap-2"
            >
              <div className="relative min-w-0 flex-1">
                <Video className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7b9497]" />
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  placeholder="Enter 12-char code (XXXX-XXXX-XXXX)"
                  autoComplete="off"
                  spellCheck={false}
                  className={`h-12 w-full rounded-xl border bg-white/95 pr-4 pl-10 font-mono text-xs font-semibold tracking-[0.08em] text-[#0e2e33] shadow-lg backdrop-blur-md placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:tracking-normal placeholder:text-[#7b9497] focus:outline-none focus:ring-2 ${
                    error
                      ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-400/20'
                      : 'border-white/70 focus:border-[#5fe0cd] focus:ring-[#5fe0cd]/25'
                  }`}
                />
              </div>

              <button
                type="submit"
                disabled={!isValidMeetingCode(codeInput) || isJoining}
                className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/30 bg-[#0b242b]/80 px-5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white hover:text-[#0e2e33] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isJoining && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Join</span>
              </button>
            </form>
          </div>

          {/* Error */}
          {error && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-300/40 bg-rose-950/70 px-3.5 py-2 text-xs font-medium text-rose-100 backdrop-blur-md">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
              <span>{error}</span>
            </div>
          )}

          {/* Structured Feature Cards (Light Frosted Glass bridge between Dark & Light) */}
          <div className="mt-9 grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/65 bg-white/90 p-4 shadow-[0_14px_34px_rgba(6,20,25,0.2)] backdrop-blur-xl">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#e7f5f2] text-[#0f9d8f]">
                <Crown className="h-4 w-4" />
              </div>
              <p className="mt-3 text-xs font-bold text-[#0e2e33]">Host controls</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#5c7478]">
                Transfer author rights or disband the room cleanly.
              </p>
            </div>
            <div className="rounded-2xl border border-white/65 bg-white/90 p-4 shadow-[0_14px_34px_rgba(6,20,25,0.2)] backdrop-blur-xl">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#e7f5f2] text-[#0f9d8f]">
                <Lock className="h-4 w-4" />
              </div>
              <p className="mt-3 text-xs font-bold text-[#0e2e33]">Named &amp; private rooms</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#5c7478]">
                Give each room a name and add an optional password.
              </p>
            </div>
            <div className="rounded-2xl border border-white/65 bg-white/90 p-4 shadow-[0_14px_34px_rgba(6,20,25,0.2)] backdrop-blur-xl">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#e7f5f2] text-[#0f9d8f]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <p className="mt-3 text-xs font-bold text-[#0e2e33]">Live smart board</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#5c7478]">
                Present screens, PDFs, slides, and goals live.
              </p>
            </div>
          </div>
        </section>

        {/* Right Column: Elevated Light Preview Card over Luminous Horizon */}
        <section className="flex flex-col items-center lg:col-span-6">
          <div className="relative w-full max-w-[580px] overflow-hidden rounded-3xl border border-white/80 bg-white/90 p-2 shadow-[0_32px_80px_rgba(6,20,25,0.28)] backdrop-blur-xl">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[20px] bg-[#1c202c]">
              {SHOWCASE_SLIDES.map((slide, idx) => (
                <img
                  key={slide.image}
                  src={slide.image}
                  alt={slide.alt}
                  className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ease-in-out ${
                    idx === slideIdx ? 'opacity-100' : 'pointer-events-none opacity-0'
                  }`}
                />
              ))}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0e2e33]/55 to-transparent" />

              <div className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#0e2e33] backdrop-blur-md">
                <Sparkles className="h-3 w-3 text-[#0f9d8f]" />
                {activeSlide.topBadge}
              </div>
              <div className="absolute right-4 bottom-4 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#0e2e33]/70 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                <span className="h-1.5 w-1.5 rounded-full bg-[#5fe0cd]" />
                {activeSlide.bottomBadge}
              </div>
            </div>
          </div>

          <div className="mt-5 max-w-md rounded-2xl border border-white/60 bg-white/75 px-5 py-3 text-center shadow-sm backdrop-blur-md">
            <h2 className="text-base font-bold text-[#0e2e33]">{activeSlide.title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#48666a]">{activeSlide.body}</p>
            <div className="mt-3 flex items-center justify-center gap-2">
              {SHOWCASE_SLIDES.map((s, idx) => (
                <button
                  key={s.title}
                  onClick={() => setSlideIdx(idx)}
                  aria-label={s.title}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === slideIdx
                      ? 'w-6 bg-[#0f9d8f]'
                      : 'w-1.5 bg-[#9fc3bc] hover:bg-[#0f9d8f]/60'
                  }`}
                />
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 mx-auto w-full max-w-7xl px-6 py-4 text-center text-[11px] text-[#3f5e63] lg:px-10">
        Aerolette Groups • Desktop &amp; laptop browsers only • Hold anywhere to warp light
      </footer>

      {/* Create Room Popup */}
      {showCreate && <CreateRoomModal onClose={() => setShowCreate(false)} />}

      {/* Password Prompt for Protected Rooms */}
      {pendingJoin && (
        <JoinPasswordModal
          code={pendingJoin.code}
          roomName={pendingJoin.name}
          onClose={closePasswordPrompt}
        />
      )}
    </div>
  );
}
