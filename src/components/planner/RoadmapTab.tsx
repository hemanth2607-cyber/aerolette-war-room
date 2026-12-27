import { useState } from 'react';
import { Check, Monitor, Plus, Trash2 } from 'lucide-react';
import { usePlannerStore } from '../../store/plannerStore';
import { useRoomStore } from '../../store/roomStore';
import type { PhaseStatus } from '../../types';

const STATUS_STYLE: Record<PhaseStatus, string> = {
  active: 'bg-emerald-400/20 text-emerald-200',
  planning: 'bg-sky-400/20 text-sky-200',
  'at-risk': 'bg-rose-400/20 text-rose-200',
  completed: 'bg-indigo-400/20 text-indigo-200',
  locked: 'bg-white/10 text-slate-300',
};

/**
 * Simplified, easy-to-read Board view:
 * 1) Today's Agenda (syncs straight to the 3D wall screen)
 * 2) 3 simple Phase checklists (Tech / Fashion / Food Fleet)
 */
export function RoadmapTab() {
  const planner = usePlannerStore((s) => s.planner);
  const screenContent = useRoomStore((s) => s.screenContent);
  const members = useRoomStore((s) => s.members);
  const selfName =
    useRoomStore((s) => s.members.find((m) => m.id === s.selfId)?.name) ?? 'Host';

  const leadOptions = Array.from(
    new Set([
      'Host',
      'Product Lead',
      'Growth Lead',
      'Operations Lead',
      ...members.map((m) => m.name),
      ...planner.phases.map((p) => p.ownerName),
    ])
  );

  const [addingFor, setAddingFor] = useState<string | null>(null);
  const [newItem, setNewItem] = useState('');

  const handleAddItem = (phaseId: string) => {
    if (!newItem.trim()) return;
    usePlannerStore.getState().addGate(phaseId, newItem.trim(), '', selfName);
    setNewItem('');
    setAddingFor(null);
  };

  return (
    <div className="space-y-5">
      {/* Simple Agenda Row */}
      <div className="rounded-2xl border border-teal-400/25 bg-[#252a38] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="agenda-simple"
            className="text-xs font-bold tracking-wide text-teal-300 uppercase"
          >
            Today&apos;s Agenda
          </label>
          {screenContent.kind !== 'planner' && (
            <button
              onClick={() => void useRoomStore.getState().clearScreenContent()}
              className="flex items-center gap-1 rounded-full bg-teal-400/15 px-3 py-1 text-[11px] font-semibold text-teal-200 hover:bg-teal-400/25"
            >
              <Monitor className="h-3 w-3" />
              Show Board on Screen
            </button>
          )}
        </div>
        <input
          id="agenda-simple"
          type="text"
          value={planner.agenda}
          onChange={(e) => usePlannerStore.getState().setAgenda(e.target.value, selfName)}
          placeholder="What are we deciding today?"
          className="mt-2 w-full rounded-xl border border-white/12 bg-[#1c202c] px-3.5 py-2.5 text-sm font-medium text-white placeholder:text-slate-500 focus:border-teal-400 focus:outline-none"
        />
      </div>

      {/* 3 Clean Goal Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {planner.phases.map((phase) => {
          const done = phase.gates.filter((g) => g.checked).length;
          const total = phase.gates.length;
          const pct = total === 0 ? 0 : Math.round((done / total) * 100);
          return (
            <div
              key={phase.id}
              className="flex flex-col rounded-2xl border border-white/10 bg-[#252a38] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="h-2.5 w-10 rounded-full"
                  style={{ backgroundColor: phase.accentColor }}
                />
                <select
                  value={phase.status}
                  onChange={(e) =>
                    usePlannerStore
                      .getState()
                      .setPhaseStatus(phase.id, e.target.value as PhaseStatus, selfName)
                  }
                  className={`cursor-pointer rounded-full border-0 px-2.5 py-0.5 text-[10px] font-bold uppercase focus:outline-none ${STATUS_STYLE[phase.status]}`}
                >
                  <option value="active" className="bg-[#232735] text-white">Active</option>
                  <option value="planning" className="bg-[#232735] text-white">Planning</option>
                  <option value="at-risk" className="bg-[#232735] text-white">At Risk</option>
                  <option value="completed" className="bg-[#232735] text-white">Done</option>
                  <option value="locked" className="bg-[#232735] text-white">Later</option>
                </select>
              </div>

              <h3 className="font-display mt-3 text-base font-semibold text-white">
                {phase.title}
              </h3>

              <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                <select
                  value={phase.ownerName}
                  onChange={(e) => {
                    const name = e.target.value;
                    const match = members.find((m) => m.name === name);
                    usePlannerStore
                      .getState()
                      .updatePhase(phase.id, { ownerName: name, ownerId: match?.id ?? phase.ownerId }, selfName);
                  }}
                  className="bg-transparent text-[11px] font-medium text-slate-300 focus:outline-none"
                >
                  {leadOptions.map((name) => (
                    <option key={name} value={name} className="bg-[#232735] text-white">
                      Lead: {name}
                    </option>
                  ))}
                </select>
                <span className="font-mono">{done}/{total}</span>
              </div>

              {/* Progress Bar */}
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#1a1d27]">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${pct}%`, backgroundColor: phase.accentColor }}
                />
              </div>

              {/* Clean Checklist */}
              <div className="mt-3 flex-1 space-y-1.5">
                {phase.gates.map((g) => (
                  <div
                    key={g.id}
                    className={`group flex items-center gap-2 rounded-xl px-2 py-1.5 transition ${
                      g.checked ? 'bg-emerald-400/[0.08]' : 'bg-[#1e222f]'
                    }`}
                  >
                    <button
                      onClick={() => usePlannerStore.getState().toggleGate(phase.id, g.id, selfName)}
                      className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition ${
                        g.checked
                          ? 'border-emerald-400 bg-emerald-400 text-slate-950'
                          : 'border-slate-500 hover:border-white'
                      }`}
                    >
                      {g.checked && <Check className="h-3 w-3 stroke-[3]" />}
                    </button>
                    <span
                      className={`flex-1 text-xs ${
                        g.checked ? 'text-emerald-200/80 line-through' : 'text-slate-100'
                      }`}
                    >
                      {g.label}
                      {g.metric ? (
                        <span className="ml-1.5 text-[10px] text-slate-400">({g.metric})</span>
                      ) : null}
                    </span>
                    <button
                      onClick={() => usePlannerStore.getState().removeGate(phase.id, g.id, selfName)}
                      className="rounded p-0.5 text-slate-500 opacity-50 hover:text-rose-300 hover:opacity-100"
                      title="Remove item"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>

              {addingFor === phase.id ? (
                <div className="mt-3 flex gap-1.5">
                  <input
                    autoFocus
                    type="text"
                    value={newItem}
                    onChange={(e) => setNewItem(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddItem(phase.id)}
                    placeholder="New milestone…"
                    className="flex-1 rounded-lg bg-[#1a1d27] px-2.5 py-1.5 text-xs text-white focus:outline-none"
                  />
                  <button
                    onClick={() => handleAddItem(phase.id)}
                    className="rounded-lg bg-teal-400 px-3 py-1 text-xs font-bold text-slate-950"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setAddingFor(phase.id)}
                  className="mt-3 flex items-center justify-center gap-1 rounded-xl border border-dashed border-white/15 py-1.5 text-[11px] font-medium text-slate-400 transition hover:border-teal-400/50 hover:text-teal-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add goal
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
