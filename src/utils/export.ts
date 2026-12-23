import type { PipelineStage, PlannerStateData } from '../types';
import { isValidPlanner } from './validate';
import { computeProjectedProjectsPerMonth, formatDateTime } from './id';

const STAGE_LABEL: Record<PipelineStage, string> = {
  lead: 'Lead',
  contacted: 'Contacted',
  call: 'Call',
  proposal: 'Proposal',
  won: 'Won',
};

export function plannerToMarkdown(planner: PlannerStateData): string {
  const math = computeProjectedProjectsPerMonth(planner.outreachMath);
  const lines: string[] = [];

  lines.push(`# Aerolette War Room — Session Summary`);
  lines.push(`**Agenda:** ${planner.agenda}`);
  lines.push(`**Last Updated:** ${formatDateTime(planner.updatedAt)} by ${planner.updatedBy}`);
  lines.push('');

  lines.push(`## 1. Roadmap & Phase Gates`);
  for (const p of planner.phases) {
    const doneCount = p.gates.filter((g) => g.checked).length;
    lines.push(
      `### Phase ${p.phaseNumber}: ${p.title} (${p.status.toUpperCase()})`
    );
    lines.push(`- **Subtitle:** ${p.subtitle}`);
    lines.push(`- **Owner:** ${p.ownerName}`);
    lines.push(`- **Target Milestone:** ${p.targetMilestone}`);
    lines.push(`- **Gates (${doneCount}/${p.gates.length}):**`);
    for (const g of p.gates) {
      lines.push(`  - [${g.checked ? 'x' : ' '}] ${g.label} (${g.metric})`);
    }
    lines.push('');
  }

  lines.push(`## 2. 4-Projects/Month Pipeline`);
  lines.push(
    `**Outreach Math:** ${planner.outreachMath.outreachPerWeek}/wk -> ${math.monthlyOutreach}/mo -> ${planner.outreachMath.replyRatePct}% reply (${math.monthlyReplies.toFixed(1)}) -> ${planner.outreachMath.proposalRatePct}% proposal (${math.monthlyProposals.toFixed(1)}) -> ${planner.outreachMath.closeRatePct}% close = **${math.projectedWins.toFixed(1)} projected projects/month**`
  );
  lines.push('');
  for (const stage of ['lead', 'contacted', 'call', 'proposal', 'won'] as PipelineStage[]) {
    const cards = planner.pipeline.filter((c) => c.stage === stage);
    lines.push(`### ${STAGE_LABEL[stage]} (${cards.length})`);
    if (cards.length === 0) {
      lines.push(`- _None_`);
    } else {
      for (const c of cards) {
        lines.push(
          `- **${c.company}** — ${c.valueLabel} | Owner: ${c.ownerName} | Next: ${c.nextStep}`
        );
      }
    }
  }
  lines.push('');

  lines.push(`## 3. Team Tasks`);
  if (planner.tasks.length === 0) {
    lines.push(`- _No tasks yet_`);
  } else {
    for (const t of planner.tasks) {
      lines.push(
        `- [${t.done ? 'x' : ' '}] **${t.title}** — ${t.assigneeName} (${t.priority}, due ${t.dueLabel})`
      );
    }
  }
  lines.push('');

  lines.push(`## 4. Meeting Decisions Log`);
  if (planner.decisions.length === 0) {
    lines.push(`- _No decisions pinned yet_`);
  } else {
    for (const d of planner.decisions) {
      lines.push(
        `- **${d.text}** — _${d.authorName} (${d.authorRole}), ${formatDateTime(d.timestamp)}_`
      );
    }
  }

  return lines.join('\n');
}

export function plannerToJson(planner: PlannerStateData): string {
  return JSON.stringify(
    {
      schema: 'aerolette-war-room/v1',
      exportedAt: new Date().toISOString(),
      planner,
    },
    null,
    2
  );
}

export function parseImportedPlannerJson(raw: string): PlannerStateData | null {
  try {
    const parsed = JSON.parse(raw) as { planner?: PlannerStateData } & Partial<PlannerStateData>;
    const candidate = parsed.planner ?? parsed;
    if (
      !candidate ||
      typeof candidate.agenda !== 'string' ||
      !Array.isArray(candidate.phases) ||
      !Array.isArray(candidate.pipeline) ||
      !Array.isArray(candidate.tasks) ||
      !Array.isArray(candidate.decisions) ||
      !candidate.outreachMath
    ) {
      return null;
    }
    const result = {
      agenda: candidate.agenda,
      phases: candidate.phases,
      pipeline: candidate.pipeline,
      outreachMath: candidate.outreachMath,
      tasks: candidate.tasks,
      decisions: candidate.decisions,
      updatedAt: Date.now(),
      updatedBy: candidate.updatedBy || 'Imported Session',
    };
    return isValidPlanner(result) ? result : null;
  } catch {
    return null;
  }
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
