import type { SoundEffectId } from '../types';

export const SOUNDBOARD_ITEMS: {
  id: SoundEffectId;
  emoji: string;
  label: string;
  src: string;
  volume: number;
}[] = [
  { id: 'clap', emoji: '👏', label: 'Clap', src: '/sfx/clap.mp3', volume: 0.78 },
  { id: 'laugh', emoji: '😂', label: 'Laugh', src: '/sfx/laugh.mp3', volume: 0.78 },
  { id: 'cricket', emoji: '🦗', label: 'Cricket', src: '/sfx/cricket.mp3', volume: 0.75 },
  { id: 'sadhorn', emoji: '🎺', label: 'Sad Horn', src: '/sfx/sadhorn.mp3', volume: 0.72 },
];

/**
 * Plays real preloaded MP3 sound effects served from /public/sfx/.
 * Syncs across peers via RealtimeEvent ('sfx:play').
 */
class SoundboardEngine {
  private cache = new Map<SoundEffectId, HTMLAudioElement>();
  private preloaded = false;

  preload(): void {
    if (this.preloaded) return;
    this.preloaded = true;
    for (const item of SOUNDBOARD_ITEMS) {
      const audio = new Audio(item.src);
      audio.preload = 'auto';
      audio.volume = item.volume;
      this.cache.set(item.id, audio);
    }
  }

  play(id: SoundEffectId): void {
    this.preload();
    const item = SOUNDBOARD_ITEMS.find((s) => s.id === id);
    if (!item) return;

    const base = this.cache.get(id);
    if (!base) return;

    // Stop any previous playback of this same effect and restart cleanly
    try {
      base.pause();
      base.currentTime = 0;
      base.volume = item.volume;
      void base.play().catch(() => {
        // Ignore browser autoplay restrictions before first user gesture
      });
    } catch {
      const fallback = new Audio(item.src);
      fallback.volume = item.volume;
      void fallback.play().catch(() => {});
    }
  }
}

export const soundboard = new SoundboardEngine();
