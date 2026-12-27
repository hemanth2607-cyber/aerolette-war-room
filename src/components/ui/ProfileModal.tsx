import { useState } from 'react';
import { ArrowLeft, Copy, Lock, Sparkles, UserPlus } from 'lucide-react';
import { AVATAR_COLOR_OPTIONS, FOUNDING_TEAM } from '../../data/seed';
import { loadSavedProfile, useRoomStore } from '../../store/roomStore';
import type { BadgeId, HairStyle, HeadwearId, OutfitId } from '../../types';
import { createId } from '../../utils/id';

const OUTFIT_OPTS: { id: OutfitId; label: string }[] = [
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'dress', label: 'Dress' },
  { id: 'blazer', label: 'Blazer' },
  { id: 'vest', label: 'Vest' },
];

const HAIR_OPTS: { id: HairStyle; label: string }[] = [
  { id: 'short', label: 'Short' },
  { id: 'bun', label: 'Bun' },
  { id: 'bob', label: 'Bob' },
  { id: 'spiky', label: 'Spiky' },
  { id: 'curly', label: 'Curly' },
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

  const takenIds = new Set(members.map((m) => m.id));
  const takenColors = new Set(
    isAuditorium ? [] : members.map((m) => m.avatarColor.toLowerCase())
  );

  const firstFreeTeam =
    FOUNDING_TEAM.find(
      (t) =>
        !takenIds.has(t.id) && !takenColors.has(t.avatarColor.toLowerCase())
    ) ?? FOUNDING_TEAM[0];

  const firstFreeColorIdx = Math.max(
    0,
    AVATAR_COLOR_OPTIONS.findIndex(
      (c) => !takenColors.has(c.color.toLowerCase())
    )
  );

  const [tab, setTab] = useState<'team' | 'custom'>('team');
  const [selectedTeamId, setSelectedTeamId] = useState(
    saved &&
      FOUNDING_TEAM.some((t) => t.id === saved.id) &&
      !takenIds.has(saved.id)
      ? saved.id
      : firstFreeTeam.id
  );
  const [customName, setCustomName] = useState('');
  const [customRole, setCustomRole] = useState('Marketing Lead');
  const [customColorIdx, setCustomColorIdx] = useState(firstFreeColorIdx);
  const [outfit, setOutfit] = useState<OutfitId>('hoodie');
  const [hairStyle, setHairStyle] = useState<HairStyle>('short');
  const [headwear, setHeadwear] = useState<HeadwearId>('none');
  const [badge, setBadge] = useState<BadgeId>('flower');

  // Once joined, the profile/name/color modal is never shown again (use CosmeticsModal instead)
  if (!isOpen || hasJoined) return null;

  const selectedTeamPreset = FOUNDING_TEAM.find((p) => p.id === selectedTeamId);
  const selectedTeamBlocked =
    !selectedTeamPreset || takenIds.has(selectedTeamPreset.id);

  const handleJoinTeam = () => {
    const preset = selectedTeamPreset;
    if (!preset || takenIds.has(preset.id)) return;
    useRoomStore.getState().joinAsProfile({
      id: preset.id,
      name: preset.name,
      role: preset.role,
      division: preset.division,
      avatarColor: preset.avatarColor,
      accentColor: preset.accentColor,
      avatarStyle: preset.avatarStyle,
      cosmetics: preset.cosmetics,
      preferredChairId: preset.preferredChairId,
    });
  };

  const handleJoinCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const name = customName.trim();
    if (!name) return;
    const chosen = AVATAR_COLOR_OPTIONS[customColorIdx];
    const col =
      chosen && !takenColors.has(chosen.color.toLowerCase())
        ? chosen
        : AVATAR_COLOR_OPTIONS.find((c) => !takenColors.has(c.color.toLowerCase())) ??
          AVATAR_COLOR_OPTIONS[0];
    useRoomStore.getState().joinAsProfile({
      id: createId('guest'),
      name,
      role: customRole.trim() || 'Guest',
      avatarColor: col.color,
      accentColor: col.accent,
      avatarStyle: headwear === 'cap' ? 'cap' : headwear === 'headphones' ? 'headphones' : 'round',
      cosmetics: {
        hairStyle,
        hairColor: 'dark',
        headwear,
        outfit,
        badge,
        glasses: false,
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#181b25]/70 p-4 backdrop-blur-md">
      <div className="animate-float-in war-scroll relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/15 bg-[#252938]/98 p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/20 bg-[#fbfaf6] shadow-lg shadow-sky-500/15">
              <img
                src="/aerolette-logo.jpeg"
                alt="Aerolette logo"
                className="h-full w-full scale-[1.18] object-cover"
              />
            </div>
            <div className="min-w-0">
              <h2 className="font-display truncate text-xl font-semibold text-white">
                {meetingName || 'Aerolette War Room'}
              </h2>
              <p className="text-xs text-slate-400">
                {isAuditorium
                  ? willStartAsHost
                    ? 'Townhall Auditorium • Host starts on stage'
                    : 'Townhall Auditorium • Seat auto-assigned (listening mode)'
                  : '1 color per person • Name & color lock once you join'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => useRoomStore.getState().leaveConference()}
            title="Back to Home screen"
            className="flex shrink-0 items-center gap-1 rounded-xl border border-white/12 bg-white/6 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 transition hover:bg-white/12 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
        </div>

        {meetingCode && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-sky-400/30 bg-sky-400/10 px-3.5 py-2">
            <div>
              <p className="text-[10px] font-semibold tracking-wider text-sky-300 uppercase">
                Meeting Code
              </p>
              <p className="font-mono text-sm font-bold tracking-[0.14em] text-white">
                {meetingCode}
              </p>
              {isPasswordProtected && (
                <p className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-sky-200">
                  <Lock className="h-3 w-3" />
                  Password protected
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard
                  ?.writeText(meetingCode)
                  .then(() =>
                    useRoomStore
                      .getState()
                      .pushToast(`Copied code ${meetingCode}`, 'success')
                  )
                  .catch(() => {});
              }}
              className="flex items-center gap-1 rounded-xl bg-sky-400 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 transition hover:bg-sky-300"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy
            </button>
          </div>
        )}

        {/* Mode Tabs */}
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-2xl bg-[#1b1e29] p-1">
          <button
            onClick={() => setTab('team')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              tab === 'team'
                ? 'bg-[#31374a] text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-sky-300" />
            Founding Team
          </button>
          <button
            onClick={() => setTab('custom')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              tab === 'custom'
                ? 'bg-[#31374a] text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5 text-emerald-300" />
            Custom Join
          </button>
        </div>

        {tab === 'team' ? (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {FOUNDING_TEAM.map((preset) => {
                const isTaken = takenIds.has(preset.id);
                const selected = preset.id === selectedTeamId && !isTaken;
                return (
                  <button
                    key={preset.id}
                    disabled={isTaken}
                    onClick={() => setSelectedTeamId(preset.id)}
                    className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition ${
                      isTaken
                        ? 'cursor-not-allowed border-white/8 bg-[#202431] opacity-45'
                        : selected
                        ? 'border-sky-400 bg-sky-400/12 ring-2 ring-sky-400/25'
                        : 'border-white/10 bg-[#2d3242] hover:border-white/25'
                    }`}
                  >
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold text-slate-950 shadow-inner"
                      style={{ backgroundColor: preset.avatarColor }}
                    >
                      {isTaken ? <Lock className="h-4 w-4" /> : preset.shortName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {preset.name}
                      </p>
                      <p className="truncate text-[11px] font-medium text-sky-200">
                        {isTaken ? 'Already in room' : preset.role}
                      </p>
                      <p className="truncate text-[10px] text-slate-400">
                        {preset.division}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              disabled={selectedTeamBlocked}
              onClick={handleJoinTeam}
              className="w-full rounded-2xl bg-sky-400 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-sky-400/25 transition hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isAuditorium
                ? willStartAsHost
                  ? 'Enter Stage as Host'
                  : 'Take My Auditorium Seat'
                : 'Take My Seat in War Room'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleJoinCustom} className="mt-4 space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[11px] font-semibold text-slate-300">Display Name</span>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Venkat"
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#1c1f2b] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-slate-300">Role / Title</span>
                <input
                  type="text"
                  maxLength={80}
                  value={customRole}
                  onChange={(e) => setCustomRole(e.target.value)}
                  placeholder="e.g. Marketing Lead"
                  className="mt-1 w-full rounded-xl border border-white/12 bg-[#1c1f2b] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </label>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-slate-300">
                {isAuditorium ? 'Avatar Color' : 'Avatar Color (1 color per person)'}
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {AVATAR_COLOR_OPTIONS.map((opt, idx) => {
                  const locked = takenColors.has(opt.color.toLowerCase());
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      disabled={locked}
                      onClick={() => setCustomColorIdx(idx)}
                      title={locked ? 'Color already taken' : opt.label}
                      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition ${
                        locked
                          ? 'cursor-not-allowed border-white/8 bg-[#1f2330] text-slate-500 line-through opacity-50'
                          : idx === customColorIdx
                          ? 'border-white bg-white/15 text-white'
                          : 'border-white/10 bg-[#2d3242] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: opt.color }}
                      />
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <span className="text-[11px] font-semibold text-slate-300">Outfit</span>
                <div className="mt-1 grid grid-cols-2 gap-1">
                  {OUTFIT_OPTS.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setOutfit(o.id)}
                      className={`rounded-lg border py-1 text-[10.5px] font-semibold ${
                        outfit === o.id
                          ? 'border-sky-400 bg-sky-400/20 text-sky-100'
                          : 'border-white/10 bg-[#2d3242] text-slate-300'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-300">Hair</span>
                <div className="mt-1 flex flex-wrap gap-1">
                  {HAIR_OPTS.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setHairStyle(h.id)}
                      className={`rounded-lg border px-2 py-1 text-[10.5px] font-semibold ${
                        hairStyle === h.id
                          ? 'border-sky-400 bg-sky-400/20 text-sky-100'
                          : 'border-white/10 bg-[#2d3242] text-slate-300'
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <span className="text-[11px] font-semibold text-slate-300">Headband</span>
                <div className="mt-1 flex flex-wrap gap-1">
                  {HEADWEAR_OPTS.map((hw) => (
                    <button
                      key={hw.id}
                      type="button"
                      onClick={() => setHeadwear(hw.id)}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-semibold ${
                        headwear === hw.id
                          ? 'border-sky-400 bg-sky-400/20 text-sky-100'
                          : 'border-white/10 bg-[#2d3242] text-slate-300'
                      }`}
                    >
                      {hw.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-300">Badge</span>
                <div className="mt-1 flex flex-wrap gap-1">
                  {BADGE_OPTS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBadge(b.id)}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-semibold ${
                        badge === b.id
                          ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                          : 'border-white/10 bg-[#2d3242] text-slate-300'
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
              disabled={!customName.trim()}
              className="w-full rounded-2xl bg-emerald-400 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-400/20 transition hover:bg-emerald-300 disabled:opacity-45"
            >
              {isAuditorium
                ? willStartAsHost
                  ? 'Enter Stage as Host'
                  : 'Join Auditorium'
                : 'Join Room'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
