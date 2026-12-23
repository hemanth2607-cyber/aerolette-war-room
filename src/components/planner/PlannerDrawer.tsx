import { CheckSquare, Kanban, Map, X } from 'lucide-react';
import { usePlannerStore } from '../../store/plannerStore';
import { useRoomStore } from '../../store/roomStore';
import { formatTime } from '../../utils/id';
import { ExportBar } from './ExportBar';
import { PipelineTab } from './PipelineTab';
import { RoadmapTab } from './RoadmapTab';
import { TasksTab } from './TasksTab';

export function PlannerDrawer() {
  const isOpen = useRoomStore((s) => s.isPlannerOpen);
  const tab = useRoomStore((s) => s.plannerTab);
  const updatedAt = usePlannerStore((s) => s.planner.updatedAt);
  const updatedBy = usePlannerStore((s) => s.planner.updatedBy);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#141720]/55 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="animate-float-in flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-t-3xl border border-white/15 bg-[#202432]/98 shadow-2xl sm:h-[86vh] sm:rounded-3xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#252a3a] px-4 py-3 sm:px-5">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Aerolette Live Startup Planner
            </h2>
            <p className="text-[11px] text-slate-400">
              Changes sync across tabs &amp; update the 3D whiteboard • Saved{' '}
              {formatTime(updatedAt)} by {updatedBy}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ExportBar />
            <button
              onClick={() => useRoomStore.getState().setPlannerOpen(false)}
              className="rounded-xl border border-white/10 bg-white/8 p-1.5 text-slate-300 transition hover:bg-white/15 hover:text-white"
              title="Back to conference room"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 border-b border-white/10 bg-[#222635] px-4 py-2">
          <button
            onClick={() => useRoomStore.getState().setPlannerTab('roadmap')}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'roadmap'
                ? 'bg-sky-400 text-slate-950 shadow'
                : 'text-slate-300 hover:bg-white/8 hover:text-white'
            }`}
          >
            <Map className="h-3.5 w-3.5" />
            Roadmap &amp; Gates
          </button>
          <button
            onClick={() => useRoomStore.getState().setPlannerTab('pipeline')}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'pipeline'
                ? 'bg-sky-400 text-slate-950 shadow'
                : 'text-slate-300 hover:bg-white/8 hover:text-white'
            }`}
          >
            <Kanban className="h-3.5 w-3.5" />
            4/Mo Pipeline
          </button>
          <button
            onClick={() => useRoomStore.getState().setPlannerTab('tasks')}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'tasks'
                ? 'bg-sky-400 text-slate-950 shadow'
                : 'text-slate-300 hover:bg-white/8 hover:text-white'
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5" />
            Tasks &amp; Decisions
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="war-scroll flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === 'roadmap' && <RoadmapTab />}
          {tab === 'pipeline' && <PipelineTab />}
          {tab === 'tasks' && <TasksTab />}
        </div>
      </div>
    </div>
  );
}
