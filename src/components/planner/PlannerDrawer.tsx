import { CheckSquare, Kanban, Map, PenLine, UploadCloud, X } from 'lucide-react';
import { usePlannerStore } from '../../store/plannerStore';
import { useRoomStore } from '../../store/roomStore';
import { formatTime } from '../../utils/id';
import { ExportBar } from './ExportBar';
import { PipelineTab } from './PipelineTab';
import { RoadmapTab } from './RoadmapTab';
import { TasksTab } from './TasksTab';
import { UploadTab } from './UploadTab';
import { WriteTab } from './WriteTab';

const TABS: {
  id: 'board' | 'deals' | 'tasks' | 'upload' | 'write';
  label: string;
  icon: typeof Map;
}[] = [
  { id: 'board', label: 'Board', icon: Map },
  { id: 'deals', label: 'Deals', icon: Kanban },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'upload', label: 'Upload', icon: UploadCloud },
  { id: 'write', label: 'Write', icon: PenLine },
];

export function PlannerDrawer() {
  const isOpen = useRoomStore((s) => s.isPlannerOpen);
  const tab = useRoomStore((s) => s.plannerTab);
  const screenContent = useRoomStore((s) => s.screenContent);
  const updatedAt = usePlannerStore((s) => s.planner.updatedAt);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#141720]/55 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="animate-float-in flex h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl border border-white/15 bg-[#1e222e]/98 shadow-2xl sm:h-[85vh] sm:rounded-3xl">
        {/* Clean Minimal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#252a38] px-4 py-3 sm:px-5">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Board &amp; Screen
            </h2>
            <p className="text-[11px] text-slate-400">
              {screenContent.kind === 'upload'
                ? `Showing file: ${screenContent.fileName}`
                : screenContent.kind === 'note'
                ? 'Showing your custom note on screen'
                : `Showing live board • Saved ${formatTime(updatedAt)}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(tab === 'board' || tab === 'deals' || tab === 'tasks') && <ExportBar />}
            <button
              onClick={() => useRoomStore.getState().setPlannerOpen(false)}
              className="rounded-xl border border-white/10 bg-white/8 p-1.5 text-slate-300 transition hover:bg-white/15 hover:text-white"
              title="Back to room"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 5 Clean, Simple Tabs */}
        <div className="war-scroll flex items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-[#212635] px-4 py-2">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            const isLiveOnScreen =
              (t.id === 'upload' && screenContent.kind === 'upload') ||
              (t.id === 'write' && screenContent.kind === 'note');
            return (
              <button
                key={t.id}
                onClick={() => useRoomStore.getState().setPlannerTab(t.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-teal-400 text-slate-950 shadow'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                {isLiveOnScreen && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      active ? 'bg-slate-950' : 'bg-emerald-400'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="war-scroll flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === 'board' && <RoadmapTab />}
          {tab === 'deals' && <PipelineTab />}
          {tab === 'tasks' && <TasksTab />}
          {tab === 'upload' && <UploadTab />}
          {tab === 'write' && <WriteTab />}
        </div>
      </div>
    </div>
  );
}
