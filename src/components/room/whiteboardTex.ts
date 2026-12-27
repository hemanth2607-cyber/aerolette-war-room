import * as THREE from 'three';
import type { PlannerStateData, ScreenContent } from '../../types';
import { resolveMediaUrl } from '../../store/realtime/manager';
import { roundRectPath } from './toyMaterials';

/**
 * Dynamically paints the 3D Front Wall Whiteboard / Auditorium Stage Screen:
 *  - 'planner' : Simplified, ultra-readable Aerolette Board
 *  - 'upload'  : Uploaded image directly on screen (or clean PDF/DOC slide card)
 *  - 'note'    : Custom written title + body text slide (slate / light / sky theme)
 */
export class WhiteboardTextureController {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private loadedImgUrl: string | null = null;
  private loadedImg: HTMLImageElement | null = null;
  private lastPlanner: PlannerStateData | null = null;
  private lastContent: ScreenContent = { kind: 'planner' };
  private lastHovered = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1280;
    this.canvas.height = 580;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  render(
    planner: PlannerStateData,
    isHovered = false,
    content: ScreenContent = { kind: 'planner' }
  ): void {
    this.lastPlanner = planner;
    this.lastHovered = isHovered;
    this.lastContent = content;

    if (content.kind === 'note') {
      this.renderNote(content, isHovered);
      return;
    }

    if (content.kind === 'upload') {
      this.renderUpload(content, isHovered);
      return;
    }

    this.renderSimplifiedBoard(planner, isHovered);
  }

  private renderNote(
    note: Extract<ScreenContent, { kind: 'note' }>,
    isHovered: boolean
  ): void {
    const { ctx, canvas } = this;
    const W = canvas.width;
    const H = canvas.height;

    const palette =
      note.theme === 'light'
        ? { bg1: '#f8fafc', bg2: '#e2e8f0', title: '#0f172a', body: '#334155', meta: '#64748b', accent: '#0f9d8f' }
        : note.theme === 'sky'
        ? { bg1: '#0c2d48', bg2: '#145374', title: '#f0f9ff', body: '#dbeafe', meta: '#93c5fd', accent: '#65b5ff' }
        : { bg1: '#1c202c', bg2: '#252b3b', title: '#f8fafc', body: '#cbd5e1', meta: '#94a3b8', accent: '#65b5ff' };

    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, palette.bg1);
    grad.addColorStop(1, palette.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Top accent bar
    ctx.fillStyle = palette.accent;
    roundRectPath(ctx, 56, 48, 120, 12, 6);
    ctx.fill();

    // Title
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = palette.title;
    ctx.font = '700 52px "Plus Jakarta Sans", system-ui, sans-serif';
    const title = note.title.trim() || 'Untitled Note';
    const titleLines = this.wrapLines(title, W - 112, 2);
    let y = 84;
    for (const line of titleLines) {
      ctx.fillText(line, 56, y);
      y += 62;
    }

    // Body text
    y += 18;
    ctx.fillStyle = palette.body;
    ctx.font = '500 32px "Plus Jakarta Sans", system-ui, sans-serif';
    const bodyLines = this.wrapLines(note.body || '', W - 112, 8);
    for (const line of bodyLines) {
      ctx.fillText(line, 56, y);
      y += 44;
    }

    // Footer meta
    ctx.fillStyle = palette.meta;
    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`Shared by ${note.updatedBy} • Click screen to edit`, 56, H - 34);

