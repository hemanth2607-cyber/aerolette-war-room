import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Edit3,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { usePlannerStore } from '../../store/plannerStore';
import { useRoomStore } from '../../store/roomStore';
import type { PipelineCard, PipelineStage } from '../../types';
import { computeProjectedProjectsPerMonth } from '../../utils/id';

const STAGES: { id: PipelineStage; label: string; color: string }[] = [
  { id: 'lead', label: 'Lead', color: '#94a3b8' },
  { id: 'contacted', label: 'Contacted', color: '#65b5ff' },
  { id: 'call', label: 'Call', color: '#a78bfa' },
  { id: 'proposal', label: 'Proposal', color: '#ffc84a' },
  { id: 'won', label: 'Won', color: '#57d1a5' },
];

export function PipelineTab() {
  const pipeline = usePlannerStore((s) => s.planner.pipeline);
  const math = usePlannerStore((s) => s.planner.outreachMath);
  const members = useRoomStore((s) => s.members);
  const selfName =
    useRoomStore((s) => s.members.find((m) => m.id === s.selfId)?.name) ?? 'Host';

  const ownerNames = Array.from(
    new Set([
      selfName,
      'Host',
      ...members.map((m) => m.name),
      ...pipeline.map((c) => c.ownerName),
    ])
  );

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<PipelineStage | null>(null);
  const [addingStage, setAddingStage] = useState<PipelineStage | null>(null);
  const [editingCard, setEditingCard] = useState<PipelineCard | null>(null);
  const [showMath, setShowMath] = useState(false);

  const [formCompany, setFormCompany] = useState('');
  const [formContact, setFormContact] = useState('');
  const [formValue, setFormValue] = useState('Hybrid Build');
  const [formOwner, setFormOwner] = useState(selfName);
  const [formNextStep, setFormNextStep] = useState('');

  const projected = computeProjectedProjectsPerMonth(math);
  const onTarget = projected.projectedWins >= 4;

  const openAddForm = (stage: PipelineStage) => {
    setEditingCard(null);
    setAddingStage(stage);
    setFormCompany('');
    setFormContact('');
    setFormValue('Hybrid Build');
    setFormOwner(selfName);
    setFormNextStep('');
  };

  const openEditForm = (card: PipelineCard) => {
    setAddingStage(null);
    setEditingCard(card);
    setFormCompany(card.company);
    setFormContact(card.contact);
    setFormValue(card.valueLabel);
    setFormOwner(card.ownerName);
    setFormNextStep(card.nextStep);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCompany.trim()) return;
    if (editingCard) {
      usePlannerStore.getState().updatePipelineCard(
        editingCard.id,
        {
          company: formCompany.trim(),
          contact: formContact.trim() || 'Decision Maker',
          valueLabel: formValue.trim() || 'Project',
          ownerName: formOwner,
          nextStep: formNextStep.trim() || 'Follow up',
        },
        selfName
      );
      setEditingCard(null);
    } else if (addingStage) {
      usePlannerStore.getState().addPipelineCard(
        {
          company: formCompany.trim(),
          contact: formContact.trim() || 'Decision Maker',
          valueLabel: formValue.trim() || 'Project',
          stage: addingStage,
          ownerName: formOwner,
          nextStep: formNextStep.trim() || 'Reach out with intro deck',
        },
        selfName
      );
      setAddingStage(null);
    }
  };

  const moveRelative = (card: PipelineCard, delta: number) => {
    const idx = STAGES.findIndex((s) => s.id === card.stage);
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= STAGES.length) return;
    usePlannerStore.getState().movePipelineCard(card.id, STAGES[nextIdx].id, selfName);
  };

  return (
    <div className="space-y-4">
      {/* Compact Collapsible Goal Math */}
      <div className="rounded-2xl border border-white/10 bg-[#252a38] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-teal-300" />
            <span className="text-xs font-semibold text-white">
              Goal: {projected.projectedWins.toFixed(1)} / 4 deals per month
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                onTarget
                  ? 'bg-emerald-400/20 text-emerald-200'
                  : 'bg-amber-400/15 text-amber-200'
              }`}
            >
              {onTarget ? 'On Track' : 'Below Goal'}
            </span>
            <button
              onClick={() => setShowMath((v) => !v)}
              className="rounded-lg border border-white/12 bg-white/6 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/12"
            >
              {showMath ? 'Hide Math' : 'Adjust Math'}
            </button>
          </div>
        </div>

        {showMath && (
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="rounded-xl bg-[#202432] p-2.5">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">Outreach / wk</span>
              <span className="font-mono font-bold text-white">{math.outreachPerWeek}</span>
            </div>
            <input
              type="range"
              min={5}
              max={150}
              step={5}
              value={math.outreachPerWeek}
              onChange={(e) =>
                usePlannerStore
                  .getState()
                  .setOutreachMath({ outreachPerWeek: Number(e.target.value) }, selfName)
              }
              className="clay-slider mt-2 w-full"
            />
            <p className="mt-1 text-[10px] text-slate-500">
              {projected.monthlyOutreach} sent / month
            </p>
          </label>

          <label className="rounded-xl bg-[#202432] p-2.5">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">Reply %</span>
              <span className="font-mono font-bold text-sky-300">{math.replyRatePct}%</span>
            </div>
            <input
              type="range"
              min={2}
              max={50}
              value={math.replyRatePct}
              onChange={(e) =>
                usePlannerStore
                  .getState()
                  .setOutreachMath({ replyRatePct: Number(e.target.value) }, selfName)
              }
              className="clay-slider mt-2 w-full"
            />
            <p className="mt-1 text-[10px] text-slate-500">
              {projected.monthlyReplies.toFixed(1)} replies / mo
            </p>
          </label>

          <label className="rounded-xl bg-[#202432] p-2.5">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">Proposal %</span>
              <span className="font-mono font-bold text-violet-300">
                {math.proposalRatePct}%
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={80}
              value={math.proposalRatePct}
              onChange={(e) =>
                usePlannerStore
                  .getState()
                  .setOutreachMath({ proposalRatePct: Number(e.target.value) }, selfName)
              }
              className="clay-slider mt-2 w-full"
            />
            <p className="mt-1 text-[10px] text-slate-500">
              {projected.monthlyProposals.toFixed(1)} proposals / mo
            </p>
          </label>

          <label className="rounded-xl bg-[#202432] p-2.5">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">Close %</span>
              <span className="font-mono font-bold text-emerald-300">
                {math.closeRatePct}%
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={80}
              value={math.closeRatePct}
              onChange={(e) =>
                usePlannerStore
                  .getState()
                  .setOutreachMath({ closeRatePct: Number(e.target.value) }, selfName)
              }
              className="clay-slider mt-2 w-full"
            />
            <p className="mt-1 text-[10px] text-slate-500">
              Target: 4.0 wins / mo
            </p>
          </label>
        </div>
        )}
      </div>

      {/* Inline Add / Edit Card Form */}
      {(addingStage || editingCard) && (
        <form
          onSubmit={handleSaveForm}
          className="animate-float-in rounded-2xl border border-sky-400/35 bg-[#232838] p-3.5"
        >
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-xs font-bold text-white">
              {editingCard
                ? `Edit "${editingCard.company}"`
                : `New Deal in ${STAGES.find((s) => s.id === addingStage)?.label}`}
            </h4>
            <button
              type="button"
              onClick={() => {
                setAddingStage(null);
                setEditingCard(null);
              }}
              className="rounded-lg p-1 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <input
              required
              type="text"
              maxLength={160}
              placeholder="Client / Company"
              value={formCompany}
              onChange={(e) => setFormCompany(e.target.value)}
              className="rounded-xl border border-white/12 bg-[#1a1d27] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
            />
            <input
              type="text"
              maxLength={120}
              placeholder="Contact role"
              value={formContact}
              onChange={(e) => setFormContact(e.target.value)}
              className="rounded-xl border border-white/12 bg-[#1a1d27] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
            />
            <input
              type="text"
              maxLength={120}
              placeholder="Scope / Deal label"
              value={formValue}
              onChange={(e) => setFormValue(e.target.value)}
              className="rounded-xl border border-white/12 bg-[#1a1d27] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
            />
            <select
              value={formOwner}
              onChange={(e) => setFormOwner(e.target.value)}
              className="rounded-xl border border-white/12 bg-[#1a1d27] px-2.5 py-1.5 text-xs text-white focus:outline-none"
            >
              {ownerNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <input
              type="text"
              maxLength={300}
              placeholder="Next action step"
              value={formNextStep}
              onChange={(e) => setFormNextStep(e.target.value)}
              className="rounded-xl border border-white/12 bg-[#1a1d27] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
            />
          </div>
          <div className="mt-2.5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setAddingStage(null);
                setEditingCard(null);
              }}
              className="rounded-xl bg-white/8 px-3 py-1.5 text-xs font-semibold text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-sky-400 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-300"
            >
              {editingCard ? 'Save Changes' : 'Add Card'}
            </button>
          </div>
        </form>
      )}

      {/* Kanban Board Columns */}
      <div className="war-scroll flex gap-3 overflow-x-auto pb-2">
        {STAGES.map((stage, stageIdx) => {
          const cards = pipeline.filter((c) => c.stage === stage.id);
          const isOver = dragOverStage === stage.id;
          return (
            <div
              key={stage.id}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverStage(stage.id);
              }}
              onDragLeave={() => setDragOverStage(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverStage(null);
                if (draggedId) {
                  usePlannerStore
                    .getState()
                    .movePipelineCard(draggedId, stage.id, selfName);
                  setDraggedId(null);
                }
              }}
              className={`flex min-w-[215px] flex-1 flex-col rounded-2xl border p-2.5 transition ${
                isOver
                  ? 'border-sky-400 bg-sky-400/10'
                  : 'border-white/10 bg-[#252938]'
              }`}
            >
              {/* Column header */}
              <div className="mb-2 flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: stage.color }}
                  />
                  <span className="text-xs font-bold text-white">{stage.label}</span>
                  <span className="rounded-full bg-white/10 px-1.5 py-0.2 text-[10px] font-semibold text-slate-300">
                    {cards.length}
                  </span>
                </div>
                <button
                  onClick={() => openAddForm(stage.id)}
                  title={`Add card to ${stage.label}`}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex-1 space-y-2">
                {cards.map((card) => (
                  <div
                    key={card.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', card.id);
                      setDraggedId(card.id);
                    }}
                    onDragEnd={() => {
                      setDraggedId(null);
                      setDragOverStage(null);
                    }}
                    className="cursor-grab rounded-xl border border-white/10 bg-[#2f3547] p-2.5 shadow-sm transition hover:border-white/25 active:cursor-grabbing"
                  >
                    <div className="flex items-start justify-between gap-1">
                      <p className="text-xs font-bold text-white">{card.company}</p>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          onClick={() => openEditForm(card)}
                          className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                          title="Edit card"
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() =>
                            usePlannerStore.getState().deletePipelineCard(card.id, selfName)
                          }
                          className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                          title="Delete card"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-0.5 text-[10px] font-medium text-sky-200">
                      {card.valueLabel}
                    </p>
                    <p className="mt-1.5 text-[11px] leading-snug text-slate-300">
                      {card.nextStep}
                    </p>

                    <div className="mt-2 flex items-center justify-between border-t border-white/8 pt-1.5">
                      <span className="truncate text-[10px] text-slate-400">
                        {card.ownerName}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          disabled={stageIdx === 0}
                          onClick={() => moveRelative(card, -1)}
                          title="Move left"
                          className="rounded bg-white/8 p-1 text-slate-300 hover:bg-white/15 disabled:opacity-25"
                        >
                          <ArrowLeft className="h-3 w-3" />
                        </button>
                        <button
                          disabled={stageIdx === STAGES.length - 1}
                          onClick={() => moveRelative(card, 1)}
                          title="Move right"
                          className="rounded bg-white/8 p-1 text-slate-300 hover:bg-white/15 disabled:opacity-25"
                        >
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                {cards.length === 0 && (
                  <button
                    onClick={() => openAddForm(stage.id)}
                    className="w-full rounded-xl border border-dashed border-white/12 py-4 text-[11px] text-slate-500 transition hover:border-sky-400/40 hover:text-sky-300"
                  >
                    + Add Deal
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
