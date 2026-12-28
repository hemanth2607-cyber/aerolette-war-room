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

const ACCENT_COLORS = ['#0f9d8f', '#65b5ff', '#ff964f', '#9f85ff', '#ff768a', '#facc15'];

/**
 * Clean, empty-by-default Board view:
 * 1) Today's Agenda (syncs straight to the 3D Smart Board)
 * 2) User-created goal cards with checklists
 */
export function RoadmapTab() {
  const planner = usePlannerStore((s) => s.planner);
  const screenContent = useRoomStore((s) => s.screenContent);
  const members = useRoomStore((s) => s.members);
  const selfId = useRoomStore((s) => s.selfId);
  const selfName = members.find((m) => m.id === selfId)?.name ?? 'Host';

  const leadOptions = Array.from(
    new Set([selfName, 'Host', ...members.map((m) => m.name)])
  );

  const [addingFor, setAddingFor] = useState<string | null>(null);
  const [newItem, setNewItem] = useState('');

  const [newCardTitle, setNewCardTitle] = useState('');
  const [newCardLead, setNewCardLead] = useState(selfName);
  const [newCardColor, setNewCardColor] = useState(ACCENT_COLORS[0]);
  const [showNewCard, setShowNewCard] = useState(false);

  const handleAddItem = (phaseId: string) => {
    if (!newItem.trim()) return;
    usePlannerStore.getState().addGate(phaseId, newItem.trim(), '', selfName);
    setNewItem('');
    setAddingFor(null);
  };

  const handleAddCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCardTitle.trim()) return;
    usePlannerStore
      .getState()
      .addPhase(newCardTitle.trim(), newCardLead || selfName, newCardColor, selfName);
    setNewCardTitle('');
    setShowNewCard(false);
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
          <div className="flex items-center gap-2">
            {screenContent.kind !== 'planner' && (
              <button
                onClick={() => void useRoomStore.getState().clearScreenContent()}
                className="flex items-center gap-1 rounded-full bg-teal-400/15 px-3 py-1 text-[11px] font-semibold text-teal-200 hover:bg-teal-400/25"
              >
                <Monitor className="h-3 w-3" />
                Show Board on Screen
              </button>
            )}
            <button
              onClick={() => setShowNewCard((v) => !v)}
              className="flex items-center gap-1 rounded-full bg-teal-400 px-3 py-1 text-[11px] font-bold text-slate-950 transition hover:bg-teal-300"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Card
            </button>
          </div>
        </div>
        <input
          id="agenda-simple"
          type="text"
          maxLength={400}
          value={planner.agenda}
          onChange={(e) => usePlannerStore.getState().setAgenda(e.target.value, selfName)}
          placeholder="What are we deciding today?"
          className="mt-2 w-full rounded-xl border border-white/12 bg-[#1c202c] px-3.5 py-2.5 text-sm font-medium text-white placeholder:text-slate-500 focus:border-teal-400 focus:outline-none"
        />
      </div>

      {/* Inline New Card Form */}
      {showNewCard && (
        <form
          onSubmit={handleAddCard}
          className="rounded-2xl border border-teal-400/35 bg-[#252a38] p-4"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              autoFocus
              type="text"
              maxLength={160}
              value={newCardTitle}
              onChange={(e) => setNewCardTitle(e.target.value)}
              placeholder="Card title (e.g. Launch Checklist, Sprint Goals…)"
              className="min-w-[200px] flex-1 rounded-xl border border-white/12 bg-[#1c202c] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-teal-400 focus:outline-none"
            />
            <select
              value={newCardLead}
              onChange={(e) => setNewCardLead(e.target.value)}
              className="rounded-xl border border-white/12 bg-[#1c202c] px-2.5 py-2 text-xs text-white focus:outline-none"
            >
              {leadOptions.map((name) => (
                <option key={name} value={name} className="bg-[#232735]">
                  Lead: {name}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1">
              {ACCENT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewCardColor(c)}
                  className={`h-5 w-5 rounded-full border-2 transition ${
                    newCardColor === c ? 'scale-110 border-white' : 'border-transparent opacity-70'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <button
              type="submit"
              disabled={!newCardTitle.trim()}
              className="rounded-xl bg-teal-400 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-teal-300 disabled:opacity-40"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setShowNewCard(false)}
              className="rounded-xl border border-white/15 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Goal Cards Grid (or Clean Empty State) */}
      {planner.phases.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#252a38]/55 px-6 py-12 text-center">
          <p className="text-sm font-semibold text-white">No board cards yet</p>
          <p className="mt-1 text-xs text-slate-400">
            Create your first goal or checklist card to share it live on the Smart Board.
          </p>
          <button
            onClick={() => setShowNewCard(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-400 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-teal-300"
          >
            <Plus className="h-3.5 w-3.5" />
            Add First Card
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {planner.phases.map((phase) => {
            const done = phase.gates.filter((g) => g.checked).length;
            const total = phase.gates.length;
            const pct = total === 0 ? 0 : Math.round((done / total) * 100);
            const cardLeads = Array.from(new Set([...leadOptions, phase.ownerName]));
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
                  <div className="flex items-center gap-1.5">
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
                    <button
                      onClick={() => usePlannerStore.getState().deletePhase(phase.id, selfName)}
                      title="Delete card"
                      className="rounded-lg p-1 text-slate-500 transition hover:bg-rose-500/20 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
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
                        .updatePhase(
                          phase.id,
                          { ownerName: name, ownerId: match?.id ?? phase.ownerId },
                          selfName
                        );
                    }}
                    className="bg-transparent text-[11px] font-medium text-slate-300 focus:outline-none"
                  >
                    {cardLeads.map((name) => (
                      <option key={name} value={name} className="bg-[#232735] text-white">
                        Lead: {name}
                      </option>
                    ))}
                  </select>
                  <span className="font-mono">
                    {done}/{total}
                  </span>
                </div>

                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#1a1d27]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct}%`, backgroundColor: phase.accentColor }}
                  />
                </div>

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
                      maxLength={240}
                      value={newItem}
                      onChange={(e) => setNewItem(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddItem(phase.id)}
                      placeholder="New goal item…"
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
      )}
    </div>
  );
}
