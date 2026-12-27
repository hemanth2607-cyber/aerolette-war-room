import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import JSZip from 'jszip';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PptxSlideData {
  title: string;
  bullets: string[];
  images: string[]; // blob object URLs
}

export interface DocumentRenderResult {
  pageCount: number;
  currentPage: number;
  kind: 'pdf' | 'pptx' | 'text' | 'image' | 'unsupported';
}

interface CachedPdf {
  kind: 'pdf';
  url: string;
  task: pdfjsLib.PDFDocumentLoadingTask;
  doc: pdfjsLib.PDFDocumentProxy;
  pageCount: number;
}

interface CachedPptx {
  kind: 'pptx';
  url: string;
  slides: PptxSlideData[];
  pageCount: number;
}

interface CachedText {
  kind: 'text';
  url: string;
  pages: string[][];
  pageCount: number;
}

interface CachedImage {
  kind: 'image';
  url: string;
  img: HTMLImageElement;
  pageCount: 1;
}

type CachedDoc = CachedPdf | CachedPptx | CachedText | CachedImage;

const cache = new Map<string, CachedDoc>();
const inflight = new Map<string, Promise<CachedDoc>>();

export function detectUploadKind(
  fileName: string,
  mimeType: string
): DocumentRenderResult['kind'] {
  const lower = fileName.toLowerCase();
  const mime = mimeType.toLowerCase();
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/.test(lower)) return 'image';
  if (mime === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf';
  if (
    mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
    lower.endsWith('.pptx')
  ) {
    return 'pptx';
  }
  if (
    mime === 'text/plain' ||
    mime === 'text/markdown' ||
    lower.endsWith('.txt') ||
    lower.endsWith('.md')
  ) {
    return 'text';
  }
  return 'unsupported';
}

function revokePptxUrls(doc: CachedPptx): void {
  for (const s of doc.slides) {
    for (const u of s.images) URL.revokeObjectURL(u);
  }
}

export function clearDocumentCache(exceptUrl?: string): void {
  for (const [k, v] of cache.entries()) {
    if (k === exceptUrl) continue;
    if (v.kind === 'pdf') void v.task.destroy().catch(() => {});
    if (v.kind === 'pptx') revokePptxUrls(v);
    cache.delete(k);
  }
}

function extractXmlTextRuns(xml: string): string[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagName('a:p'));
  const lines: string[] = [];
  for (const p of paragraphs) {
    const tNodes = Array.from(p.getElementsByTagName('a:t'));
    const text = tNodes
      .map((n) => n.textContent ?? '')
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (text) lines.push(text);
  }
  return lines;
}

async function parsePptxFromUrl(url: string): Promise<CachedPptx> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  const zip = await JSZip.loadAsync(buf);

  const slideFiles = Object.keys(zip.files)
    .filter((f) => /^ppt\/slides\/slide\d+\.xml$/i.test(f))
    .sort((a, b) => {
      const na = Number(/slide(\d+)\.xml/i.exec(a)?.[1] ?? 0);
      const nb = Number(/slide(\d+)\.xml/i.exec(b)?.[1] ?? 0);
      return na - nb;
    });

  const slides: PptxSlideData[] = [];
  for (const sf of slideFiles) {
    const xml = await zip.file(sf)!.async('text');
    const lines = extractXmlTextRuns(xml);
    const title = lines[0] ?? '';
    const bullets = lines.slice(1);

    // Check linked slide images via _rels
    const images: string[] = [];
    const relPath = sf.replace('ppt/slides/', 'ppt/slides/_rels/') + '.rels';
    const relFile = zip.file(relPath);
    if (relFile) {
      const relXml = await relFile.async('text');
      const relDoc = new DOMParser().parseFromString(relXml, 'application/xml');
      const rels = Array.from(relDoc.getElementsByTagName('Relationship'));
      for (const rel of rels) {
        const type = rel.getAttribute('Type') ?? '';
        const target = rel.getAttribute('Target') ?? '';
        if (!type.includes('/image') || !target) continue;
        const normalized = target.startsWith('../')
          ? `ppt/${target.slice(3)}`
          : target.startsWith('/')
          ? target.slice(1)
          : `ppt/slides/${target}`;
        const media = zip.file(normalized);
        if (media) {
          const blob = await media.async('blob');
          if (blob.size > 0 && blob.size < 12 * 1024 * 1024) {
            images.push(URL.createObjectURL(blob));
          }
        }
        if (images.length >= 2) break;
      }
    }

    slides.push({ title, bullets, images });
  }

  if (slides.length === 0) {
    slides.push({
      title: 'Presentation Loaded',
      bullets: ['No readable slide text found in this PPTX file.'],
      images: [],
    });
  }

  return { kind: 'pptx', url, slides, pageCount: slides.length };
}

