import { Sparkles, X } from 'lucide-react';
import { HAIR_COLOR_HEX } from '../../data/seed';
import { useRoomStore } from '../../store/roomStore';
import type {
  BadgeId,
  HairColorId,
  HairStyle,
  HeadwearId,
  OutfitId,
} from '../../types';

const OUTFITS: { id: OutfitId; label: string }[] = [
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'dress', label: 'Dress' },
  { id: 'blazer', label: 'Blazer' },
  { id: 'vest', label: 'Vest' },
];

const HAIR_STYLES: { id: HairStyle; label: string }[] = [
  { id: 'short', label: 'Short' },
  { id: 'bun', label: 'Top Bun' },
  { id: 'bob', label: 'Bob' },
  { id: 'spiky', label: 'Spiky' },
  { id: 'curly', label: 'Curly' },
  { id: 'none', label: 'Bald' },
];

const HAIR_COLORS: { id: HairColorId; label: string }[] = [
  { id: 'dark', label: 'Dark' },
  { id: 'brown', label: 'Brown' },
  { id: 'auburn', label: 'Auburn' },
  { id: 'blonde', label: 'Blonde' },
  { id: 'silver', label: 'Silver' },
];

const HEADWEAR: { id: HeadwearId; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'headband', label: 'Hairband' },
  { id: 'bow', label: 'Bow' },
  { id: 'crown', label: 'Crown' },
  { id: 'headphones', label: 'Headset' },
  { id: 'cap', label: 'Cap' },
];

const BADGES: { id: BadgeId; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'flower', label: 'Flower' },
  { id: 'star', label: 'Star' },
  { id: 'heart', label: 'Heart' },
  { id: 'sparkle', label: 'Gem' },
];

export function CosmeticsModal() {
  const isOpen = useRoomStore((s) => s.isCosmeticsModalOpen);
  const selfId = useRoomStore((s) => s.selfId);
  const self = useRoomStore((s) => s.members.find((m) => m.id === selfId));

  if (!isOpen || !self) return null;
  const c = self.cosmetics;
  const update = (patch: Partial<typeof c>) =>
    useRoomStore.getState().updateSelfCosmetics(patch);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#181b25]/65 p-4 backdrop-blur-sm">
      <div className="animate-float-in relative w-full max-w-md rounded-3xl border border-white/15 bg-[#252938]/98 p-5 shadow-2xl">
        <button
          onClick={() => useRoomStore.getState().setCosmeticsModalOpen(false)}
          className="absolute top-4 right-4 rounded-xl p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-2xl text-sm font-bold text-slate-950 shadow"
            style={{ backgroundColor: self.avatarColor }}
          >
            {self.name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <h2 className="font-display flex items-center gap-1.5 text-lg font-semibold text-white">
              <Sparkles className="h-4 w-4 text-sky-300" />
              Cosmetics
            </h2>
            <p className="text-[11px] text-slate-400">
              {self.name} • Name, role &amp; color are locked during meetings
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3.5 text-xs">
          {/* Outfit */}
          <div>
            <span className="text-[11px] font-semibold text-slate-300">Outfit</span>
            <div className="mt-1.5 grid grid-cols-4 gap-1.5">
              {OUTFITS.map((o) => (
                <button
                  key={o.id}
                  onClick={() => update({ outfit: o.id })}
                  className={`rounded-xl border py-1.5 text-[11px] font-semibold transition ${
                    c.outfit === o.id
                      ? 'border-sky-400 bg-sky-400/20 text-sky-100'
                      : 'border-white/10 bg-[#2d3242] text-slate-300 hover:border-white/25'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          {/* Hair Style */}
          <div>
            <span className="text-[11px] font-semibold text-slate-300">Hair Style</span>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {HAIR_STYLES.map((h) => (
                <button
                  key={h.id}
                  onClick={() => update({ hairStyle: h.id })}
                  className={`rounded-xl border py-1.5 text-[11px] font-semibold transition ${
                    c.hairStyle === h.id
                      ? 'border-sky-400 bg-sky-400/20 text-sky-100'
                      : 'border-white/10 bg-[#2d3242] text-slate-300 hover:border-white/25'
                  }`}
                >
                  {h.label}
                </button>
              ))}
            </div>
          </div>

          {/* Hair Color */}
          <div>
            <span className="text-[11px] font-semibold text-slate-300">Hair Color</span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {HAIR_COLORS.map((hc) => (
                <button
                  key={hc.id}
                  onClick={() => update({ hairColor: hc.id })}
                  className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    c.hairColor === hc.id
                      ? 'border-white bg-white/15 text-white'
                      : 'border-white/10 bg-[#2d3242] text-slate-300 hover:border-white/25'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: HAIR_COLOR_HEX[hc.id] }}
                  />
                  {hc.label}
                </button>
              ))}
            </div>
          </div>

          {/* Headwear / Hairbands */}
          <div>
            <span className="text-[11px] font-semibold text-slate-300">
              Headband / Headwear
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {HEADWEAR.map((hw) => (
                <button
                  key={hw.id}
                  onClick={() => update({ headwear: hw.id })}
                  className={`rounded-xl border py-1.5 text-[11px] font-semibold transition ${
                    c.headwear === hw.id
                      ? 'border-sky-400 bg-sky-400/20 text-sky-100'
                      : 'border-white/10 bg-[#2d3242] text-slate-300 hover:border-white/25'
                  }`}
                >
                  {hw.label}
                </button>
              ))}
            </div>
          </div>

          {/* Chest Badges */}
          <div>
            <span className="text-[11px] font-semibold text-slate-300">Badge</span>
            <div className="mt-1.5 grid grid-cols-5 gap-1.5">
              {BADGES.map((b) => (
                <button
                  key={b.id}
                  onClick={() => update({ badge: b.id })}
                  className={`rounded-xl border py-1.5 text-[10.5px] font-semibold transition ${
                    c.badge === b.id
                      ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                      : 'border-white/10 bg-[#2d3242] text-slate-300 hover:border-white/25'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          {/* Glasses toggle */}
          <button
            onClick={() => update({ glasses: !c.glasses })}
            className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              c.glasses
                ? 'border-sky-400 bg-sky-400/18 text-sky-100'
                : 'border-white/10 bg-[#2d3242] text-slate-300 hover:border-white/25'
            }`}
          >
            <span>Wear Glasses</span>
            <span className="rounded-full bg-black/25 px-2 py-0.5 text-[10px]">
              {c.glasses ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <button
          onClick={() => useRoomStore.getState().setCosmeticsModalOpen(false)}
          className="mt-4 w-full rounded-2xl bg-sky-400 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-sky-300"
        >
          Done
        </button>
      </div>
    </div>
  );
}
