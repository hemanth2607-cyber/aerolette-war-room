import { create } from 'zustand';
import { createSeedPlanner } from '../data/seed';
import type {
  DecisionEntry,
  OutreachMath,
  PhaseGate,
  PhaseStatus,
  PipelineCard,
  PipelineStage,
  PlannerOp,
  PlannerStateData,
  RoadmapPhase,
  TaskPriority,
  TeamTask,
} from '../types';
import { createId } from '../utils/id';
import { isValidPlanner } from '../utils/validate';
import { realtimeManager } from './realtime/manager';

let storageKey = 'awr:planner:v3';

function clampStr(v: string | undefined, max: number): string {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

function clampNum(v: number | undefined, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.max(min, Math.min(max, v))
    : fallback;
}

function loadInitialPlanner(): PlannerStateData {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as PlannerStateData;
      if (isValidPlanner(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Fall back to clean empty seed
  }
  return createSeedPlanner();
}

function savePlanner(planner: PlannerStateData): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(planner));
  } catch {
    // Ignore storage quota errors
  }
}

/** Applies a single atomic per-item PlannerOp cleanly without overwriting unrelated edits. */
function reducePlannerOp(prev: PlannerStateData, op: PlannerOp): PlannerStateData {
  const now = Date.now();
  const by = 'by' in op && typeof op.by === 'string' ? clampStr(op.by, 100) : prev.updatedBy;
  const base = { ...prev, updatedAt: now, updatedBy: by };

  switch (op.kind) {
    case 'agenda':
      return { ...base, agenda: clampStr(op.agenda, 400) };
    case 'phase:add':
      if (prev.phases.some((p) => p.id === op.phase.id) || prev.phases.length >= 20) return prev;
      return {
        ...base,
        phases: [
          ...prev.phases,
          {
            ...op.phase,
            title: clampStr(op.phase.title, 160),
            subtitle: clampStr(op.phase.subtitle, 240),
            ownerName: clampStr(op.phase.ownerName, 100),
          },
        ],
      };
    case 'phase:update':
      return {
        ...base,
        phases: prev.phases.map((p) =>
          p.id === op.phaseId
            ? {
                ...p,
                ...op.patch,
                ...(op.patch.title !== undefined ? { title: clampStr(op.patch.title, 160) } : {}),
                ...(op.patch.subtitle !== undefined ? { subtitle: clampStr(op.patch.subtitle, 240) } : {}),
                ...(op.patch.ownerName !== undefined ? { ownerName: clampStr(op.patch.ownerName, 100) } : {}),
              }
            : p
        ),
      };
    case 'phase:delete':
      return { ...base, phases: prev.phases.filter((p) => p.id !== op.phaseId) };
    case 'gate:add':
      return {
        ...base,
        phases: prev.phases.map((p) =>
          p.id === op.phaseId && !p.gates.some((g) => g.id === op.gate.id) && p.gates.length < 50
            ? {
                ...p,
                gates: [
                  ...p.gates,
                  {
                    ...op.gate,
                    label: clampStr(op.gate.label, 240),
                    metric: clampStr(op.gate.metric, 120),
                  },
                ],
              }
            : p
        ),
      };
    case 'gate:toggle':
      return {
        ...base,
        phases: prev.phases.map((p) =>
          p.id === op.phaseId
            ? {
                ...p,
                gates: p.gates.map((g) =>
                  g.id === op.gateId ? { ...g, checked: !g.checked } : g
                ),
              }
            : p
        ),
      };
    case 'gate:update':
      return {
        ...base,
        phases: prev.phases.map((p) =>
          p.id === op.phaseId
            ? {
                ...p,
                gates: p.gates.map((g) =>
                  g.id === op.gateId
                    ? {
                        ...g,
                        ...(op.patch.label !== undefined ? { label: clampStr(op.patch.label, 240) } : {}),
                        ...(op.patch.metric !== undefined ? { metric: clampStr(op.patch.metric, 120) } : {}),
                      }
                    : g
                ),
              }
            : p
        ),
      };
    case 'gate:remove':
      return {
        ...base,
        phases: prev.phases.map((p) =>
          p.id === op.phaseId
            ? { ...p, gates: p.gates.filter((g) => g.id !== op.gateId) }
            : p
        ),
      };
    case 'pipe:add':
      if (prev.pipeline.some((c) => c.id === op.card.id) || prev.pipeline.length >= 300) return prev;
      return {
        ...base,
        pipeline: [
          {
            ...op.card,
            company: clampStr(op.card.company, 160),
            contact: clampStr(op.card.contact, 120),
            valueLabel: clampStr(op.card.valueLabel, 120),
            ownerName: clampStr(op.card.ownerName, 100),
            nextStep: clampStr(op.card.nextStep, 300),
          },
          ...prev.pipeline,
        ],
      };
    case 'pipe:update':
      return {
        ...base,
        pipeline: prev.pipeline.map((c) =>
          c.id === op.cardId
            ? {
                ...c,
                ...op.patch,
                ...(op.patch.company !== undefined ? { company: clampStr(op.patch.company, 160) } : {}),
                ...(op.patch.contact !== undefined ? { contact: clampStr(op.patch.contact, 120) } : {}),
                ...(op.patch.valueLabel !== undefined ? { valueLabel: clampStr(op.patch.valueLabel, 120) } : {}),
                ...(op.patch.ownerName !== undefined ? { ownerName: clampStr(op.patch.ownerName, 100) } : {}),
                ...(op.patch.nextStep !== undefined ? { nextStep: clampStr(op.patch.nextStep, 300) } : {}),
                updatedAt: now,
              }
            : c
        ),
      };
    case 'pipe:delete':
      return { ...base, pipeline: prev.pipeline.filter((c) => c.id !== op.cardId) };
    case 'math':
      return {
        ...base,
        outreachMath: {
          outreachPerWeek: clampNum(op.patch.outreachPerWeek, 0, 10000, prev.outreachMath.outreachPerWeek),
          replyRatePct: clampNum(op.patch.replyRatePct, 0, 100, prev.outreachMath.replyRatePct),
          proposalRatePct: clampNum(op.patch.proposalRatePct, 0, 100, prev.outreachMath.proposalRatePct),
          closeRatePct: clampNum(op.patch.closeRatePct, 0, 100, prev.outreachMath.closeRatePct),
        },
      };
    case 'task:add':
      if (prev.tasks.some((t) => t.id === op.task.id) || prev.tasks.length >= 500) return prev;
      return {
        ...base,
        tasks: [
          {
            ...op.task,
            title: clampStr(op.task.title, 300),
            assigneeName: clampStr(op.task.assigneeName, 100),
            dueLabel: clampStr(op.task.dueLabel, 80),
          },
          ...prev.tasks,
        ],
      };
    case 'task:update':
      return {
        ...base,
        tasks: prev.tasks.map((t) =>
          t.id === op.taskId
            ? {
                ...t,
                ...op.patch,
                ...(op.patch.title !== undefined ? { title: clampStr(op.patch.title, 300) } : {}),
                ...(op.patch.assigneeName !== undefined
                  ? { assigneeName: clampStr(op.patch.assigneeName, 100) }
                  : {}),
                ...(op.patch.dueLabel !== undefined ? { dueLabel: clampStr(op.patch.dueLabel, 80) } : {}),
              }
            : t
        ),
      };
    case 'task:toggle':
      return {
        ...base,
        tasks: prev.tasks.map((t) =>
          t.id === op.taskId ? { ...t, done: !t.done } : t
        ),
      };
    case 'task:delete':
      return { ...base, tasks: prev.tasks.filter((t) => t.id !== op.taskId) };
    case 'decision:add':
      if (prev.decisions.some((d) => d.id === op.decision.id) || prev.decisions.length >= 500) return prev;
      return {
        ...prev,
        updatedBy: clampStr(op.decision.authorName, 100),
        decisions: [
          {
            ...op.decision,
            text: clampStr(op.decision.text, 2000),
            authorName: clampStr(op.decision.authorName, 80),
            authorRole: clampStr(op.decision.authorRole, 80),
          },
          ...prev.decisions,
        ],
      };
    case 'decision:delete':
      return { ...base, decisions: prev.decisions.filter((d) => d.id !== op.decisionId) };
    default:
      return prev;
  }
}