async function loadTextPages(url: string): Promise<CachedText> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  const rawLines = text.replace(/\r\n/g, '\n').split('\n');
  const perPage = 16;
  const pages: string[][] = [];
  for (let i = 0; i < rawLines.length; i += perPage) {
    pages.push(rawLines.slice(i, i + perPage));
  }
  if (pages.length === 0) pages.push(['(Empty document)']);
  return { kind: 'text', url, pages, pageCount: pages.length };
}

async function loadImage(url: string): Promise<CachedImage> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Image failed to load'));
    img.src = url;
  });
  return { kind: 'image', url, img, pageCount: 1 };
}

async function loadPdf(url: string): Promise<CachedPdf> {
  const task = pdfjsLib.getDocument({
    url,
    withCredentials: false,
    disableRange: false,
    disableStream: false,
  });
  const doc = await task.promise;
  return { kind: 'pdf', url, task, doc, pageCount: doc.numPages };
}

export async function getOrLoadDocument(
  url: string,
  fileName: string,
  mimeType: string
): Promise<CachedDoc | null> {
  const kind = detectUploadKind(fileName, mimeType);
  if (kind === 'unsupported') return null;

  const existing = cache.get(url);
  if (existing) return existing;

  const pending = inflight.get(url);
  if (pending) return pending;

  const promise = (async (): Promise<CachedDoc> => {
    clearDocumentCache(url);
    let doc: CachedDoc;
    if (kind === 'pdf') doc = await loadPdf(url);
    else if (kind === 'pptx') doc = await parsePptxFromUrl(url);
    else if (kind === 'text') doc = await loadTextPages(url);
    else doc = await loadImage(url);
    cache.set(url, doc);
    return doc;
  })();

  inflight.set(url, promise);
  try {
    return await promise;
  } finally {
    inflight.delete(url);
  }
}

function wrapTextCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${cur} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      cur = test;
    } else {
      lines.push(cur);
      cur = words[i];
      if (lines.length >= maxLines) break;
    }
  }
  if (lines.length < maxLines) lines.push(cur);
  return lines;
}

/**
 * Renders the requested page (1-indexed) of a PDF, PPTX, TXT/MD, or image onto any target canvas.
 * Returns { pageCount, currentPage, kind }.
 */
