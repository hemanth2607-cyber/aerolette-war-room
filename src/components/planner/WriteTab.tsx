import { useState } from 'react';
import { Monitor, Trash2 } from 'lucide-react';
import { useRoomStore } from '../../store/roomStore';
import type { ScreenNoteTheme } from '../../types';

const THEMES: { id: ScreenNoteTheme; label: string; preview: string }[] = [
  { id: 'slate', label: 'Dark', preview: 'bg-[#1f2533] text-white border-white/15' },
  { id: 'light', label: 'White', preview: 'bg-slate-100 text-slate-900 border-slate-300' },
  { id: 'sky', label: 'Ocean', preview: 'bg-[#0c3554] text-sky-50 border-sky-400/35' },
];

export function WriteTab() {
  const screenContent = useRoomStore((s) => s.screenContent);
  const initialNote = screenContent.kind === 'note' ? screenContent : null;

  const [title, setTitle] = useState(initialNote?.title ?? '');
  const [body, setBody] = useState(initialNote?.body ?? '');
  const [theme, setTheme] = useState<ScreenNoteTheme>(initialNote?.theme ?? 'light');

  const handleShow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !body.trim()) return;
    useRoomStore.getState().setScreenNote(title, body, theme);
  };

  const handleClear = async () => {
    setTitle('');
    setBody('');
    await useRoomStore.getState().clearScreenContent();
  };

  const activeTheme = THEMES.find((t) => t.id === theme) ?? THEMES[1];
  const isShowingNote = screenContent.kind === 'note';

  return (
    <form onSubmit={handleShow} className="mx-auto max-w-3xl space-y-5">
      <div>
        <h3 className="font-display text-lg font-semibold text-white">
          Write Directly to the Big Screen
        </h3>
        <p className="mt-1 text-xs text-slate-400">
          Type a headline, talking points, or announcement and beam it straight onto the 3D wall screen for everyone.
        </p>
      </div>

      {/* Theme Picker */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-300">Screen Style:</span>
        {THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTheme(t.id)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              theme === t.id
                ? 'border-teal-400 bg-teal-400/20 text-teal-100'
                : 'border-white/12 bg-[#2a2f3e] text-slate-300 hover:border-white/25'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Editor */}
      <div className="space-y-3 rounded-3xl border border-white/10 bg-[#252a38] p-4">
        <input
          type="text"
          maxLength={140}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Headline (e.g. Today's Goals)"
          className="w-full rounded-xl border border-white/12 bg-[#1c202c] px-4 py-2.5 text-base font-bold text-white placeholder:text-slate-500 focus:border-teal-400 focus:outline-none"
        />
        <textarea
          rows={5}
          maxLength={1800}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write points to display on screen…"
          className="war-scroll w-full resize-none rounded-xl border border-white/12 bg-[#1c202c] px-4 py-3 text-sm leading-relaxed text-white placeholder:text-slate-500 focus:border-teal-400 focus:outline-none"
        />

        {/* Mini Live Preview */}
        <div className={`rounded-2xl border p-4 transition ${activeTheme.preview}`}>
          <p className="text-[10px] font-bold tracking-wider uppercase opacity-60">
            Preview on 3D Screen
          </p>
          <p className="mt-1 text-lg font-bold">
            {title.trim() || 'Your headline appears here'}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-xs opacity-85">
            {body.trim() || 'Your notes will be rendered cleanly on the wall screen.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {isShowingNote ? (
            <button
              type="button"
              onClick={() => void handleClear()}
              className="flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-4 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-500 hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove from Screen
            </button>
          ) : (
            <span className="text-[11px] text-slate-400">
              {body.length}/1800 chars
            </span>
          )}

          <button
            type="submit"
            disabled={!title.trim() && !body.trim()}
            className="flex items-center gap-2 rounded-xl bg-teal-400 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-teal-400/20 transition hover:bg-teal-300 disabled:opacity-40"
          >
            <Monitor className="h-4 w-4" />
            Show on Screen
          </button>
        </div>
      </div>
    </form>
  );
}
