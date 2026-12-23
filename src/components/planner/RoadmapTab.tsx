import { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { FOUNDING_TEAM } from '../../data/seed';
import { usePlannerStore } from '../../store/plannerStore';
import { useRoomStore } from '../../store/roomStore';
import type { PhaseStatus } from '../../types';

const STATUS_OPTIONS: { value: PhaseStatus; label: string; style: string }[] = [
  { value: 'active', label: 'Active', style: 'bg-emerald-400/20 text-emerald-200 border-emerald-400/35' },
  { value: 'planning', label: 'Planning', style: 'bg-sky-400/20 text-sky-200 border-sky-400/35' },
  { value: 'at-risk', label: 'At Risk', style: 'bg-rose-400/20 text-rose-200 border-rose-400/35' },
  { value: 'completed', label: 'Completed', style: 'bg-indigo-400/20 text-indigo-200 border-indigo-400/35' },
  { value: 'locked', label: 'Locked', style: 'bg-white/10 text-slate-300 border-white/15' },
];

export function RoadmapTab() {
  const planner = usePlannerStore((s) => s.planner);
  const selfName =
    useRoomStore((s) => s.members.find((m) => m.id === s.selfId)?.name) ?? 'Founder';

  const [newGateFor, setNewGateFor] = useState<string | null>(null);
  const [newGateLabel, setNewGateLabel] = useState('');
  const [newGateMetric, setNewGateMetric] = useState('');

  const handleAddGate = (phaseId: string) => {
    if (!newGateLabel.trim()) return;
    usePlannerStore
      .getState()
      .addGate(phaseId, newGateLabel.trim(), newGateMetric.trim() || 'TBD', selfName);
    setNewGateLabel('');
    setNewGateMetric('');
    setNewGateFor(null);
  };

  return (
    <div className="space-y-4">
      {/* Editable Active Agenda (syncs live onto 3D Front Wall Whiteboard!) */}
      <div className="rounded-2xl border border-sky-400/25 bg-[#2a3040] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="agenda-input"
            className="text-[11px] font-bold tracking-wider text-sky-300 uppercase"
          >
            Active Agenda (Shown on 3D Whiteboard)
          </label>
          <span className="text-[10px] text-slate-400">Live synced</span>
        </div>
        <input
          id="agenda-input"
          type="text"
          value={planner.agenda}
          onChange={(e) => usePlannerStore.getState().setAgenda(e.target.value, selfName)}
          className="mt-2 w-full rounded-xl border border-white/12 bg-[#1c202c] px-3 py-2 text-sm font-medium text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
          placeholder="Set the active meeting agenda…"
        />
      </div>

      {/* Phase 1 - 3 Cards */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
        {planner.phases.map((phase) => {
          const checkedCount = phase.gates.filter((g) => g.checked).length;
          const pct =
            phase.gates.length === 0
              ? 0
              : Math.round((checkedCount / phase.gates.length) * 100);
          const statusStyle =
            STATUS_OPTIONS.find((s) => s.value === phase.status)?.style ??
            STATUS_OPTIONS[4].style;

          return (
            <div
              key={phase.id}
              className="flex flex-col rounded-2xl border border-white/10 bg-[#2a2f3e] p-4 shadow-lg"
            >
              {/* Top row */}
              <div className="flex items-center justify-between gap-2">
                <span
                  className="rounded-lg px-2 py-0.5 text-[10px] font-bold text-slate-950 uppercase"
                  style={{ backgroundColor: phase.accentColor }}
                >
                  Phase {phase.phaseNumber}
                </span>

                <select
                  value={phase.status}
                  onChange={(e) =>
                    usePlannerStore
                      .getState()
                      .setPhaseStatus(phase.id, e.target.value as PhaseStatus, selfName)
                  }
                  className={`cursor-pointer rounded-lg border px-2 py-0.5 text-[10px] font-bold uppercase focus:outline-none ${statusStyle}`}
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option
                      key={opt.value}
                      value={opt.value}
                      className="bg-[#232735] text-white"
                    >
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Editable title & subtitle */}
              <input
                type="text"
                value={phase.title}
                onChange={(e) =>
                  usePlannerStore
                    .getState()
                    .updatePhase(phase.id, { title: e.target.value }, selfName)
                }
                className="font-display mt-2.5 w-full bg-transparent text-base font-semibold text-white focus:rounded focus:bg-white/5 focus:px-1 focus:outline-none"
              />
              <input
                type="text"
                value={phase.subtitle}
                onChange={(e) =>
                  usePlannerStore
                    .getState()
                    .updatePhase(phase.id, { subtitle: e.target.value }, selfName)
                }
                className="mt-0.5 w-full bg-transparent text-[11px] font-medium text-slate-400 focus:rounded focus:bg-white/5 focus:px-1 focus:outline-none"
              />

              {/* Owner & Target Milestone */}
              <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl bg-[#202432] p-2.5">
                <label className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">Owner</span>
                  <select
                    value={phase.ownerName}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      const match = FOUNDING_TEAM.find((m) => m.name === nextName);
                      usePlannerStore
                        .getState()
                        .updatePhase(
                          phase.id,
                          { ownerName: nextName, ownerId: match?.id ?? phase.ownerId },
                          selfName
                        );
                    }}
                    className="rounded-lg border border-white/10 bg-[#2a2f3e] px-2 py-0.5 text-[11px] font-semibold text-white focus:outline-none"
                  >
                    {FOUNDING_TEAM.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-[11px]">
                  <span className="text-slate-400">Target Milestone</span>
                  <input
                    type="text"
                    value={phase.targetMilestone}
                    onChange={(e) =>
                      usePlannerStore
                        .getState()
                        .updatePhase(
                          phase.id,
                          { targetMilestone: e.target.value },
                          selfName
                        )
                    }
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#2a2f3e] px-2 py-1 text-[11px] text-white focus:border-sky-400 focus:outline-none"
                  />
                </label>
              </div>

              {/* Gate progress bar */}
              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-300">Go / No-Go Gates</span>
                  <span className="font-mono text-slate-400">
                    {checkedCount}/{phase.gates.length} ({pct}%)
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#1a1d27]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: phase.accentColor,
                    }}
                  />
                </div>
              </div>

              {/* Numeric Gate Checkboxes */}
              <div className="mt-3 flex-1 space-y-1.5">
                {phase.gates.map((gate) => (
                  <div
                    key={gate.id}
                    className={`group flex items-start gap-2 rounded-xl border px-2 py-1.5 transition ${
                      gate.checked
                        ? 'border-emerald-400/25 bg-emerald-400/[0.08]'
                        : 'border-white/8 bg-[#232735]'
                    }`}
                  >
                    <button
                      onClick={() =>
                        usePlannerStore.getState().toggleGate(phase.id, gate.id, selfName)
                      }
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                        gate.checked
                          ? 'border-emerald-400 bg-emerald-400 text-slate-950'
                          : 'border-slate-500 hover:border-white'
                      }`}
                    >
                      {gate.checked && <Check className="h-3 w-3 stroke-[3]" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <input
                        type="text"
                        value={gate.label}
                        onChange={(e) =>
                          usePlannerStore
                            .getState()
                            .updateGate(phase.id, gate.id, { label: e.target.value }, selfName)
                        }
                        className={`w-full bg-transparent text-[11px] font-medium focus:outline-none ${
                          gate.checked ? 'text-emerald-100 line-through opacity-80' : 'text-slate-100'
                        }`}
                      />
                      <input
                        type="text"
                        value={gate.metric}
                        onChange={(e) =>
                          usePlannerStore
                            .getState()
                            .updateGate(phase.id, gate.id, { metric: e.target.value }, selfName)
                        }
                        className="mt-0.5 w-full bg-transparent font-mono text-[10px] text-sky-300 focus:outline-none"
                      />
                    </div>

                    <button
                      onClick={() =>
                        usePlannerStore.getState().removeGate(phase.id, gate.id, selfName)
                      }
                      title="Delete gate"
                      className="rounded p-0.5 text-slate-500 opacity-55 transition group-hover:opacity-100 hover:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Add Gate */}
              {newGateFor === phase.id ? (
                <div className="mt-2.5 space-y-1.5 rounded-xl border border-sky-400/30 bg-[#1e222e] p-2">
                  <input
                    type="text"
                    placeholder="Gate condition…"
                    value={newGateLabel}
                    onChange={(e) => setNewGateLabel(e.target.value)}
                    className="w-full rounded-lg bg-[#2a2f3e] px-2 py-1 text-[11px] text-white focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Metric target (e.g. >= 50 pre-orders)"
                    value={newGateMetric}
                    onChange={(e) => setNewGateMetric(e.target.value)}
                    className="w-full rounded-lg bg-[#2a2f3e] px-2 py-1 font-mono text-[11px] text-sky-200 focus:outline-none"
                  />
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => handleAddGate(phase.id)}
                      className="flex-1 rounded-lg bg-sky-400 py-1 text-[11px] font-bold text-slate-950"
                    >
                      Add
                    </button>
                    <button
                      onClick={() => setNewGateFor(null)}
                      className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] text-slate-300"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setNewGateFor(phase.id)}
                  className="mt-2.5 flex items-center justify-center gap-1 rounded-xl border border-dashed border-white/15 py-1.5 text-[11px] font-medium text-slate-400 transition hover:border-sky-400/50 hover:text-sky-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Gate
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
