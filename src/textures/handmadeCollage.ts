import { FONT_HAND, FONT_SERIF, INK, Rnd, makeRng, wrapLines } from './zineIllustrations';

export const ROUGH_PAPER = 235;
export const ROUGH_PASTED = 222;
export const ROUGH_MASKING = 196;
export const ROUGH_PHOTO = 118;
export const ROUGH_SCOTCH = 44;
export const ROUGH_METAL = 38;

export const BIC_BLUE = '#1e325c';
export const PEN_RED = '#9a241d';
export const PAPER_CREAM = '#f0e9da';

export interface CollageSurface {
  ctx: CanvasRenderingContext2D;
  rctx: CanvasRenderingContext2D;
  bctx: CanvasRenderingContext2D;
  s: number;
  rnd: Rnd;
  W: number;
  H: number;
}

export function createSurface(W: number, H: number, seed: number): { surf: CollageSurface; albedo: HTMLCanvasElement; roughness: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const mk = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d');
    if (!x) throw new Error('2D canvas no disponible');
    return [c, x];
  };
  const [albedo, ctx] = mk(W, H);
  const [roughness, rctx] = mk(W / 2, H / 2);
  const [bump, bctx] = mk(W / 2, H / 2);
  rctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
  bctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
  rctx.fillStyle = grey(ROUGH_PAPER);
  rctx.fillRect(0, 0, W, H);
  bctx.fillStyle = grey(128);
  bctx.fillRect(0, 0, W, H);
  return { surf: { ctx, rctx, bctx, s: 0.5, rnd: makeRng(seed), W, H }, albedo, roughness, bump };
}

const grey = (v: number): string => `rgb(${v},${v},${v})`;

type Pt = [number, number];

function allCtx(surf: CollageSurface): CanvasRenderingContext2D[] {
  return [surf.ctx, surf.rctx, surf.bctx];
}

function frame(surf: CollageSurface, cx: number, cy: number, angle: number, fn: () => void): void {
  for (const c of allCtx(surf)) {
    c.save();
    c.translate(cx, cy);
    c.rotate(angle);
  }
  fn();
  for (const c of allCtx(surf)) c.restore();
}

function polyPath(c: CanvasRenderingContext2D, pts: Pt[]): void {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}

/** Hand-cut polygon centred on the origin. */
export function cutPolygon(w: number, h: number, rnd: Rnd, amp = 3, step = 46, torn = false): Pt[] {
  const pts: Pt[] = [];
  const hw = w / 2;
  const hh = h / 2;
  const j = (): number => (rnd() - 0.5) * amp * 2;
  const st = torn ? step * 0.45 : step;
  const nx = Math.max(2, Math.round(w / st));
  const ny = Math.max(2, Math.round(h / st));
  for (let i = 0; i < nx; i++) pts.push([-hw + (w * i) / nx + (i ? j() * 0.4 : 0), -hh + j() * (torn ? 1.6 : 0.8)]);
  for (let i = 0; i < ny; i++) pts.push([hw + j() * (torn ? 1.6 : 0.8), -hh + (h * i) / ny + j() * 0.4]);
  for (let i = 0; i < nx; i++) pts.push([hw - (w * i) / nx + j() * 0.4, hh + j() * (torn ? 1.6 : 0.8)]);
  for (let i = 0; i < ny; i++) pts.push([-hw + j() * (torn ? 1.6 : 0.8), hh - (h * i) / ny + j() * 0.4]);
  return pts;
}

interface PasteOpts {
  amp?: number;
  step?: number;
  torn?: boolean;
  rough: number;
  height: number;
  shadow?: number;
  paint: (c: CanvasRenderingContext2D, pts: Pt[]) => void;
  content?: (c: CanvasRenderingContext2D) => void;
  tapes?: (surf: CollageSurface) => void;
}

