import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Layers,
  Lock,
  Sparkles,
  Users,
} from 'lucide-react';
import { AVATAR_COLOR_OPTIONS, HAIR_COLOR_HEX } from '../../data/seed';
import { loadSavedProfile, useRoomStore } from '../../store/roomStore';
import type { BadgeId, HairColorId, HairStyle, HeadwearId, OutfitId } from '../../types';
import { createId } from '../../utils/id';

const OUTFIT_OPTS: { id: OutfitId; label: string }[] = [
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'blazer', label: 'Blazer' },
  { id: 'dress', label: 'Dress' },
  { id: 'vest', label: 'Vest' },
];

const HAIR_OPTS: { id: HairStyle; label: string }[] = [
  { id: 'short', label: 'Short' },
  { id: 'bun', label: 'Bun' },
  { id: 'bob', label: 'Bob' },
  { id: 'spiky', label: 'Spiky' },
  { id: 'curly', label: 'Curly' },
];

const HAIR_COLORS: { id: HairColorId; label: string }[] = [
  { id: 'dark', label: 'Espresso' },
  { id: 'brown', label: 'Chestnut' },
  { id: 'auburn', label: 'Auburn' },
  { id: 'blonde', label: 'Blonde' },
  { id: 'silver', label: 'Silver' },
];

const HEADWEAR_OPTS: { id: HeadwearId; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'headband', label: 'Hairband' },
  { id: 'bow', label: 'Bow' },
  { id: 'crown', label: 'Crown' },
  { id: 'headphones', label: 'Headset' },
  { id: 'cap', label: 'Cap' },
];

const BADGE_OPTS: { id: BadgeId; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'flower', label: 'Flower' },
  { id: 'star', label: 'Star' },
  { id: 'heart', label: 'Heart' },
  { id: 'sparkle', label: 'Gem' },
];

function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return 'YO';
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return Array.from(parts[0]).slice(0, 2).join('').toUpperCase();
  return (Array.from(parts[0])[0] + Array.from(parts[1])[0]).toUpperCase();
}