interface PlannerStoreState {
  planner: PlannerStateData;
  loadRoom: (roomId: string) => void;
  applyRemotePlanner: (planner: PlannerStateData) => void;
  applyRemoteOp: (op: PlannerOp) => void;
  setAgenda: (agenda: string, by: string) => void;
  addPhase: (title: string, ownerName: string, accentColor: string, by: string) => void;
  deletePhase: (phaseId: string, by: string) => void;
  updatePhase: (phaseId: string, patch: Partial<Omit<RoadmapPhase, 'id' | 'gates'>>, by: string) => void;
  setPhaseStatus: (phaseId: string, status: PhaseStatus, by: string) => void;
  toggleGate: (phaseId: string, gateId: string, by: string) => void;
  updateGate: (
    phaseId: string,
    gateId: string,
    patch: { label?: string; metric?: string },
    by: string
  ) => void;
  addGate: (phaseId: string, label: string, metric: string, by: string) => void;
  removeGate: (phaseId: string, gateId: string, by: string) => void;
  addPipelineCard: (card: Omit<PipelineCard, 'id' | 'updatedAt'>, by: string) => void;
  updatePipelineCard: (cardId: string, patch: Partial<Omit<PipelineCard, 'id'>>, by: string) => void;
  movePipelineCard: (cardId: string, stage: PipelineStage, by: string) => void;
  deletePipelineCard: (cardId: string, by: string) => void;
  setOutreachMath: (patch: Partial<OutreachMath>, by: string) => void;
  addTask: (
    input: {
      title: string;
      assigneeName: string;
      assigneeColor: string;
      priority: TaskPriority;
      dueLabel: string;
    },
    by: string
  ) => void;
  updateTask: (taskId: string, patch: Partial<Omit<TeamTask, 'id' | 'createdAt'>>, by: string) => void;
  toggleTask: (taskId: string, by: string) => void;
  deleteTask: (taskId: string, by: string) => void;
  addDecision: (entry: DecisionEntry, broadcast?: boolean) => void;
  deleteDecision: (decisionId: string, by: string) => void;
  importPlanner: (planner: PlannerStateData, by: string) => void;
  resetToSeed: (by: string) => void;
}