function paste(surf: CollageSurface, x: number, y: number, w: number, h: number, angle: number, o: PasteOpts): void {
  const pts = cutPolygon(w, h, surf.rnd, o.amp ?? 2.5, o.step ?? 46, o.torn ?? false);
  frame(surf, x + w / 2, y + h / 2, angle, () => {
    const c = surf.ctx;
    const sh = o.shadow ?? 1;
    c.save();
    c.shadowColor = `rgba(40,26,12,${0.42 * sh})`;
    c.shadowBlur = 16 * sh;
    c.shadowOffsetX = 5 * sh;
    c.shadowOffsetY = 8 * sh;
    polyPath(c, pts);
    c.fillStyle = '#d8d0bd';
    c.fill();
    c.restore();
    c.save();
    c.shadowColor = `rgba(40,26,12,${0.25 * sh})`;
    c.shadowBlur = 3;
    c.shadowOffsetY = 1.5;
    polyPath(c, pts);
    c.fillStyle = '#d8d0bd';
    c.fill();
    c.restore();
    c.save();
    polyPath(c, pts);
    c.clip();
    c.translate(-w / 2, -h / 2);
    o.paint(c, pts);
    o.content?.(c);
    c.restore();
    c.save();
    polyPath(c, pts);
    c.strokeStyle = 'rgba(255,252,240,0.55)';
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();
    polyPath(surf.rctx, pts);
    surf.rctx.fillStyle = grey(o.rough);
    surf.rctx.fill();
    polyPath(surf.bctx, pts);
    surf.bctx.fillStyle = grey(o.height);
    surf.bctx.fill();
    surf.bctx.strokeStyle = grey(Math.min(255, o.height + 55));
    surf.bctx.lineWidth = 3;
    surf.bctx.stroke();
    o.tapes?.(surf);
  });
}

/* ------------------------------------------------------------- tapes */

function tapeLocal(surf: CollageSurface, kind: 'scotch' | 'masking', lx: number, ly: number, len: number, wid: number, ang: number): void {
  const r = surf.rnd;
  const pts: Pt[] = [];
  const n = 7;
  const teeth = kind === 'scotch' ? 4 : 7;
  for (let k = 0; k <= n; k++) pts.push([-len / 2 + (k % 2 ? teeth : 0) + (kind === 'masking' ? r() * 6 : 0), -wid / 2 + (k * wid) / n]);
  for (let k = n; k >= 0; k--) pts.push([len / 2 - (k % 2 ? teeth : 0) - (kind === 'masking' ? r() * 6 : 0), -wid / 2 + (k * wid) / n]);
  for (const c of allCtx(surf)) {
    c.save();
    c.translate(lx, ly);
    c.rotate(ang);
  }
  const c = surf.ctx;
  if (kind === 'scotch') {
    c.save();
    c.shadowColor = 'rgba(30,20,10,0.28)';
    c.shadowBlur = 6;
    c.shadowOffsetY = 3;
    polyPath(c, pts);
    c.fillStyle = 'rgba(242,240,228,0.34)';
    c.fill();
    c.restore();
    polyPath(c, pts);
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = 1.4;
    c.stroke();
    c.save();
    polyPath(c, pts);
    c.clip();
    const g = c.createLinearGradient(-len / 2, -wid / 2, len / 2, wid / 2);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.4)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(0.8, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(-len / 2, -wid / 2, len, wid);
    c.strokeStyle = 'rgba(120,110,90,0.35)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-len / 2 + 14, -wid / 2 + 5);
    c.lineTo(len / 2 - 14, -wid / 2 + 5);
    c.stroke();
    c.restore();
  } else {
    c.save();
    c.shadowColor = 'rgba(30,20,10,0.3)';
    c.shadowBlur = 5;
    c.shadowOffsetY = 2.5;
    polyPath(c, pts);
    c.fillStyle = 'rgba(223,209,176,0.9)';
    c.fill();
    c.restore();
    c.save();
    polyPath(c, pts);
    c.clip();
    c.strokeStyle = 'rgba(150,125,80,0.28)';
    c.lineWidth = 1.2;
    for (let i = 0; i < 26; i++) {
      const x = -len / 2 + r() * len;
      c.beginPath();
      c.moveTo(x, -wid / 2);
      c.lineTo(x + (r() - 0.5) * 18, wid / 2);
      c.stroke();
    }
    c.strokeStyle = 'rgba(255,248,225,0.4)';
    for (let i = 0; i < 16; i++) {
      const y = -wid / 2 + r() * wid;
      c.beginPath();
      c.moveTo(-len / 2, y);
      c.lineTo(len / 2, y + (r() - 0.5) * 3);
      c.stroke();
    }
    c.restore();
  }
  polyPath(surf.rctx, pts);
  surf.rctx.fillStyle = grey(kind === 'scotch' ? ROUGH_SCOTCH : ROUGH_MASKING);
  surf.rctx.fill();
  polyPath(surf.bctx, pts);
  surf.bctx.fillStyle = grey(kind === 'scotch' ? 168 : 158);
  surf.bctx.fill();
  surf.bctx.strokeStyle = grey(kind === 'scotch' ? 215 : 190);
  surf.bctx.lineWidth = 3;
  surf.bctx.stroke();
  if (kind === 'masking') {
    surf.bctx.strokeStyle = grey(110);
    surf.bctx.lineWidth = 1.5;
    for (let i = 0; i < 12; i++) {
      const x = -len / 2 + r() * len;
      surf.bctx.beginPath();
      surf.bctx.moveTo(x, -wid / 2);
      surf.bctx.lineTo(x + (r() - 0.5) * 18, wid / 2);
      surf.bctx.stroke();
    }
  }
  for (const cc of allCtx(surf)) cc.restore();
}

