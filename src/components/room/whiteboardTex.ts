import * as THREE from 'three';
import type { PlannerStateData } from '../../types';
import { computeProjectedProjectsPerMonth } from '../../utils/id';
import { roundRectPath } from './toyMaterials';

/**
 * Dynamically paints Aerolette's live strategy screen onto a crisp CanvasTexture.
 * Updates automatically whenever the agenda, phase gates, pipeline, tasks, or decisions change.
 */
export class WhiteboardTextureController {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1280;
    this.canvas.height = 580;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  render(planner: PlannerStateData, isHovered = false): void {
    const { ctx, canvas } = this;
    const W = canvas.width;
    const H = canvas.height;

    // Soft bright ceramic whiteboard surface
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#f8fafd');
    bg.addColorStop(1, '#eaf0f8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle pastel dot grid like a startup strategy board
    ctx.fillStyle = 'rgba(100, 116, 139, 0.14)';
    for (let x = 40; x < W - 20; x += 38) {
      for (let y = 110; y < H - 20; y += 38) {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Header pill bar
    ctx.fillStyle = '#2b3245';
    roundRectPath(ctx, 36, 28, W - 72, 74, 22);
    ctx.fill();

    // Accent dots on left
    ctx.fillStyle = '#65b5ff';
    ctx.beginPath();
    ctx.arc(76, 65, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff768a';
    ctx.beginPath();
    ctx.arc(106, 65, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff964f';
    ctx.beginPath();
    ctx.arc(136, 65, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('AEROLETTE STRATEGY BOARD', 168, 66);

    // Click to Edit pill
    ctx.fillStyle = isHovered ? '#65b5ff' : '#3d4761';
    roundRectPath(ctx, W - 278, 43, 218, 44, 16);
    ctx.fill();
    ctx.fillStyle = isHovered ? '#111827' : '#e2e8f0';
    ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isHovered ? 'Open Planner ->' : 'Click to Edit Plan', W - 169, 66);

    // Active Agenda banner
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    roundRectPath(ctx, 36, 122, W - 72, 86, 20);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3b82f6';
    roundRectPath(ctx, 56, 146, 124, 36, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AGENDA', 118, 165);

    const fitText = (text: string, maxWidth: number): string => {
      if (ctx.measureText(text).width <= maxWidth) return text;
      let out = text;
      while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
        out = out.slice(0, -1);
      }
      return `${out}…`;
    };

    ctx.textAlign = 'left';
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(fitText(planner.agenda, W - 260), 200, 165);

    // Three Phase Cards
    const cardW = 378;
    const cardH = 198;
    const gap = 36;
    const startX = 36;
    const startY = 232;

    planner.phases.slice(0, 3).forEach((phase, idx) => {
      const cx = startX + idx * (cardW + gap);
      const checked = phase.gates.filter((g) => g.checked).length;
      const total = Math.max(1, phase.gates.length);
      const pct = checked / total;

      // Soft shadow
      ctx.fillStyle = 'rgba(30, 41, 59, 0.08)';
      roundRectPath(ctx, cx + 4, startY + 6, cardW, cardH, 24);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = idx === 0 ? '#65b5ff' : '#cbd5e1';
      ctx.lineWidth = idx === 0 ? 4 : 3;
      roundRectPath(ctx, cx, startY, cardW, cardH, 24);
      ctx.fill();
      ctx.stroke();

      // Top color accent strip
      ctx.fillStyle = phase.accentColor;
      roundRectPath(ctx, cx + 22, startY + 20, 108, 30, 10);
      ctx.fill();

      ctx.fillStyle = '#182032';
      ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`PHASE ${phase.phaseNumber}`, cx + 76, startY + 36);

      // Status badge
      ctx.fillStyle =
        phase.status === 'active'
          ? '#dcfce7'
          : phase.status === 'completed'
          ? '#dbeafe'
          : phase.status === 'at-risk'
          ? '#ffe4e6'
          : '#f1f5f9';
      roundRectPath(ctx, cx + cardW - 122, startY + 20, 100, 30, 10);
      ctx.fill();
      ctx.fillStyle =
        phase.status === 'active'
          ? '#15803d'
          : phase.status === 'completed'
          ? '#1d4ed8'
          : phase.status === 'at-risk'
          ? '#be123c'
          : '#475569';
      ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(phase.status.toUpperCase(), cx + cardW - 72, startY + 36);

      // Title
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(fitText(phase.title, cardW - 44), cx + 22, startY + 80);

      // Subtitle
      ctx.fillStyle = '#64748b';
      ctx.font = '500 17px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(fitText(phase.subtitle, cardW - 44), cx + 22, startY + 112);

      // Progress bar
      ctx.fillStyle = '#e2e8f0';
      roundRectPath(ctx, cx + 22, startY + 140, cardW - 44, 16, 8);
      ctx.fill();
      if (pct > 0) {
        ctx.fillStyle = phase.accentColor;
        roundRectPath(ctx, cx + 22, startY + 140, Math.max(20, (cardW - 44) * pct), 16, 8);
        ctx.fill();
      }

      ctx.fillStyle = '#334155';
      ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`${phase.ownerName}`, cx + 22, startY + 176);
      ctx.textAlign = 'right';
      ctx.fillText(`${checked}/${phase.gates.length} gates`, cx + cardW - 22, startY + 176);
    });

    // Bottom KPI Strip
    const math = computeProjectedProjectsPerMonth(planner.outreachMath);
    const wonCount = planner.pipeline.filter((c) => c.stage === 'won').length;
    const openTasks = planner.tasks.filter((t) => !t.done).length;

    const kpis = [
      {
        label: 'PIPELINE',
        value: `${planner.pipeline.length} deals (${wonCount} won)`,
        color: '#65b5ff',
      },
      {
        label: 'PROJECTED PACE',
        value: `${math.projectedWins.toFixed(1)} / 4.0 mo`,
        color: math.projectedWins >= 4 ? '#57d1a5' : '#ffc84a',
      },
      {
        label: 'OPEN TASKS',
        value: `${openTasks} active`,
        color: '#ff964f',
      },
      {
        label: 'DECISIONS LOG',
        value: `${planner.decisions.length} pinned`,
        color: '#a78bfa',
      },
    ];

    const kpiW = 282;
    const kpiGap = 26;
    const kpiY = 456;

    kpis.forEach((k, i) => {
      const kx = 36 + i * (kpiW + kpiGap);
      ctx.fillStyle = '#252b3b';
      roundRectPath(ctx, kx, kpiY, kpiW, 88, 20);
      ctx.fill();

      ctx.fillStyle = k.color;
      roundRectPath(ctx, kx + 18, kpiY + 20, 12, 48, 6);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(k.label, kx + 44, kpiY + 32);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(k.value, kx + 44, kpiY + 62);
    });

    // Hover outline glow
    if (isHovered) {
      ctx.strokeStyle = '#65b5ff';
      ctx.lineWidth = 10;
      roundRectPath(ctx, 5, 5, W - 10, H - 10, 18);
      ctx.stroke();
    }

    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