    this.drawHoverOutline(isHovered);
    this.texture.needsUpdate = true;
  }

  private renderUpload(
    upload: Extract<ScreenContent, { kind: 'upload' }>,
    isHovered: boolean
  ): void {
    const { ctx, canvas } = this;
    const W = canvas.width;
    const H = canvas.height;
    const isImage = upload.mimeType.startsWith('image/');
    const fullUrl = resolveMediaUrl(upload.url);

    ctx.fillStyle = '#181c26';
    ctx.fillRect(0, 0, W, H);

    if (isImage) {
      if (this.loadedImgUrl !== fullUrl) {
        this.loadedImgUrl = fullUrl;
        this.loadedImg = null;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          this.loadedImg = img;
          if (this.lastPlanner && this.lastContent.kind === 'upload') {
            this.renderUpload(this.lastContent, this.lastHovered);
          }
        };
        img.src = fullUrl;
      }

      if (this.loadedImg) {
        const barH = 56;
        const maxW = W - 24;
        const maxH = H - barH - 20;
        const scale = Math.min(maxW / this.loadedImg.width, maxH / this.loadedImg.height);
        const drawW = this.loadedImg.width * scale;
        const drawH = this.loadedImg.height * scale;
        const dx = (W - drawW) / 2;
        const dy = (H - barH - drawH) / 2;
        ctx.drawImage(this.loadedImg, dx, dy, drawW, drawH);
      } else {
        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '600 32px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText('Loading image…', W / 2, H / 2 - 20);
      }
    } else {
      // Crisp slide card for PDF / TXT / MD documents
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, '#1e293b');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      const ext = upload.fileName.split('.').pop()?.toUpperCase() || 'FILE';
      ctx.fillStyle = ext === 'PDF' ? '#ef4444' : '#38bdf8';
      roundRectPath(ctx, W / 2 - 78, 128, 156, 68, 20);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(ext, W / 2, 162);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 42px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(this.fitText(upload.fileName, W - 160), W / 2, 278);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Click the screen or open Planner → Upload to view or remove', W / 2, 344);
    }

    // Sleek bottom filename strip
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(0, H - 56, W, 56);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(this.fitText(upload.fileName, W - 320), 28, H - 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`Shared by ${upload.uploadedBy}`, W - 28, H - 28);

    this.drawHoverOutline(isHovered);
    this.texture.needsUpdate = true;
  }

  private renderSimplifiedBoard(planner: PlannerStateData, isHovered: boolean): void {
    const { ctx, canvas } = this;
    const W = canvas.width;
    const H = canvas.height;

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(1, '#f1f5f9');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Clean top bar
    ctx.fillStyle = '#0f2930';
    roundRectPath(ctx, 40, 32, W - 80, 74, 20);
    ctx.fill();

    ctx.fillStyle = '#5fe0cd';
    ctx.beginPath();
    ctx.arc(82, 69, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('AEROLETTE BOARD', 110, 69);

    ctx.fillStyle = isHovered ? '#5fe0cd' : '#25434a';
    roundRectPath(ctx, W - 266, 47, 202, 44, 14);
    ctx.fill();
    ctx.fillStyle = isHovered ? '#0f2930' : '#e2e8f0';
    ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Open Planner', W - 165, 69);

    // Agenda spotlight block
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e6f6f3';
    roundRectPath(ctx, 40, 128, W - 80, 96, 20);
    ctx.fill();
    ctx.fillStyle = '#0f9d8f';
    ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('TODAY’S AGENDA', 68, 158);
    ctx.fillStyle = '#0f2930';
    ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(this.fitText(planner.agenda || 'Set an agenda in Planner', W - 140), 68, 195);

    // Three simple phase status cards
    const cardW = 376;
    const cardH = 192;
    const gap = 36;
    const startY = 250;

    planner.phases.slice(0, 3).forEach((phase, idx) => {
      const cx = 40 + idx * (cardW + gap);
      const checked = phase.gates.filter((g) => g.checked).length;
      const total = Math.max(1, phase.gates.length);

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#dbe4ee';
      ctx.lineWidth = 3;
      roundRectPath(ctx, cx, startY, cardW, cardH, 22);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = phase.accentColor;
      roundRectPath(ctx, cx + 22, startY + 22, 14, 46, 7);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(this.fitText(phase.title, cardW - 76), cx + 52, startY + 38);

      ctx.fillStyle = '#64748b';
      ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(this.fitText(phase.ownerName, cardW - 76), cx + 52, startY + 66);

      // Clean progress bar
      ctx.fillStyle = '#e2e8f0';
      roundRectPath(ctx, cx + 22, startY + 114, cardW - 44, 18, 9);
      ctx.fill();
      if (checked > 0) {
        ctx.fillStyle = phase.accentColor;
        roundRectPath(
          ctx,
          cx + 22,
          startY + 114,
          Math.max(24, ((cardW - 44) * checked) / total),
          18,
          9
        );
        ctx.fill();
      }

      ctx.fillStyle = '#334155';
      ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`${checked} of ${phase.gates.length} done`, cx + 22, startY + 162);
      ctx.textAlign = 'right';
      ctx.fillStyle =
        phase.status === 'active'
          ? '#059669'
          : phase.status === 'at-risk'
          ? '#e11d48'
          : '#64748b';
      ctx.fillText(phase.status.toUpperCase(), cx + cardW - 22, startY + 162);
    });

    // Bottom 3 clean counters
    const won = planner.pipeline.filter((c) => c.stage === 'won').length;
    const openTasks = planner.tasks.filter((t) => !t.done).length;
    const stats = [
      { label: 'DEALS WON', value: `${won} / ${planner.pipeline.length}`, color: '#0f9d8f' },
      { label: 'OPEN TASKS', value: `${openTasks}`, color: '#f59e0b' },
      { label: 'DECISIONS', value: `${planner.decisions.length}`, color: '#6366f1' },
    ];
    const sw = 376;
    stats.forEach((st, i) => {
      const sx = 40 + i * (sw + 36);
      ctx.fillStyle = '#1e293b';
      roundRectPath(ctx, sx, 468, sw, 78, 18);
      ctx.fill();
      ctx.fillStyle = st.color;
      roundRectPath(ctx, sx + 22, 490, 10, 34, 5);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(st.label, sx + 48, 497);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(st.value, sx + 48, 524);
    });

    this.drawHoverOutline(isHovered);
    this.texture.needsUpdate = true;
  }

  private drawHoverOutline(isHovered: boolean): void {
    if (!isHovered) return;
    this.ctx.strokeStyle = '#5fe0cd';
    this.ctx.lineWidth = 10;
    roundRectPath(this.ctx, 5, 5, this.canvas.width - 10, this.canvas.height - 10, 18);
    this.ctx.stroke();
  }

  private fitText(text: string, maxWidth: number): string {
    if (this.ctx.measureText(text).width <= maxWidth) return text;
    let out = text;
    while (out.length > 1 && this.ctx.measureText(`${out}…`).width > maxWidth) {
      out = out.slice(0, -1);
    }
    return `${out}…`;
  }

  private wrapLines(text: string, maxWidth: number, maxLines: number): string[] {
    const paragraphs = text.split('\n');
    const lines: string[] = [];
    for (const p of paragraphs) {
      const words = p.split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        lines.push('');
        continue;
      }
      let current = words[0];
      for (let i = 1; i < words.length; i++) {
        const test = `${current} ${words[i]}`;
        if (this.ctx.measureText(test).width <= maxWidth) {
          current = test;
        } else {
          lines.push(current);
          current = words[i];
          if (lines.length >= maxLines) break;
        }
      }
      if (lines.length < maxLines) lines.push(current);
      if (lines.length >= maxLines) break;
    }
    if (lines.length === maxLines && text.length > lines.join(' ').length) {
      lines[maxLines - 1] = this.fitText(lines[maxLines - 1], maxWidth - 20);
    }
    return lines;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