export function ProfileModal() {
  const isOpen = useRoomStore((s) => s.isProfileModalOpen);
  const hasJoined = useRoomStore((s) => s.hasJoined);
  const meetingCode = useRoomStore((s) => s.meetingCode);
  const meetingName = useRoomStore((s) => s.meetingName);
  const meetingMode = useRoomStore((s) => s.meetingMode);
  const isCreatedHost = useRoomStore((s) => s.isCreatedHost);
  const hostMemberId = useRoomStore((s) => s.hostMemberId);
  const isPasswordProtected = useRoomStore((s) => s.isPasswordProtected);
  const members = useRoomStore((s) => s.members);
  const saved = loadSavedProfile();

  const isAuditorium = meetingMode === 'auditorium';
  const willStartAsHost = isCreatedHost && !hostMemberId;

  const takenColors = new Set(
    isAuditorium ? [] : members.map((m) => m.avatarColor.toLowerCase())
  );

  const savedColorIdx = saved
    ? AVATAR_COLOR_OPTIONS.findIndex(
        (c) =>
          c.color.toLowerCase() === saved.avatarColor.toLowerCase() &&
          !takenColors.has(c.color.toLowerCase())
      )
    : -1;

  const firstFreeColorIdx = Math.max(
    0,
    savedColorIdx >= 0
      ? savedColorIdx
      : AVATAR_COLOR_OPTIONS.findIndex((c) => !takenColors.has(c.color.toLowerCase()))
  );

  const [displayName, setDisplayName] = useState(saved?.name ?? '');
  const [roleTitle, setRoleTitle] = useState(saved?.role ?? '');
  const [colorIdx, setColorIdx] = useState(firstFreeColorIdx);
  const [outfit, setOutfit] = useState<OutfitId>(saved?.cosmetics?.outfit ?? 'hoodie');
  const [hairStyle, setHairStyle] = useState<HairStyle>(saved?.cosmetics?.hairStyle ?? 'short');
  const [hairColor, setHairColor] = useState<HairColorId>(saved?.cosmetics?.hairColor ?? 'dark');
  const [headwear, setHeadwear] = useState<HeadwearId>(saved?.cosmetics?.headwear ?? 'none');
  const [badge, setBadge] = useState<BadgeId>(saved?.cosmetics?.badge ?? 'none');
  const [glasses, setGlasses] = useState<boolean>(saved?.cosmetics?.glasses ?? false);
  const [copiedCode, setCopiedCode] = useState(false);

  if (!isOpen || hasJoined) return null;

  const selectedColor =
    AVATAR_COLOR_OPTIONS[colorIdx] &&
    !takenColors.has(AVATAR_COLOR_OPTIONS[colorIdx].color.toLowerCase())
      ? AVATAR_COLOR_OPTIONS[colorIdx]
      : AVATAR_COLOR_OPTIONS.find((c) => !takenColors.has(c.color.toLowerCase())) ??
        AVATAR_COLOR_OPTIONS[0];

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = displayName.trim();
    if (!cleanName) return;

    const cleanRole =
      roleTitle.trim() || (willStartAsHost ? 'Host' : isAuditorium ? 'Attendee' : 'Guest');

    useRoomStore.getState().joinAsProfile({
      id: createId('user'),
      name: cleanName,
      role: cleanRole,
      avatarColor: selectedColor.color,
      accentColor: selectedColor.accent,
      avatarStyle:
        headwear === 'cap'
          ? 'cap'
          : headwear === 'headphones'
          ? 'headphones'
          : glasses
          ? 'glasses'
          : 'round',
      cosmetics: {
        hairStyle,
        hairColor,
        headwear,
        outfit,
        badge,
        glasses,
      },
    });
  };

  const handleCopyCode = () => {
    if (!meetingCode) return;
    void navigator.clipboard
      ?.writeText(meetingCode)
      .then(() => {
        setCopiedCode(true);
        useRoomStore.getState().pushToast(`Copied code ${meetingCode}`, 'success');
        window.setTimeout(() => setCopiedCode(false), 1800);
      })
      .catch(() => {});
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e2e33]/55 p-4 backdrop-blur-md">
      <div className="animate-float-in war-scroll relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#dbe8e5] bg-white p-6 text-[#0e2e33] shadow-[0_32px_80px_rgba(14,46,51,0.32)] sm:p-7">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#dbe8e5] bg-[#fbfaf6] shadow-sm">
              <img
                src="/aerolette-logo.jpeg"
                alt="Aerolette logo"
                className="h-full w-full scale-[1.18] object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-xl font-bold tracking-tight text-[#0e2e33]">
                  {meetingName || (isAuditorium ? 'Townhall Auditorium' : 'Conference Room')}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#bfe3db] bg-[#e7f5f2] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#0c7f74]">
                  {isAuditorium ? (
                    <>
                      <Layers className="h-3 w-3" />
                      150-Seat Auditorium
                    </>
                  ) : (
                    <>
                      <Users className="h-3 w-3" />
                      10-Seat Room
                    </>
                  )}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#5c7478]">
                {isAuditorium
                  ? willStartAsHost
                    ? 'You are joining as Host — you will start on the center stage.'
                    : 'Set up your profile to take a front-facing seat in the auditorium.'
                  : 'Customize your avatar and step straight into the live room.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => useRoomStore.getState().leaveConference()}
            title="Back to Home screen"
            className="flex shrink-0 items-center gap-1 rounded-xl border border-[#dbe8e5] bg-[#f7faf9] px-3 py-1.5 text-xs font-semibold text-[#35555a] transition hover:bg-[#eef5f4] hover:text-[#0e2e33]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
        </div>

        {/* Invite Code Bar */}
        {meetingCode && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#bfe3db] bg-[#f2faf8] px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-[10.5px] font-semibold tracking-wider text-[#0c7f74] uppercase">
                Room Code
              </span>
              <span className="font-mono text-sm font-bold tracking-[0.14em] text-[#0e2e33]">
                {meetingCode}
              </span>
              {isPasswordProtected && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0c7f74] shadow-xs">
                  <Lock className="h-3 w-3" />
                  Protected
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f9d8f] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0c877b]"
            >
              {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
            </button>
          </div>
        )}

        {/* Main Profile Form */}
        <form onSubmit={handleJoin} className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-12">
          {/* Left Preview Card */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#dbe8e5] bg-[#f7faf9] p-5 text-center md:col-span-4">
            <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-white p-1.5 shadow-[0_12px_30px_rgba(14,46,51,0.12)] ring-2 ring-[#dbe8e5]">
              <div
                className="relative flex h-full w-full items-center justify-center rounded-full text-2xl font-bold text-slate-950 shadow-inner transition-colors"
                style={{ backgroundColor: selectedColor.color }}
              >
                <span>{getInitials(displayName)}</span>
                <span
                  className="absolute top-1.5 h-2.5 w-8 rounded-full opacity-85"
                  style={{ backgroundColor: HAIR_COLOR_HEX[hairColor] ?? '#2f2938' }}
                  title={`Hair: ${hairStyle}`}
                />
                {glasses && (
                  <span className="absolute bottom-3 rounded-full border border-slate-900/40 bg-white/60 px-2 py-0.5 text-[8px] font-bold tracking-wide text-slate-900">
                    OO
                  </span>
                )}
              </div>
              {badge !== 'none' && (
                <span className="absolute -right-1 -bottom-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#0f9d8f] text-[10px] font-bold text-white shadow">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
              )}
            </div>

            <p className="mt-4 max-w-full truncate text-sm font-bold text-[#0e2e33]">
              {displayName.trim() || 'Your Name'}
            </p>
            <p className="max-w-full truncate text-[11px] font-medium text-[#5c7478]">
              {roleTitle.trim() || (willStartAsHost ? 'Host' : isAuditorium ? 'Attendee' : 'Guest')}
            </p>

            <div className="mt-3 flex flex-wrap justify-center gap-1">
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#35555a] capitalize shadow-xs">
                {outfit}
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#35555a] capitalize shadow-xs">
                {hairStyle}
              </span>
              {headwear !== 'none' && (
                <span className="rounded-full bg-[#e7f5f2] px-2 py-0.5 text-[10px] font-semibold text-[#0c7f74] capitalize">
                  {headwear}
                </span>
              )}
            </div>

            <p className="mt-4 text-[10px] leading-relaxed text-[#7b9497]">
              You can update your outfit &amp; accessories anytime inside the room.
            </p>
          </div>

          {/* Right Form Fields */}
          <div className="space-y-4 md:col-span-8">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[11px] font-semibold tracking-wide text-[#35555a] uppercase">
                  Your Name
                </span>
                <input
                  type="text"
                  autoFocus
                  required
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Alex Morgan"
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#dbe8e5] bg-[#f7faf9] px-3 text-sm font-medium text-[#0e2e33] placeholder:text-[#94a9ac] focus:border-[#0f9d8f] focus:bg-white focus:ring-2 focus:ring-[#0f9d8f]/15 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-semibold tracking-wide text-[#35555a] uppercase">
                  Role / Title <span className="font-normal text-[#7b9497] normal-case">(optional)</span>
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  placeholder={isAuditorium ? 'e.g. Attendee' : 'e.g. Product Lead'}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#dbe8e5] bg-[#f7faf9] px-3 text-sm font-medium text-[#0e2e33] placeholder:text-[#94a9ac] focus:border-[#0f9d8f] focus:bg-white focus:ring-2 focus:ring-[#0f9d8f]/15 focus:outline-none"
                />
              </label>
            </div>

            {/* Color Swatches */}
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold tracking-wide text-[#35555a] uppercase">
                  Avatar Color
                </span>
                <span className="text-[10.5px] text-[#7b9497]">
                  {isAuditorium ? 'Pick any color' : 'Unique per participant'}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {AVATAR_COLOR_OPTIONS.map((opt, idx) => {
                  const locked = takenColors.has(opt.color.toLowerCase());
                  const isSelected = opt.color === selectedColor.color;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      disabled={locked}
                      onClick={() => setColorIdx(idx)}
                      title={locked ? `${opt.label} is already taken` : opt.label}
                      className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition ${
                        locked
                          ? 'cursor-not-allowed border-[#dbe8e5] opacity-30'
                          : isSelected
                          ? 'scale-110 border-[#0e2e33] shadow-sm'
                          : 'border-white shadow-xs hover:scale-105'
                      }`}
                      style={{ backgroundColor: opt.color }}
                    >
                      {isSelected && !locked && (
                        <Check className="h-3.5 w-3.5 stroke-[3] text-slate-950" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Outfit & Hair */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <span className="text-[11px] font-semibold tracking-wide text-[#35555a] uppercase">
                  Outfit
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {OUTFIT_OPTS.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setOutfit(o.id)}
                      className={`rounded-xl border py-1.5 text-[11px] font-semibold transition ${
                        outfit === o.id
                          ? 'border-[#0f9d8f] bg-[#e7f5f2] text-[#0c7f74]'
                          : 'border-[#dbe8e5] bg-[#f7faf9] text-[#5c7478] hover:border-[#b7d6d0]'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[11px] font-semibold tracking-wide text-[#35555a] uppercase">
                  Hair Style
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {HAIR_OPTS.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setHairStyle(h.id)}
                      className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                        hairStyle === h.id
                          ? 'border-[#0f9d8f] bg-[#e7f5f2] text-[#0c7f74]'
                          : 'border-[#dbe8e5] bg-[#f7faf9] text-[#5c7478] hover:border-[#b7d6d0]'
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Hair Color & Glasses */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-semibold tracking-wide text-[#35555a] uppercase">
                  Hair Shade
                </span>
                <div className="mt-1.5 flex items-center gap-1.5">
                  {HAIR_COLORS.map((hc) => (
                    <button
                      key={hc.id}
                      type="button"
                      onClick={() => setHairColor(hc.id)}
                      title={hc.label}
                      className={`h-6 w-6 rounded-full border-2 transition ${
                        hairColor === hc.id ? 'scale-110 border-[#0f9d8f]' : 'border-white shadow-xs'
                      }`}
                      style={{ backgroundColor: HAIR_COLOR_HEX[hc.id] }}
                    />
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setGlasses((v) => !v)}
                className={`mt-4 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition ${
                  glasses
                    ? 'border-[#0f9d8f] bg-[#e7f5f2] text-[#0c7f74]'
                    : 'border-[#dbe8e5] bg-[#f7faf9] text-[#5c7478] hover:border-[#b7d6d0]'
                }`}
              >
                <span>{glasses ? 'Glasses: On' : 'Glasses: Off'}</span>
              </button>
            </div>

            {/* Headwear & Badge */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <span className="text-[11px] font-semibold tracking-wide text-[#35555a] uppercase">
                  Headwear
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {HEADWEAR_OPTS.map((hw) => (
                    <button
                      key={hw.id}
                      type="button"
                      onClick={() => setHeadwear(hw.id)}
                      className={`rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition ${
                        headwear === hw.id
                          ? 'border-[#0f9d8f] bg-[#e7f5f2] text-[#0c7f74]'
                          : 'border-[#dbe8e5] bg-[#f7faf9] text-[#5c7478] hover:border-[#b7d6d0]'
                      }`}
                    >
                      {hw.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[11px] font-semibold tracking-wide text-[#35555a] uppercase">
                  Badge
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {BADGE_OPTS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBadge(b.id)}
                      className={`rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition ${
                        badge === b.id
                          ? 'border-[#0f9d8f] bg-[#e7f5f2] text-[#0c7f74]'
                          : 'border-[#dbe8e5] bg-[#f7faf9] text-[#5c7478] hover:border-[#b7d6d0]'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={!displayName.trim()}
              className="mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0f9d8f] text-sm font-bold text-white shadow-lg shadow-[#0f9d8f]/25 transition hover:bg-[#0c877b] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span>
                {isAuditorium
                  ? willStartAsHost
                    ? 'Enter Stage as Host'
                    : 'Join Auditorium'
                  : 'Enter Conference Room'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