export async function renderDocumentPageToCanvas(
  url: string,
  fileName: string,
  mimeType: string,
  requestedPage: number,
  canvas: HTMLCanvasElement,
  options?: { bottomBarHeight?: number }
): Promise<DocumentRenderResult> {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  const barH = options?.bottomBarHeight ?? 0;
  const availH = Math.max(100, H - barH);
  const kind = detectUploadKind(fileName, mimeType);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, availH);

  if (kind === 'unsupported') {
    const ext = fileName.split('.').pop()?.toUpperCase() || 'FILE';
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, W, availH);
    ctx.fillStyle = '#0f9d8f';
    ctx.beginPath();
    ctx.roundRect(W / 2 - 74, availH * 0.25, 148, 64, 16);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(ext, W / 2, availH * 0.25 + 32);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 38px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(fileName.slice(0, 48), W / 2, availH * 0.56);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      'Save as .pptx or .pdf for live page-by-page slide arrows',
      W / 2,
      availH * 0.7
    );
    return { pageCount: 1, currentPage: 1, kind: 'unsupported' };
  }

  const doc = await getOrLoadDocument(url, fileName, mimeType);
  if (!doc) return { pageCount: 1, currentPage: 1, kind: 'unsupported' };

  const page = Math.max(1, Math.min(doc.pageCount, Math.floor(requestedPage || 1)));

  if (doc.kind === 'image') {
    const scale = Math.min((W - 24) / doc.img.width, (availH - 20) / doc.img.height);
    const dw = doc.img.width * scale;
    const dh = doc.img.height * scale;
    ctx.drawImage(doc.img, (W - dw) / 2, (availH - dh) / 2, dw, dh);
    return { pageCount: 1, currentPage: 1, kind: 'image' };
  }

  if (doc.kind === 'pdf') {
    const pdfPage = await doc.doc.getPage(page);
    const baseVp = pdfPage.getViewport({ scale: 1 });
    const fitScale = Math.min((W - 16) / baseVp.width, (availH - 12) / baseVp.height);
    const vp = pdfPage.getViewport({ scale: fitScale });

    const tmp = document.createElement('canvas');
    tmp.width = Math.max(1, Math.round(vp.width));
    tmp.height = Math.max(1, Math.round(vp.height));
    const tctx = tmp.getContext('2d')!;
    tctx.fillStyle = '#ffffff';
    tctx.fillRect(0, 0, tmp.width, tmp.height);
    await pdfPage.render({ canvasContext: tctx, viewport: vp, canvas: tmp }).promise;

    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, W, availH);
    ctx.drawImage(tmp, (W - tmp.width) / 2, (availH - tmp.height) / 2);
    return { pageCount: doc.pageCount, currentPage: page, kind: 'pdf' };
  }

  if (doc.kind === 'pptx') {
    const slide = doc.slides[page - 1];
    const grad = ctx.createLinearGradient(0, 0, W, availH);
    grad.addColorStop(0, '#f8fafc');
    grad.addColorStop(1, '#e8f1f0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, availH);

    // Subtle brand accent bar
    ctx.fillStyle = '#0f9d8f';
    ctx.fillRect(0, 0, W, Math.max(8, availH * 0.016));

    const padX = Math.round(W * 0.055);
    const hasImg = slide.images.length > 0;
    const textMaxW = hasImg ? W * 0.56 : W - padX * 2;
    let y = Math.round(availH * 0.12);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0e2e33';
    const titleSize = Math.round(Math.min(W, availH * 1.9) * 0.042);
    ctx.font = `700 ${titleSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    const titleLines = wrapTextCanvas(ctx, slide.title || `Slide ${page}`, textMaxW, 2);
    for (const ln of titleLines) {
      ctx.fillText(ln, padX, y);
      y += Math.round(titleSize * 1.24);
    }

    y += Math.round(availH * 0.035);
    const bodySize = Math.round(Math.min(W, availH * 1.9) * 0.024);
    ctx.font = `500 ${bodySize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillStyle = '#2c464a';
    for (const bullet of slide.bullets.slice(0, 10)) {
      if (y > availH - 48) break;
      const bLines = wrapTextCanvas(ctx, bullet, textMaxW - 24, 3);
      bLines.forEach((bl, bi) => {
        if (y > availH - 36) return;
        ctx.fillText(bi === 0 ? `• ${bl}` : `  ${bl}`, padX, y);
        y += Math.round(bodySize * 1.38);
      });
      y += Math.round(bodySize * 0.35);
    }

    // Draw first embedded slide image cleanly on right half if present
    if (hasImg) {
      try {
        const sImg = await new Promise<HTMLImageElement>((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = () => reject(new Error('slide img error'));
          im.src = slide.images[0];
        });
        const boxX = Math.round(W * 0.63);
        const boxY = Math.round(availH * 0.14);
        const boxW = W - boxX - padX;
        const boxH = Math.round(availH * 0.72);
        const scale = Math.min(boxW / sImg.width, boxH / sImg.height);
        const dw = sImg.width * scale;
        const dh = sImg.height * scale;
        ctx.drawImage(sImg, boxX + (boxW - dw) / 2, boxY + (boxH - dh) / 2, dw, dh);
      } catch {
        // skip broken embedded image
      }
    }

    return { pageCount: doc.pageCount, currentPage: page, kind: 'pptx' };
  }

  // Paginated TXT / MD slide
  const lines = doc.pages[page - 1] ?? [];
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, W, availH);
  ctx.fillStyle = '#0f9d8f';
  ctx.fillRect(0, 0, W, 8);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0f172a';
  const fontSize = Math.round(Math.min(W, availH * 1.9) * 0.024);
  ctx.font = `500 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  let ty = 34;
  for (const ln of lines) {
    if (ty > availH - 36) break;
    ctx.fillText(ln.slice(0, 120), 42, ty);
    ty += Math.round(fontSize * 1.48);
  }
  return { pageCount: doc.pageCount, currentPage: page, kind: 'text' };
}