export function drawScotchTape(surf: CollageSurface, cx: number, cy: number, len: number, width: number, angle: number): void {
  tapeLocal(surf, 'scotch', cx, cy, len, width, angle);
}

export function drawMaskingTape(surf: CollageSurface, cx: number, cy: number, len: number, width: number, angle: number): void {
  tapeLocal(surf, 'masking', cx, cy, len, width, angle);
}

export function drawPaperclip(surf: CollageSurface, x: number, y: number, angle: number): void {
  const draw = (c: CanvasRenderingContext2D, col: string, lw: number, ox = 0, oy = 0): void => {
    c.save();
    c.translate(x + ox, y + oy);
    c.rotate(angle);
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(-14, 52);
    c.lineTo(-14, -34);
    c.arc(0, -34, 14, Math.PI, 0);
    c.lineTo(14, 44);
    c.arc(2, 44, 12, 0, Math.PI);
    c.lineTo(-10, -22);
    c.arc(-3, -22, 7, Math.PI, 0);
    c.lineTo(4, 30);
    c.stroke();
    c.restore();
  };
  const c = surf.ctx;
  c.save();
  c.globalAlpha = 0.35;
  draw(c, '#1b140c', 6, 5, 7);
  c.restore();
  draw(c, '#8d949b', 6);
  draw(c, '#d9dee3', 3.4, -0.6, -0.6);
  draw(c, 'rgba(255,255,255,0.9)', 1.2, -1.2, -1.4);
  draw(surf.rctx, grey(ROUGH_METAL), 7);
  draw(surf.bctx, grey(200), 7);
}

/* -------------------------------------------------------- paper base */

let noiseTile: HTMLCanvasElement | null = null;
function noise(): HTMLCanvasElement {
  if (noiseTile) return noiseTile;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  const img = x.createImageData(256, 256);
  const r = makeRng(99);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (r() - 0.5) * 70;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  noiseTile = c;
  return c;
}

