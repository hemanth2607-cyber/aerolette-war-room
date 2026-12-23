import * as THREE from 'three';

const materialCache = new Map<string, THREE.Material>();

export function clearMaterialCache(): void {
  materialCache.clear();
}

/**
 * Signature soft matte-satin clay/toy material inspired by the reference 3D object sheet.
 */
export function clayMat(
  color: string,
  options?: {
    roughness?: number;
    metalness?: number;
    emissive?: string;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
  }
): THREE.MeshStandardMaterial {
  const key = `clay:${color}:${JSON.stringify(options ?? {})}`;
  const cached = materialCache.get(key);
  if (cached) return cached as THREE.MeshStandardMaterial;

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: options?.roughness ?? 0.72,
    metalness: options?.metalness ?? 0.02,
    emissive: options?.emissive ? new THREE.Color(options.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: options?.emissiveIntensity ?? 0,
    transparent: options?.transparent ?? false,
    opacity: options?.opacity ?? 1,
  });
  materialCache.set(key, mat);
  return mat;
}

/**
 * Slightly glossy toy plastic / ceramic / glass accent material.
 */
export function glossyToyMat(
  color: string,
  options?: {
    roughness?: number;
    clearcoat?: number;
    transparent?: boolean;
    opacity?: number;
    emissive?: string;
    emissiveIntensity?: number;
  }
): THREE.MeshPhysicalMaterial {
  const key = `gloss:${color}:${JSON.stringify(options ?? {})}`;
  const cached = materialCache.get(key);
  if (cached) return cached as THREE.MeshPhysicalMaterial;

  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    roughness: options?.roughness ?? 0.24,
    metalness: 0.02,
    clearcoat: options?.clearcoat ?? 0.65,
    clearcoatRoughness: 0.18,
    transparent: options?.transparent ?? false,
    opacity: options?.opacity ?? 1,
    emissive: options?.emissive ? new THREE.Color(options.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: options?.emissiveIntensity ?? 0,
  });
  materialCache.set(key, mat);
  return mat;
}

/**
 * Soft matte studio floor texture with subtle vignette so colorful clay props pop cleanly.
 */
export function createStudioFloorTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.44,
    size * 0.05,
    size * 0.5,
    size * 0.5,
    size * 0.52
  );
  grad.addColorStop(0, '#414656');
  grad.addColorStop(0.45, '#353947');
  grad.addColorStop(1, '#272a35');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Extremely subtle micro-grain so the matte floor feels velvety like Blender clay renders
  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const n = (Math.random() - 0.5) * 4;
    data[i] = Math.min(255, Math.max(0, data[i] + n));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Plush rounded rug canvas texture with subtle stitched inner border.
 */
export function createRugTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#485068';
  ctx.fillRect(0, 0, w, h);

  // Soft center weave glow
  const rg = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, 560);
  rg.addColorStop(0, 'rgba(122, 140, 184, 0.24)');
  rg.addColorStop(1, 'rgba(30, 34, 46, 0.2)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, w, h);

  // Inner rounded stitched border
  ctx.strokeStyle = 'rgba(232, 238, 250, 0.26)';
  ctx.lineWidth = 8;
  ctx.setLineDash([22, 16]);
  roundRectPath(ctx, 42, 42, w - 84, h - 84, 52);
  ctx.stroke();

  // Subtle corner dot accents matching toy palette
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(101, 181, 255, 0.22)';
  ctx.lineWidth = 3;
  roundRectPath(ctx, 64, 64, w - 128, h - 128, 38);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft radial shadow blob placed beneath furniture & avatars for extra grounded depth.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(14, 16, 24, 0.55)');
  grad.addColorStop(0.55, 'rgba(14, 16, 24, 0.24)');
  grad.addColorStop(1, 'rgba(14, 16, 24, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Crisp laptop screen texture for Hemanth's sky-blue toy laptop.
 */
export function createLaptopScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 320);
  grad.addColorStop(0, '#59b2ff');
  grad.addColorStop(1, '#3176e8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 320);

  // Cute app window mockup
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  roundRectPath(ctx, 42, 36, 428, 248, 18);
  ctx.fill();

  ctx.fillStyle = '#e2e8f0';
  roundRectPath(ctx, 42, 36, 428, 36, 14);
  ctx.fill();

  // traffic light dots
  ['#ff6e6e', '#ffc84a', '#57d1a5'].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(68 + i * 20, 54, 6, 0, Math.PI * 2);
    ctx.fill();
  });

  // Mini bars
  ctx.fillStyle = '#dbeafe';
  roundRectPath(ctx, 64, 96, 130, 160, 12);
  ctx.fill();

  const bars = [
    { w: 190, c: '#65b5ff', y: 102 },
    { w: 145, c: '#a78bfa', y: 136 },
    { w: 220, c: '#57d1a5', y: 170 },
    { w: 165, c: '#ffc84a', y: 204 },
  ];
  bars.forEach((b) => {
    ctx.fillStyle = b.c;
    roundRectPath(ctx, 214, b.y, b.w, 20, 10);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}
