import { create } from 'zustand';
import { createSeedPlanner } from '../data/seed';
import type {
  DecisionEntry,
  OutreachMath,
  PhaseStatus,
  PipelineCard,
  PipelineStage,
  PlannerStateData,
  RoadmapPhase,
  TaskPriority,
  TeamTask,
} from '../types';
import { createId } from '../utils/id';
import { isValidPlanner } from '../utils/validate';
import { realtimeManager } from './realtime/manager';

let storageKey = 'awr:planner:v3';
let broadcastTimer: number | null = null;
let pendingBroadcast: PlannerStateData | null = null;

function schedulePlannerBroadcast(next: PlannerStateData): void {
  pendingBroadcast = next;
  if (broadcastTimer !== null) return;
  broadcastTimer = window.setTimeout(() => {
    broadcastTimer = null;
    if (pendingBroadcast) {
      realtimeManager.send({ type: 'planner:replace', planner: pendingBroadcast });
      pendingBroadcast = null;
    }
  }, 300);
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
    // Fall back to seed data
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

interface PlannerStoreState {
  planner: PlannerStateData;
  loadRoom: (roomId: string) => void;
  applyRemotePlanner: (planner: PlannerStateData) => void;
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
  addPipelineCard: (
    card: Omit<PipelineCard, 'id' | 'updatedAt'>,
    by: string
  ) => void;
  updatePipelineCard: (
    cardId: string,
    patch: Partial<Omit<PipelineCard, 'id'>>,
    by: string
  ) => void;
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
  updateTask: (
    taskId: string,
    patch: Partial<Omit<TeamTask, 'id' | 'createdAt'>>,
    by: string
  ) => void;
  toggleTask: (taskId: string, by: string) => void;
  deleteTask: (taskId: string, by: string) => void;
  addDecision: (entry: DecisionEntry, broadcast?: boolean) => void;
  deleteDecision: (decisionId: string, by: string) => void;
  importPlanner: (planner: PlannerStateData, by: string) => void;
  resetToSeed: (by: string) => void;
}

export const usePlannerStore = create<PlannerStoreState>((set, get) => {
  const commit = (next: PlannerStateData, broadcast = true) => {
    savePlanner(next);
    set({ planner: next });
    if (broadcast) {
      schedulePlannerBroadcast(next);
    }
  };

  const bump = (by: string, patch: Partial<PlannerStateData>): PlannerStateData => {
    const merged: PlannerStateData = {
      ...get().planner,
      ...patch,
      updatedAt: Date.now(),
      updatedBy: by.slice(0, 100),
    };
    return {
      ...merged,
      agenda: merged.agenda.slice(0, 400),
    };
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

    setAgenda: (agenda, by) => {
      commit(bump(by, { agenda }));
    },

    addPhase: (title, ownerName, accentColor, by) => {
      const existing = get().planner.phases;
      const nextNum =
        existing.reduce((max, p) => Math.max(max, p.phaseNumber), 0) + 1;
      const newPhase: RoadmapPhase = {
        id: createId('phase'),
        phaseNumber: nextNum,
        title: title.trim().slice(0, 160),
        subtitle: '',
        ownerId: ownerName.toLowerCase().replace(/\s+/g, '-').slice(0, 80) || 'host',
        ownerName: ownerName.trim().slice(0, 100) || 'Host',
        accentColor,
        status: 'active',
        targetMilestone: '',
        summary: '',
        gates: [],
      };
      commit(bump(by, { phases: [...existing, newPhase] }));
    },

    deletePhase: (phaseId, by) => {
      const phases = get().planner.phases.filter((p) => p.id !== phaseId);
      commit(bump(by, { phases }));
    },

    updatePhase: (phaseId, patch, by) => {
      const phases = get().planner.phases.map((p) =>
        p.id === phaseId ? { ...p, ...patch } : p
      );
      commit(bump(by, { phases }));
    },

    setPhaseStatus: (phaseId, status, by) => {
      get().updatePhase(phaseId, { status }, by);
    },

    toggleGate: (phaseId, gateId, by) => {
      const phases = get().planner.phases.map((p) => {
        if (p.id !== phaseId) return p;
        return {
          ...p,
          gates: p.gates.map((g) =>
            g.id === gateId ? { ...g, checked: !g.checked } : g
          ),
        };
      });
      commit(bump(by, { phases }));
    },

    updateGate: (phaseId, gateId, patch, by) => {
      const phases = get().planner.phases.map((p) => {
        if (p.id !== phaseId) return p;
        return {
          ...p,
          gates: p.gates.map((g) => (g.id === gateId ? { ...g, ...patch } : g)),
        };
      });
      commit(bump(by, { phases }));
    },

    addGate: (phaseId, label, metric, by) => {
      const phases = get().planner.phases.map((p) => {
        if (p.id !== phaseId) return p;
        return {
          ...p,
          gates: [
            ...p.gates,
            { id: createId('gate'), label: label.slice(0, 240), metric: metric.slice(0, 120), checked: false },
          ],
        };
      });
      commit(bump(by, { phases }));
    },

    removeGate: (phaseId, gateId, by) => {
      const phases = get().planner.phases.map((p) => {
        if (p.id !== phaseId) return p;
        return {
          ...p,
          gates: p.gates.filter((g) => g.id !== gateId),
        };
      });
      commit(bump(by, { phases }));
    },

    addPipelineCard: (card, by) => {
      const newCard: PipelineCard = {
        ...card,
        id: createId('pipe'),
        updatedAt: Date.now(),
      };
      commit(bump(by, { pipeline: [newCard, ...get().planner.pipeline] }));
    },

    updatePipelineCard: (cardId, patch, by) => {
      const pipeline = get().planner.pipeline.map((c) =>
        c.id === cardId ? { ...c, ...patch, updatedAt: Date.now() } : c
      );
      commit(bump(by, { pipeline }));
    },

    movePipelineCard: (cardId, stage, by) => {
      get().updatePipelineCard(cardId, { stage }, by);
    },

    deletePipelineCard: (cardId, by) => {
      const pipeline = get().planner.pipeline.filter((c) => c.id !== cardId);
      commit(bump(by, { pipeline }));
    },

    setOutreachMath: (patch, by) => {
      commit(
        bump(by, {
          outreachMath: {
            ...get().planner.outreachMath,
            ...patch,
          },
        })
      );
    },

    addTask: (input, by) => {
      const task: TeamTask = {
        id: createId('task'),
        ...input,
        done: false,
        createdAt: Date.now(),
      };
      commit(bump(by, { tasks: [task, ...get().planner.tasks] }));
    },

    updateTask: (taskId, patch, by) => {
      const tasks = get().planner.tasks.map((t) =>
        t.id === taskId ? { ...t, ...patch } : t
      );
      commit(bump(by, { tasks }));
    },

    toggleTask: (taskId, by) => {
      const tasks = get().planner.tasks.map((t) =>
        t.id === taskId ? { ...t, done: !t.done } : t
      );
      commit(bump(by, { tasks }));
    },

    deleteTask: (taskId, by) => {
      const tasks = get().planner.tasks.filter((t) => t.id !== taskId);
      commit(bump(by, { tasks }));
    },

    addDecision: (entry, broadcast = true) => {
      const existing = get().planner.decisions;
      if (existing.some((d) => d.id === entry.id)) return;
      commit(
        bump(entry.authorName, { decisions: [entry, ...existing] }),
        broadcast
      );
    },

    deleteDecision: (decisionId, by) => {
      const decisions = get().planner.decisions.filter((d) => d.id !== decisionId);
      commit(bump(by, { decisions }));
    },

    importPlanner: (planner, by) => {
      commit({ ...planner, updatedAt: Date.now(), updatedBy: by });
    },

    resetToSeed: (by) => {
      const fresh = createSeedPlanner();
      commit({ ...fresh, updatedAt: Date.now(), updatedBy: by });
    },
  };
});
