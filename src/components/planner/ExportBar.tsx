import { useRef } from 'react';
import { Copy, Download, RotateCcw, Upload } from 'lucide-react';
import { usePlannerStore } from '../../store/plannerStore';
import { useRoomStore } from '../../store/roomStore';
import {
  downloadTextFile,
  parseImportedPlannerJson,
  plannerToJson,
  plannerToMarkdown,
} from '../../utils/export';

export function ExportBar() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const planner = usePlannerStore((s) => s.planner);
  const selfName =
    useRoomStore((s) => s.members.find((m) => m.id === s.selfId)?.name) ?? 'Founder';

  const handleCopyMarkdown = async () => {
    const md = plannerToMarkdown(planner);
    try {
      await navigator.clipboard.writeText(md);
      useRoomStore.getState().pushToast('Copied Markdown summary to clipboard!', 'success');
    } catch {
      downloadTextFile('aerolette-war-room-summary.md', md, 'text/markdown');
      useRoomStore.getState().pushToast('Downloaded Markdown summary.', 'success');
    }
  };

  const handleDownloadMd = () => {
    const md = plannerToMarkdown(planner);
    downloadTextFile('aerolette-war-room-summary.md', md, 'text/markdown');
    useRoomStore.getState().pushToast('Downloaded aerolette-war-room-summary.md', 'success');
  };

  const handleDownloadJson = () => {
    const json = plannerToJson(planner);
    downloadTextFile('aerolette-war-room-session.json', json, 'application/json');
    useRoomStore.getState().pushToast('Downloaded JSON session backup.', 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      e.target.value = '';
      useRoomStore
        .getState()
        .pushToast('File too large (max 2 MB JSON backup).', 'warning');
      return;
    }
    const text = await file.text();
    const parsed = parseImportedPlannerJson(text);
    e.target.value = '';
    if (!parsed) {
      useRoomStore
        .getState()
        .pushToast('Invalid JSON session file — expected Aerolette schema.', 'warning');
      return;
    }
    usePlannerStore.getState().importPlanner(parsed, selfName);
    useRoomStore.getState().pushToast('Session restored from JSON!', 'success');
  };

  const handleReset = () => {
    if (!window.confirm('Reset the planner for everyone in this meeting?')) return;
    usePlannerStore.getState().resetToSeed(selfName);
    useRoomStore.getState().pushToast('Planner reset to Aerolette defaults.', 'info');
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        onClick={() => void handleCopyMarkdown()}
        className="flex items-center gap-1 rounded-xl bg-sky-400 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 transition hover:bg-sky-300"
      >
        <Copy className="h-3 w-3" />
        Copy MD
      </button>
      <button
        onClick={handleDownloadMd}
        className="flex items-center gap-1 rounded-xl border border-white/12 bg-white/8 px-2.5 py-1.5 text-[11px] font-semibold text-slate-100 hover:bg-white/14"
      >
        <Download className="h-3 w-3" />
        .md
      </button>
      <button
        onClick={handleDownloadJson}
        className="flex items-center gap-1 rounded-xl border border-white/12 bg-white/8 px-2.5 py-1.5 text-[11px] font-semibold text-slate-100 hover:bg-white/14"
      >
        <Download className="h-3 w-3" />
        .json
      </button>
      <button
        onClick={() => fileInputRef.current?.click()}
        className="flex items-center gap-1 rounded-xl border border-white/12 bg-white/8 px-2.5 py-1.5 text-[11px] font-semibold text-slate-100 hover:bg-white/14"
      >
        <Upload className="h-3 w-3" />
        Import
      </button>
      <button
        onClick={handleReset}
        title="Reset planner back to seeded Aerolette plan"
        className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2 py-1.5 text-[11px] text-slate-400 hover:bg-white/10 hover:text-white"
      >
        <RotateCcw className="h-3 w-3" />
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => void handleImportFile(e)}
      />
    </div>
  );
}