export const usePlannerStore = create<PlannerStoreState>((set, get) => {
  const applyLocalOp = (op: PlannerOp, broadcast = true) => {
    const next = reducePlannerOp(get().planner, op);
    savePlanner(next);
    set({ planner: next });
    if (broadcast) {
      realtimeManager.send({ type: 'planner:op', op });
    }
  };

  return {
    planner: loadInitialPlanner(),

    loadRoom: (roomId) => {
      storageKey = `awr:planner:v3:${roomId}`;
      set({ planner: loadInitialPlanner() });
    },

    applyRemotePlanner: (planner) => {
      if (isValidPlanner(planner) && planner.updatedAt >= get().planner.updatedAt) {
        savePlanner(planner);
        set({ planner });
      }
    },

    applyRemoteOp: (op) => {
      if (!op || typeof op.kind !== 'string') return;
      const next = reducePlannerOp(get().planner, op);
      savePlanner(next);
      set({ planner: next });
    },

    setAgenda: (agenda, by) => {
      applyLocalOp({ kind: 'agenda', agenda: clampStr(agenda, 400), by });
    },

    addPhase: (title, ownerName, accentColor, by) => {
      const existing = get().planner.phases;
      const nextNum = existing.reduce((max, p) => Math.max(max, p.phaseNumber), 0) + 1;
      const phase: RoadmapPhase = {
        id: createId('phase'),
        phaseNumber: nextNum,
        title: clampStr(title.trim(), 160),
        subtitle: '',
        ownerId: clampStr(ownerName.toLowerCase().replace(/\s+/g, '-') || 'host', 80),
        ownerName: clampStr(ownerName.trim() || 'Host', 100),
        accentColor,
        status: 'active',
        targetMilestone: '',
        summary: '',
        gates: [],
      };
      applyLocalOp({ kind: 'phase:add', phase, by });
    },

    deletePhase: (phaseId, by) => {
      applyLocalOp({ kind: 'phase:delete', phaseId, by });
    },

    updatePhase: (phaseId, patch, by) => {
      applyLocalOp({ kind: 'phase:update', phaseId, patch, by });
    },

    setPhaseStatus: (phaseId, status, by) => {
      applyLocalOp({ kind: 'phase:update', phaseId, patch: { status }, by });
    },

    toggleGate: (phaseId, gateId, by) => {
      applyLocalOp({ kind: 'gate:toggle', phaseId, gateId, by });
    },

    updateGate: (phaseId, gateId, patch, by) => {
      applyLocalOp({ kind: 'gate:update', phaseId, gateId, patch, by });
    },

    addGate: (phaseId, label, metric, by) => {
      const gate: PhaseGate = {
        id: createId('gate'),
        label: clampStr(label, 240),
        metric: clampStr(metric, 120),
        checked: false,
      };
      applyLocalOp({ kind: 'gate:add', phaseId, gate, by });
    },

    removeGate: (phaseId, gateId, by) => {
      applyLocalOp({ kind: 'gate:remove', phaseId, gateId, by });
    },

    addPipelineCard: (card, by) => {
      const full: PipelineCard = {
        ...card,
        id: createId('pipe'),
        company: clampStr(card.company, 160),
        contact: clampStr(card.contact, 120),
        valueLabel: clampStr(card.valueLabel, 120),
        ownerName: clampStr(card.ownerName, 100),
        nextStep: clampStr(card.nextStep, 300),
        updatedAt: Date.now(),
      };
      applyLocalOp({ kind: 'pipe:add', card: full, by });
    },

    updatePipelineCard: (cardId, patch, by) => {
      applyLocalOp({ kind: 'pipe:update', cardId, patch, by });
    },

    movePipelineCard: (cardId, stage, by) => {
      applyLocalOp({ kind: 'pipe:update', cardId, patch: { stage }, by });
    },

    deletePipelineCard: (cardId, by) => {
      applyLocalOp({ kind: 'pipe:delete', cardId, by });
    },

    setOutreachMath: (patch, by) => {
      applyLocalOp({ kind: 'math', patch, by });
    },

    addTask: (input, by) => {
      const task: TeamTask = {
        id: createId('task'),
        title: clampStr(input.title, 300),
        assigneeName: clampStr(input.assigneeName, 100),
        assigneeColor: input.assigneeColor,
        priority: input.priority,
        dueLabel: clampStr(input.dueLabel, 80),
        done: false,
        createdAt: Date.now(),
      };
      applyLocalOp({ kind: 'task:add', task, by });
    },

    updateTask: (taskId, patch, by) => {
      applyLocalOp({ kind: 'task:update', taskId, patch, by });
    },

    toggleTask: (taskId, by) => {
      applyLocalOp({ kind: 'task:toggle', taskId, by });
    },

    deleteTask: (taskId, by) => {
      applyLocalOp({ kind: 'task:delete', taskId, by });
    },

    addDecision: (entry, broadcast = true) => {
      applyLocalOp({ kind: 'decision:add', decision: entry }, broadcast);
    },

    deleteDecision: (decisionId, by) => {
      applyLocalOp({ kind: 'decision:delete', decisionId, by });
    },

    importPlanner: (planner, by) => {
      const next = { ...planner, updatedAt: Date.now(), updatedBy: clampStr(by, 100) };
      savePlanner(next);
      set({ planner: next });
      realtimeManager.send({ type: 'planner:replace', planner: next });
    },

    resetToSeed: (by) => {
      const fresh = { ...createSeedPlanner(), updatedAt: Date.now(), updatedBy: clampStr(by, 100) };
      savePlanner(fresh);
      set({ planner: fresh });
      realtimeManager.send({ type: 'planner:replace', planner: fresh });
    },
  };
});