export function drawHandmadePaperBase(surf: CollageSurface, variant: 'cover-cardstock' | 'interior-bond', spineLeft: boolean): void {
  const { ctx: c, bctx: b, rctx: rr, rnd: r, W, H } = surf;
  const cover = variant === 'cover-cardstock';
  c.fillStyle = cover ? '#1b1816' : PAPER_CREAM;
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = 70 + r() * 230;
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, cover ? (r() > 0.5 ? 'rgba(70,52,40,0.07)' : 'rgba(0,0,0,0.08)') : r() > 0.5 ? 'rgba(160,125,70,0.035)' : 'rgba(255,252,240,0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  c.lineWidth = 1;
  for (let i = 0; i < 5200; i++) {
    const x = r() * W;
    const y = r() * H;
    const a = r() * Math.PI * 2;
    const l = 5 + r() * 24;
    c.strokeStyle = cover ? (r() > 0.45 ? `rgba(236,227,210,${0.025 + r() * 0.06})` : `rgba(0,0,0,${0.1 + r() * 0.1})`) : r() > 0.5 ? `rgba(120,92,50,${0.04 + r() * 0.08})` : `rgba(255,252,240,${0.1 + r() * 0.15})`;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    c.stroke();
  }
  c.fillStyle = cover ? 'rgba(236,227,210,0.5)' : 'rgba(95,75,45,0.35)';
  for (let i = 0; i < 700; i++) c.fillRect(r() * W, r() * H, 1 + r() * 1.6, 1 + r() * 1.6);

  rr.fillStyle = grey(cover ? 226 : ROUGH_PAPER);
  rr.fillRect(0, 0, W, H);
  b.save();
  b.globalAlpha = 0.5;
  b.fillStyle = b.createPattern(noise(), 'repeat') ?? grey(128);
  b.save();
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.fillRect(0, 0, W / 2, H / 2);
  b.restore();
  b.restore();
  for (let i = 0; i < 3200; i++) {
    const x = r() * W;
    const y = r() * H;
    const a = r() * Math.PI * 2;
    const l = 8 + r() * 28;
    b.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${0.1 + r() * 0.16})` : `rgba(0,0,0,${0.1 + r() * 0.16})`;
    b.lineWidth = 1.5;
    b.beginPath();
    b.moveTo(x, y);
    b.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    b.stroke();
  }

  const sx = spineLeft ? 0 : W;
  const dir = spineLeft ? 1 : -1;
  for (let k = 0; k < 2; k++) {
    const x = sx + dir * (16 + k * 5);
    c.strokeStyle = k === 0 ? 'rgba(20,12,4,0.22)' : 'rgba(255,250,235,0.35)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x, 0);
    for (let y = 0; y <= H; y += 60) c.lineTo(x + (r() - 0.5) * 1.6, y);
    c.stroke();
    b.strokeStyle = k === 0 ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.35)';
    b.lineWidth = 3;
    b.beginPath();
    b.moveTo(x, 0);
    b.lineTo(x, H);
    b.stroke();
  }
  for (let k = 0; k < 3; k++) {
    const x0 = r() * W;
    const y0 = r() * H;
    const ang = (r() - 0.5) * 1.6 + 0.6;
    const len = 400 + r() * 700;
    for (const [cc, col, lw] of [
      [c, cover ? 'rgba(236,227,210,0.1)' : 'rgba(255,252,240,0.45)', 2],
      [b, 'rgba(0,0,0,0.35)', 3],
    ] as [CanvasRenderingContext2D, string, number][]) {
      cc.strokeStyle = col;
      cc.lineWidth = lw;
      cc.beginPath();
      cc.moveTo(x0, y0);
      cc.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
      cc.stroke();
    }
    c.strokeStyle = cover ? 'rgba(0,0,0,0.3)' : 'rgba(110,85,50,0.12)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x0 + 2, y0 + 2);
    c.lineTo(x0 + 2 + Math.cos(ang) * len, y0 + 2 + Math.sin(ang) * len);
    c.stroke();
  }
  if (cover) {
    for (let i = 0; i < 260; i++) {
      const y = r() * H;
      const x = sx + dir * (r() * r() * 70);
      c.strokeStyle = `rgba(240,236,226,${0.12 + r() * 0.4})`;
      c.lineWidth = 0.8 + r() * 1.8;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + dir * (4 + r() * 20), y + (r() - 0.5) * 16);
      c.stroke();
    }
    for (const [cx, cy] of [[sx === 0 ? 0 : W, 0], [sx === 0 ? 0 : W, H], [sx === 0 ? W : 0, 0], [sx === 0 ? W : 0, H]] as [number, number][]) {
      for (let i = 0; i < 40; i++) {
        c.strokeStyle = `rgba(235,228,214,${0.05 + r() * 0.2})`;
        c.lineWidth = 1 + r() * 2;
        const a = r() * Math.PI * 2;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6);
        c.lineTo(cx + Math.cos(a) * (14 + r() * 40), cy + Math.sin(a) * (14 + r() * 40));
        c.stroke();
      }
    }
  } else {
    const hg = c.createLinearGradient(spineLeft ? W : 0, 0, spineLeft ? W - 90 : 90, 0);
    hg.addColorStop(0, 'rgba(120,90,45,0.16)');
    hg.addColorStop(1, 'rgba(120,90,45,0)');
    c.fillStyle = hg;
    c.fillRect(spineLeft ? W - 90 : 0, 0, 90, H);
  }
}

/* ------------------------------------------------------------ paper */

export interface ScrapOpts {
  style?: 'lined' | 'grid' | 'kraft' | 'postit';
  torn?: boolean;
  scorch?: boolean;
  holes?: boolean;
  content?: (c: CanvasRenderingContext2D, w: number, h: number) => void;
  tapes?: (surf: CollageSurface, w: number, h: number) => void;
}

export function drawNotebookScrap(surf: CollageSurface, x: number, y: number, w: number, h: number, angle: number, o: ScrapOpts = {}): void {
  const style = o.style ?? 'lined';
  const r = surf.rnd;
  const base = style === 'kraft' ? '#d8c3a0' : style === 'postit' ? '#f2e59d' : '#f8f6ef';
  paste(surf, x, y, w, h, angle, {
    amp: o.torn ? 5 : 2.2,
    step: o.torn ? 44 : 70,
    torn: o.torn,
    rough: ROUGH_PASTED,
    height: style === 'postit' ? 158 : 165,
    paint: (c) => {
      c.fillStyle = base;
      c.fillRect(0, 0, w, h);
      if (style === 'kraft') {
        c.lineWidth = 1;
        for (let i = 0; i < 1100; i++) {
          c.strokeStyle = r() > 0.5 ? `rgba(90,62,30,${0.08 + r() * 0.2})` : `rgba(255,240,210,${0.1 + r() * 0.2})`;
          const px = r() * w;
          const py = r() * h;
          c.beginPath();
          c.moveTo(px, py);
          c.lineTo(px + 6 + r() * 20, py + (r() - 0.5) * 5);
          c.stroke();
        }
      } else if (style === 'lined') {
        c.strokeStyle = 'rgba(92,138,198,0.24)';
        c.lineWidth = 1.6;
        for (let ly = 56; ly < h; ly += 38) {
          c.beginPath();
          c.moveTo(0, ly);
          c.lineTo(w, ly + (r() - 0.5) * 0.8);
          c.stroke();
        }
        c.strokeStyle = 'rgba(205,86,86,0.28)';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(54, 0);
        c.lineTo(54, h);
        c.stroke();
      } else if (style === 'grid') {
        c.strokeStyle = 'rgba(92,138,198,0.2)';
        c.lineWidth = 1.2;
        for (let gx = 28; gx < w; gx += 28) {
          c.beginPath();
          c.moveTo(gx, 0);
          c.lineTo(gx, h);
          c.stroke();
        }
        for (let gy = 28; gy < h; gy += 28) {
          c.beginPath();
          c.moveTo(0, gy);
          c.lineTo(w, gy);
          c.stroke();
        }
        c.strokeStyle = 'rgba(205,86,86,0.24)';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(56, 0);
        c.lineTo(56, h);
        c.stroke();
      } else {
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(255,250,200,0.5)');
        g.addColorStop(0.2, 'rgba(255,250,200,0)');
        g.addColorStop(1, 'rgba(190,160,60,0.22)');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        const cg = c.createLinearGradient(w, h, w - 70, h - 70);
        cg.addColorStop(0, 'rgba(120,90,20,0.3)');
        cg.addColorStop(1, 'rgba(120,90,20,0)');
        c.fillStyle = cg;
        c.fillRect(w - 80, h - 80, 80, 80);
      }
      if (o.holes) {
        for (let hy = 90; hy < h - 40; hy += (h - 130) / 3) {
          c.fillStyle = 'rgba(40,30,20,0.22)';
          c.beginPath();
          c.arc(18, hy, 11, 0, Math.PI * 2);
          c.fill();
        }
      }
      if (o.scorch) {
        const sg = c.createRadialGradient(w, h, 10, w, h, Math.min(w, h) * 0.5);
        sg.addColorStop(0, 'rgba(26,14,6,0.92)');
        sg.addColorStop(0.35, 'rgba(92,52,20,0.6)');
        sg.addColorStop(1, 'rgba(120,80,40,0)');
        c.fillStyle = sg;
        c.fillRect(0, 0, w, h);
        const sg2 = c.createRadialGradient(0, 0, 10, 0, 0, Math.min(w, h) * 0.45);
        sg2.addColorStop(0, 'rgba(60,34,14,0.55)');
        sg2.addColorStop(1, 'rgba(120,80,40,0)');
        c.fillStyle = sg2;
        c.fillRect(0, 0, w, h);
      }
      c.fillStyle = 'rgba(95,75,45,0.3)';
      for (let i = 0; i < 160; i++) c.fillRect(r() * w, r() * h, 1.2, 1.2);
    },
    content: (c) => o.content?.(c, w, h),
    tapes: (s) => o.tapes?.(s, w, h),
  });
}

export interface StripOpts {
  fill: string;
  torn?: boolean;
  rough?: number;
  content?: (c: CanvasRenderingContext2D, w: number, h: number) => void;
  tapes?: (surf: CollageSurface, w: number, h: number) => void;
}

/** Coloured construction-paper / card strip (tape coordinates are relative to the strip centre). */
export function drawPaperStrip(surf: CollageSurface, x: number, y: number, w: number, h: number, angle: number, o: StripOpts): void {
  const r = surf.rnd;
  paste(surf, x, y, w, h, angle, {
    amp: o.torn ? 5 : 2.4,
    step: 60,
    torn: o.torn,
    rough: o.rough ?? ROUGH_PASTED,
    height: 163,
    paint: (c) => {
      c.fillStyle = o.fill;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        c.strokeStyle = r() > 0.5 ? `rgba(0,0,0,${0.05 + r() * 0.1})` : `rgba(255,240,220,${0.05 + r() * 0.1})`;
        c.lineWidth = 1;
        const px = r() * w;
        const py = r() * h;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(px + 5 + r() * 16, py + (r() - 0.5) * 4);
        c.stroke();
      }
    },
    content: (c) => o.content?.(c, w, h),
    tapes: (s) => o.tapes?.(s, w, h),
  });
}

/* ------------------------------------------------------------ photos */

export type Grade = 'comic-ink' | 'archival-bw' | 'warm-print' | 'raw';
export type PhotoTape = 'scotch-top' | 'scotch-corners' | 'masking-corners' | 'masking-top' | 'paperclip' | 'none';

export interface Crop {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface PhotoOpts {
  angle?: number;
  crop?: Crop;
  border?: number;
  grade?: Grade;
  tape?: PhotoTape;
  caption?: string;
  captionColor?: string;
  captionSize?: number;
}

function gradeImage(img: HTMLImageElement, crop: Crop | undefined, tw: number, th: number, grade: Grade, rnd: Rnd): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = Math.max(2, Math.round(tw));
  cv.height = Math.max(2, Math.round(th));
  const c = cv.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  if (!img.width) {
    c.fillStyle = '#bbb';
    c.fillRect(0, 0, cv.width, cv.height);
    return cv;
  }
  const cr = crop ?? { sx: 0, sy: 0, sw: 1, sh: 1 };
  let sx = cr.sx * img.width;
  let sy = cr.sy * img.height;
  let sw = cr.sw * img.width;
  let sh = cr.sh * img.height;
  const want = tw / th;
  if (sw / sh > want) {
    const nw = sh * want;
    sx += (sw - nw) / 2;
    sw = nw;
  } else {
    const nh = sw / want;
    sy += (sh - nh) / 2;
    sh = nh;
  }
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
  if (grade === 'raw') return cv;
  const id = c.getImageData(0, 0, cv.width, cv.height);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    let R = d[i];
    let G = d[i + 1];
    let B = d[i + 2];
    const l = (R * 0.3 + G * 0.59 + B * 0.11) / 255;
    if (grade === 'archival-bw') {
      let t = (l - 0.5) * 1.18 + 0.5;
      t = Math.min(1, Math.max(0, t)) + (rnd() - 0.5) * 0.05;
      t = Math.min(1, Math.max(0, t));
      R = 27 + (235 - 27) * t;
      G = 24 + (226 - 24) * t;
      B = 21 + (207 - 21) * t;
    } else if (grade === 'comic-ink') {
      R = (R - 128) * 1.1 + 128;
      G = (G - 128) * 1.1 + 128;
      B = (B - 128) * 1.1 + 128;
      R = (R * 245) / 255;
      G = (G * 239) / 255;
      B = (B * 224) / 255;
      R = Math.max(18, R);
      G = Math.max(16, G);
      B = Math.max(14, B);
    } else {
      const m = l * 255;
      R = R * 0.85 + m * 0.15;
      G = G * 0.85 + m * 0.15;
      B = B * 0.85 + m * 0.15;
      R = ((R - 128) * 1.04 + 128) * (246 / 255);
      G = ((G - 128) * 1.04 + 128) * (238 / 255);
      B = ((B - 128) * 1.04 + 128) * (222 / 255);
      R = Math.max(22, R);
      G = Math.max(20, G);
      B = Math.max(18, B);
    }
    d[i] = Math.min(255, R);
    d[i + 1] = Math.min(255, G);
    d[i + 2] = Math.min(255, B);
  }
  c.putImageData(id, 0, 0);
  return cv;
}

export function drawHandwriting(c: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, size: number, color = BIC_BLUE, align: CanvasTextAlign = 'left', font = FONT_HAND): number {
  c.save();
  c.font = `500 ${size}px ${font}`;
  c.fillStyle = color;
  c.textBaseline = 'top';
  c.textAlign = align;
  const lines = wrapLines(c, text, maxW);
  const ax = align === 'center' ? x + maxW / 2 : align === 'right' ? x + maxW : x;
  lines.forEach((l, i) => c.fillText(l, ax, y + i * size * 1.12));
  c.restore();
  return y + lines.length * size * 1.12;
}

/** Draws a scissor-cut photo/panel. If h <= 0 the height follows the crop aspect. Returns the outer box height (without caption). */
export function drawCutoutPhoto(surf: CollageSurface, img: HTMLImageElement, x: number, y: number, w: number, h: number, o: PhotoOpts = {}): number {
  const b = o.border ?? 14;
  const cr = o.crop ?? { sx: 0, sy: 0, sw: 1, sh: 1 };
  const aspect = img.width ? (cr.sw * img.width) / (cr.sh * img.height) : 1.3;
  const innerW = w - 2 * b;
  const innerH = h > 0 ? h - 2 * b : innerW / aspect;
  const outerH = innerH + 2 * b;
  const graded = gradeImage(img, o.crop, innerW, innerH, o.grade ?? 'raw', surf.rnd);
  const r = surf.rnd;
  paste(surf, x, y, w, outerH, o.angle ?? 0, {
    amp: 2.6,
    step: 60,
    rough: ROUGH_PHOTO,
    height: 162,
    shadow: 1.15,
    paint: (c) => {
      c.fillStyle = '#f4efe2';
      c.fillRect(0, 0, w, outerH);
      c.drawImage(graded, b + (r() - 0.5) * 3, b + (r() - 0.5) * 3, innerW, innerH);
      c.strokeStyle = 'rgba(30,24,18,0.5)';
      c.lineWidth = 1.5;
      c.strokeRect(b, b, innerW, innerH);
      const g = c.createLinearGradient(0, 0, w, outerH);
      g.addColorStop(0, 'rgba(255,255,255,0.1)');
      g.addColorStop(0.5, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.05)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, outerH);
    },
    tapes: (s) => {
      const t = o.tape ?? 'none';
      const ang = (): number => (r() - 0.5) * 0.14;
      if (t === 'scotch-top') drawScotchTape(s, 0, -outerH / 2 + 4, 170, 50, ang());
      else if (t === 'masking-top') drawMaskingTape(s, 0, -outerH / 2 + 2, 190, 52, ang());
      else if (t === 'scotch-corners') {
        drawScotchTape(s, -w / 2 + 14, -outerH / 2 + 14, 140, 46, -Math.PI / 4);
        drawScotchTape(s, w / 2 - 14, -outerH / 2 + 14, 140, 46, Math.PI / 4);
      } else if (t === 'masking-corners') {
        drawMaskingTape(s, -w / 2 + 14, -outerH / 2 + 14, 150, 48, -Math.PI / 4);
        drawMaskingTape(s, w / 2 - 14, outerH / 2 - 14, 150, 48, -Math.PI / 4);
      } else if (t === 'paperclip') drawPaperclip(s, w * 0.18, -outerH / 2 + 22, 0.1);
    },
  });
  if (o.caption) {
    const ang = o.angle ?? 0;
    const cx = x + w / 2;
    const cy = y + outerH / 2;
    frame(surf, cx, cy, ang, () => {
      drawHandwriting(surf.ctx, o.caption as string, -w / 2 + 6, outerH / 2 + 8, w - 12, o.captionSize ?? 32, o.captionColor ?? BIC_BLUE, 'center');
    });
  }
  return outerH;
}

/* ------------------------------------------------- marks & annotations */

export function markSpan(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: 'pink' | 'yellow', rnd: Rnd): void {
  c.save();
  c.globalCompositeOperation = 'multiply';
  const col = color === 'pink' ? 'rgba(255,118,178,0.34)' : 'rgba(252,228,88,0.42)';
  const cap = color === 'pink' ? 'rgba(235,90,150,0.22)' : 'rgba(225,200,40,0.28)';
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x + 4, y + h * 0.1);
  c.lineTo(x + w - 3, y + (rnd() - 0.5) * 3);
  c.lineTo(x + w + 3, y + h * 0.5);
  c.lineTo(x + w - 5, y + h);
  c.lineTo(x + 2, y + h * 0.92 + (rnd() - 0.5) * 3);
  c.lineTo(x - 3, y + h * 0.45);
  c.closePath();
  c.fill();
  c.fillStyle = cap;
  c.fillRect(x - 2, y + h * 0.1, 6, h * 0.82);
  c.fillRect(x + w - 6, y + h * 0.05, 6, h * 0.9);
  c.restore();
}

export function drawHighlighterSwipe(surf: CollageSurface, x: number, y: number, w: number, h: number, color: 'pink' | 'yellow', angle = 0): void {
  surf.ctx.save();
  surf.ctx.translate(x + w / 2, y + h / 2);
  surf.ctx.rotate(angle);
  markSpan(surf.ctx, -w / 2, -h / 2, w, h, color, surf.rnd);
  surf.ctx.restore();
}

function wob(c: CanvasRenderingContext2D, pts: Pt[]): void {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    c.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  const l = pts[pts.length - 1];
  c.lineTo(l[0], l[1]);
}

export function drawHandArrow(surf: CollageSurface, x1: number, y1: number, x2: number, y2: number, curve = 0.2, color = PEN_RED): void {
  const c = surf.ctx;
  const r = surf.rnd;
  const mx = (x1 + x2) / 2 - (y2 - y1) * curve;
  const my = (y1 + y2) / 2 + (x2 - x1) * curve;
  c.save();
  c.strokeStyle = color;
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    const pts: Pt[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const px = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * mx + t * t * x2;
      const py = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * my + t * t * y2;
      pts.push([px + (r() - 0.5) * 2.4, py + (r() - 0.5) * 2.4]);
    }
    c.globalAlpha = pass ? 0.5 : 0.9;
    c.lineWidth = pass ? 2 : 4;
    wob(c, pts);
    c.stroke();
  }
  c.globalAlpha = 0.95;
  c.lineWidth = 4;
  const a = Math.atan2(y2 - my, x2 - mx);
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(x2, y2);
    c.lineTo(x2 - Math.cos(a + s * 0.5) * 26, y2 - Math.sin(a + s * 0.5) * 26);
    c.stroke();
  }
  c.restore();
}

export function drawHandUnderline(surf: CollageSurface, x: number, y: number, w: number, color = PEN_RED): void {
  const c = surf.ctx;
  const r = surf.rnd;
  c.save();
  c.strokeStyle = color;
  c.lineCap = 'round';
  for (let k = 0; k < 2; k++) {
    c.lineWidth = 3.4 - k;
    const pts: Pt[] = [];
    for (let i = 0; i <= 8; i++) pts.push([x + (w * i) / 8 + (r() - 0.5) * 3, y + k * 9 + (r() - 0.5) * 3 + Math.sin(i) * 1.5]);
    wob(c, pts);
    c.stroke();
  }
  c.restore();
}

export function drawHandCircle(surf: CollageSurface, cx: number, cy: number, rx: number, ry: number, color = PEN_RED): void {
  const c = surf.ctx;
  const r = surf.rnd;
  c.save();
  c.strokeStyle = color;
  c.lineWidth = 3.4;
  c.lineCap = 'round';
  const pts: Pt[] = [];
  const a0 = r() * 6;
  for (let i = 0; i <= 26; i++) {
    const t = a0 + (i / 26) * Math.PI * 2.18;
    const k = 1 + (i / 26) * 0.08;
    pts.push([cx + Math.cos(t) * rx * k + (r() - 0.5) * 2.5, cy + Math.sin(t) * ry * k + (r() - 0.5) * 2.5]);
  }
  wob(c, pts);
  c.stroke();
  c.restore();
}

export { FONT_SERIF, INK };
