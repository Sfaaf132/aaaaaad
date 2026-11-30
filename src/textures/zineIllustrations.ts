export type Ctx = CanvasRenderingContext2D;
export type Rnd = () => number;

export const INK = '#161311';
export const CHARCOAL = '#3A342E';
export const OXBLOOD = '#8B231D';
export const PAPER = '#ECE3D2';
export const PAPER_LIGHT = '#F3ECDC';
export const TAPE = 'rgba(214, 194, 152, 0.72)';

export const FONT_DISPLAY = "Anton, Impact, 'Arial Narrow', sans-serif";
export const FONT_SERIF = "Newsreader, Georgia, 'Times New Roman', serif";
export const FONT_MONO = "'IBM Plex Mono', 'Courier New', monospace";
export const FONT_HAND = "Caveat, 'Segoe Print', 'Bradley Hand', cursive";

export function makeRng(seed: number): Rnd {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function setLetterSpacing(ctx: Ctx, px: number): void {
  (ctx as unknown as { letterSpacing: string }).letterSpacing = `${px}px`;
}

/* ------------------------------------------------------------------ text */

export function wrapLines(ctx: Ctx, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width <= maxW || !line) line = test;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export interface WrapOpts {
  align?: CanvasTextAlign;
  maxY?: number;
}

/** Draws wrapped text with the current ctx font/fillStyle; y is the top of the first line. Returns the exact bottom (endY). */
export function drawWrappedText(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  maxW: number,
  lineH: number,
  opts: WrapOpts = {},
): number {
  const lines = wrapLines(ctx, text, maxW);
  ctx.save();
  ctx.textBaseline = 'top';
  ctx.textAlign = opts.align ?? 'left';
  const ax = opts.align === 'center' ? x + maxW / 2 : opts.align === 'right' ? x + maxW : x;
  let cy = y;
  for (const l of lines) {
    if (opts.maxY !== undefined && cy + lineH > opts.maxY + 0.5) {
      console.warn('[fanzine] text clipped by bounds:', l.slice(0, 40));
      break;
    }
    ctx.fillText(l, ax, cy + (lineH - parseFloat(ctx.font.match(/(\d+(\.\d+)?)px/)?.[1] ?? '0')) / 2 - 1);
    cy += lineH;
  }
  ctx.restore();
  return cy;
}

export function measureWrapped(ctx: Ctx, text: string, maxW: number, lineH: number): number {
  return wrapLines(ctx, text, maxW).length * lineH;
}

export interface FitOpts {
  font: (size: number) => string;
  maxSize: number;
  minSize: number;
  lineRatio: number;
  color: string;
  align?: CanvasTextAlign;
  spacing?: number;
}

/** Shrinks the font until the text fits into w×h, draws it, returns the endY. */
export function fitText(ctx: Ctx, text: string, x: number, y: number, w: number, h: number, o: FitOpts): number {
  let size = o.maxSize;
  ctx.save();
  if (o.spacing) setLetterSpacing(ctx, o.spacing);
  for (; size > o.minSize; size -= 1) {
    ctx.font = o.font(size);
    if (measureWrapped(ctx, text, w, size * o.lineRatio) <= h) break;
  }
  ctx.font = o.font(size);
  ctx.fillStyle = o.color;
  const end = drawWrappedText(ctx, text, x, y, w, size * o.lineRatio, { align: o.align, maxY: y + h });
  ctx.restore();
  return end;
}

/* --------------------------------------------------------------- strokes */

export function roughLine(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, rnd: Rnd, amp = 2): void {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(2, Math.round(len / 36));
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const j = i < n ? 1 : 0;
    ctx.lineTo(x1 + (x2 - x1) * t + (rnd() - 0.5) * amp * j, y1 + (y2 - y1) * t + (rnd() - 0.5) * amp * j);
  }
  ctx.stroke();
}

export function inkFrame(ctx: Ctx, x: number, y: number, w: number, h: number, rnd: Rnd, lw = 6): void {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    ctx.lineWidth = pass === 0 ? lw : lw * 0.45;
    const o = pass === 0 ? 0 : 5;
    const a = 3 + pass * 2;
    roughLine(ctx, x - o + (rnd() - 0.5) * 3, y - o + (rnd() - 0.5) * 3, x + w + o, y - o + (rnd() - 0.5) * 3, rnd, a);
    roughLine(ctx, x + w + o, y - o, x + w + o + (rnd() - 0.5) * 3, y + h + o, rnd, a);
    roughLine(ctx, x + w + o, y + h + o, x - o, y + h + o + (rnd() - 0.5) * 3, rnd, a);
    roughLine(ctx, x - o, y + h + o, x - o, y - o, rnd, a);
  }
  ctx.restore();
}

export interface HatchOpts {
  color?: string;
  alpha?: number;
  lwFn?: (t: number) => number;
}

export function hatch(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  angleDeg: number,
  gap: number,
  lw: number,
  rnd: Rnd,
  o: HatchOpts = {},
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = o.color ?? INK;
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.lineCap = 'round';
  const a = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const diag = Math.hypot(w, h);
  const cx = x + w / 2;
  const cy = y + h / 2;
  for (let d = -diag / 2; d < diag / 2; d += gap) {
    const t = (d + diag / 2) / diag;
    const lwv = o.lwFn ? o.lwFn(t) : lw;
    if (lwv <= 0.2) continue;
    ctx.lineWidth = lwv;
    const dd = d + (rnd() - 0.5) * gap * 0.35;
    const px = cx - sin * dd;
    const py = cy + cos * dd;
    const wob = (rnd() - 0.5) * gap * 0.5;
    ctx.beginPath();
    ctx.moveTo(px - cos * diag, py - sin * diag);
    ctx.quadraticCurveTo(px + sin * wob, py - cos * wob, px + cos * diag, py + sin * diag);
    ctx.stroke();
  }
  ctx.restore();
}

export function speckle(ctx: Ctx, x: number, y: number, w: number, h: number, count: number, rnd: Rnd, color: string, maxR = 2.2, alpha = 0.5): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    ctx.beginPath();
    ctx.arc(x + rnd() * w, y + rnd() * h, 0.4 + rnd() * maxR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function barbedWire(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, rnd: Rnd, color = INK, lw = 3, sag = 0): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  const len = Math.hypot(x2 - x1, y2 - y1);
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  const pts: [number, number][] = [];
  const n = Math.max(8, Math.round(len / 14));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const s = sag * 4 * t * (1 - t);
    pts.push([x1 + (x2 - x1) * t + nx * s, y1 + (y2 - y1) * t + ny * s]);
  }
  for (const off of [-1.6, 1.6]) {
    ctx.beginPath();
    pts.forEach(([px, py], i) => {
      const w = Math.sin(i * 0.9 + (off > 0 ? 0 : Math.PI)) * 1.8;
      const qx = px + nx * (off + w);
      const qy = py + ny * (off + w);
      if (i === 0) ctx.moveTo(qx, qy);
      else ctx.lineTo(qx, qy);
    });
    ctx.stroke();
  }
  const barbEvery = Math.max(2, Math.round(56 / (len / n)));
  ctx.lineWidth = Math.max(1.4, lw * 0.7);
  for (let i = 2; i < n - 1; i += barbEvery) {
    const [px, py] = pts[i];
    const r = 9 + rnd() * 4;
    const a = ang + (rnd() - 0.5) * 0.4;
    for (const s of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(px - Math.cos(a + 0.9 * s) * r, py - Math.sin(a + 0.9 * s) * r);
      ctx.lineTo(px + Math.cos(a + 0.9 * s) * r, py + Math.sin(a + 0.9 * s) * r);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function tape(ctx: Ctx, cx: number, cy: number, len: number, wid: number, angle: number, rnd: Rnd): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.shadowColor = 'rgba(30,20,10,0.35)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = TAPE;
  ctx.beginPath();
  const n = 8;
  ctx.moveTo(-len / 2, -wid / 2);
  for (let k = 0; k <= n; k++) ctx.lineTo(-len / 2 + (k % 2 ? 7 : 0) + rnd() * 2, -wid / 2 + (k * wid) / n);
  ctx.lineTo(len / 2, wid / 2);
  for (let k = n; k >= 0; k--) ctx.lineTo(len / 2 - (k % 2 ? 7 : 0) - rnd() * 2, -wid / 2 + (k * wid) / n);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,245,215,0.25)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    const yy = -wid / 2 + (wid * (i + 0.5)) / 4;
    ctx.beginPath();
    ctx.moveTo(-len / 2 + 12, yy);
    ctx.lineTo(len / 2 - 12, yy + (rnd() - 0.5) * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function tornPath(ctx: Ctx, x: number, y: number, w: number, h: number, rnd: Rnd, amp = 6): void {
  ctx.beginPath();
  const step = 22;
  ctx.moveTo(x, y);
  for (let px = x; px < x + w; px += step) ctx.lineTo(px + rnd() * 4, y + (rnd() - 0.5) * amp);
  for (let py = y; py < y + h; py += step) ctx.lineTo(x + w + (rnd() - 0.5) * amp, py + rnd() * 4);
  for (let px = x + w; px > x; px -= step) ctx.lineTo(px - rnd() * 4, y + h + (rnd() - 0.5) * amp);
  for (let py = y + h; py > y; py -= step) ctx.lineTo(x + (rnd() - 0.5) * amp, py - rnd() * 4);
  ctx.closePath();
}

export function stampBox(ctx: Ctx, x: number, y: number, w: number, h: number, text: string, size: number, angle: number, rnd: Rnd, color = OXBLOOD, bg?: string): void {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(angle);
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(-w / 2, -h / 2, w, h);
  }
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.92;
  ctx.lineWidth = 5;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2 + 9, -h / 2 + 9, w - 18, h - 18);
  ctx.font = `500 ${size}px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  setLetterSpacing(ctx, 2);
  ctx.fillText(text, 0, 2);
  ctx.fillStyle = PAPER;
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < Math.round((w * h) / 420); i++) {
    ctx.fillRect(-w / 2 + rnd() * w, -h / 2 + rnd() * h, 1 + rnd() * 3, 1 + rnd() * 2);
  }
  ctx.restore();
}

/* -------------------------------------------------------- heads & bodies */

function headFill(ctx: Ctx, fill = PAPER_LIGHT): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.stroke();
}

export function drawMouseProfile(
  ctx: Ctx,
  cx: number,
  cy: number,
  s: number,
  rot: number,
  rnd: Rnd,
  o: { flip?: boolean; glasses?: boolean; fill?: string; fine?: boolean } = {},
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  if (o.flip) ctx.scale(-1, 1);
  ctx.scale(s, s);
  const lw = (o.fine ? 2.2 : 3.4) / s;
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.arc(-0.25, -0.62, 0.42, 0, Math.PI * 2);
  headFill(ctx, o.fill);
  ctx.save();
  ctx.beginPath();
  ctx.arc(-0.25, -0.62, 0.3, 0, Math.PI * 2);
  ctx.fillStyle = CHARCOAL;
  ctx.fill();
  ctx.clip();
  hatch(ctx, -1, -1.2, 2, 1.2, 40, 0.035, 0.9 / s, rnd, { color: PAPER, alpha: 0.5 });
  ctx.restore();

  const head = () => {
    ctx.beginPath();
    ctx.moveTo(-0.62, -0.1);
    ctx.bezierCurveTo(-0.62, -0.62, 0.1, -0.78, 0.42, -0.38);
    ctx.bezierCurveTo(0.62, -0.2, 0.9, 0.02, 1.12, 0.2);
    ctx.bezierCurveTo(0.95, 0.34, 0.7, 0.4, 0.5, 0.44);
    ctx.bezierCurveTo(0.3, 0.62, -0.2, 0.7, -0.5, 0.62);
    ctx.bezierCurveTo(-0.75, 0.4, -0.7, 0.1, -0.62, -0.1);
    ctx.closePath();
  };
  head();
  headFill(ctx, o.fill);
  ctx.save();
  head();
  ctx.clip();
  const g = (o.fine ? 0.05 : 0.04);
  hatch(ctx, -1, -0.2, 1.2, 1.2, 55, g, (o.fine ? 1.2 : 2) / s, rnd, { lwFn: (t) => ((o.fine ? 1.1 : 2) / s) * (1 - Math.abs(t - 0.55)) });
  hatch(ctx, -0.2, 0.15, 1.6, 0.6, -35, g * 1.4, 1.4 / s, rnd, { alpha: 0.8 });
  ctx.restore();

  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(0.5, -0.12, 0.06, 0.085, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.arc(0.52, -0.15, 0.018, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(0.36, -0.26);
  ctx.quadraticCurveTo(0.5, -0.32, 0.68, -0.22);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(1.1, 0.19, 0.065, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 1.6 / s;
  for (const [ex, ey] of [[1.42, 0.02], [1.45, 0.2], [1.38, 0.38]]) {
    ctx.beginPath();
    ctx.moveTo(0.85, 0.24);
    ctx.quadraticCurveTo(1.15, 0.2 + (ey - 0.2) * 0.4, ex, ey);
    ctx.stroke();
  }
  if (o.glasses) {
    ctx.lineWidth = 2.6 / s;
    ctx.beginPath();
    ctx.arc(0.5, -0.12, 0.17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0.33, -0.15);
    ctx.lineTo(-0.5, -0.3);
    ctx.stroke();
  }
  ctx.restore();
}

export type AnimalKind = 'mouse' | 'cat' | 'pig';

export interface FrontOpts {
  glasses?: boolean;
  cap?: boolean;
  look?: number;
  fill?: string;
  fine?: boolean;
  maskHollow?: boolean;
}

export function drawAnimalFront(ctx: Ctx, kind: AnimalKind, cx: number, cy: number, s: number, rnd: Rnd, o: FrontOpts = {}): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  const px = 1 / s;
  const lw = (o.fine ? 2.4 : 4) * px;
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const look = o.look ?? 0;
  const fill = o.fill ?? PAPER_LIGHT;
  const shade = (path: () => void, a = 55, gap = 0.045, region: [number, number, number, number] = [-1.2, -0.2, 2.4, 1.3]) => {
    ctx.save();
    path();
    ctx.clip();
    hatch(ctx, region[0], region[1], region[2], region[3], a, gap, (o.fine ? 1.2 : 2) * px, rnd, {
      lwFn: (t) => (o.fine ? 1.1 : 2.1) * px * Math.min(1, t * 1.6),
    });
    hatch(ctx, region[0], region[1] + 0.3, region[2], region[3] - 0.3, -40, gap * 1.5, 1.4 * px, rnd, { alpha: 0.75 });
    ctx.restore();
  };
  const eye = (x: number, y: number, rx: number, ry: number) => {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(x + look * 0.05, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.arc(x + look * 0.05 + rx * 0.3, y - ry * 0.35, rx * 0.25, 0, Math.PI * 2);
    ctx.fill();
  };
  const whisk = (sx: number, sy: number, len: number, spread: number) => {
    ctx.save();
    ctx.lineWidth = 1.6 * px;
    for (const dir of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(sx * dir, sy);
        ctx.quadraticCurveTo(sx * dir + dir * len * 0.5, sy + i * spread * 0.4 - 0.02, sx * dir + dir * len, sy + i * spread);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  if (kind === 'mouse') {
    for (const sg of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(0.62 * sg, -0.58, 0.44, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0.62 * sg, -0.58, 0.3, 0, Math.PI * 2);
      ctx.fillStyle = CHARCOAL;
      ctx.fill();
      ctx.save();
      ctx.clip();
      hatch(ctx, 0.2 * sg - 0.5, -1.2, 1.4, 1.2, 35, 0.04, 0.9 * px, rnd, { color: PAPER, alpha: 0.45 });
      ctx.restore();
    }
    const head = () => {
      ctx.beginPath();
      ctx.moveTo(0, -0.82);
      ctx.bezierCurveTo(0.62, -0.82, 0.88, -0.3, 0.74, 0.1);
      ctx.bezierCurveTo(0.62, 0.5, 0.25, 0.78, 0, 0.98);
      ctx.bezierCurveTo(-0.25, 0.78, -0.62, 0.5, -0.74, 0.1);
      ctx.bezierCurveTo(-0.88, -0.3, -0.62, -0.82, 0, -0.82);
      ctx.closePath();
    };
    head();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
    shade(head, 50, 0.045);
    if (o.maskHollow) {
      for (const sg of [-1, 1]) {
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.ellipse(0.3 * sg, -0.1, 0.14, 0.1, 0.3 * sg, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      eye(-0.3, -0.1, 0.09, 0.115);
      eye(0.3, -0.1, 0.09, 0.115);
      ctx.beginPath();
      ctx.moveTo(-0.45, -0.28);
      ctx.quadraticCurveTo(-0.3, -0.36, -0.14, -0.26);
      ctx.moveTo(0.45, -0.28);
      ctx.quadraticCurveTo(0.3, -0.36, 0.14, -0.26);
      ctx.stroke();
    }
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(0, 0.9, 0.1, 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
    whisk(0.2, 0.62, 0.55, 0.16);
    if (o.glasses) {
      ctx.lineWidth = 2.8 * px;
      for (const sg of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(0.3 * sg + look * 0.05, -0.1, 0.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-0.1, -0.12);
      ctx.quadraticCurveTo(0, -0.2, 0.1, -0.12);
      ctx.moveTo(-0.5, -0.14);
      ctx.lineTo(-0.78, -0.2);
      ctx.moveTo(0.5, -0.14);
      ctx.lineTo(0.78, -0.2);
      ctx.stroke();
    }
  } else if (kind === 'cat') {
    for (const sg of [-1, 1]) {
      const ear = () => {
        ctx.beginPath();
        ctx.moveTo(0.92 * sg, -0.1);
        ctx.lineTo(0.84 * sg, -1.18);
        ctx.lineTo(0.2 * sg, -0.72);
        ctx.closePath();
      };
      ear();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0.78 * sg, -0.3);
      ctx.lineTo(0.76 * sg, -0.92);
      ctx.lineTo(0.38 * sg, -0.7);
      ctx.closePath();
      ctx.fillStyle = INK;
      ctx.fill();
    }
    const head = () => {
      ctx.beginPath();
      ctx.moveTo(0, -0.78);
      ctx.bezierCurveTo(0.7, -0.78, 1.0, -0.3, 0.95, 0.1);
      ctx.bezierCurveTo(0.9, 0.55, 0.5, 0.85, 0, 0.88);
      ctx.bezierCurveTo(-0.5, 0.85, -0.9, 0.55, -0.95, 0.1);
      ctx.bezierCurveTo(-1.0, -0.3, -0.7, -0.78, 0, -0.78);
      ctx.closePath();
    };
    head();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
    shade(head, 60, 0.04);
    for (const sg of [-1, 1]) {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.moveTo(0.14 * sg, 0.0);
      ctx.quadraticCurveTo(0.42 * sg, -0.16, 0.7 * sg, -0.03);
      ctx.quadraticCurveTo(0.45 * sg, 0.12, 0.14 * sg, 0.0);
      ctx.fill();
      ctx.fillStyle = PAPER;
      ctx.beginPath();
      ctx.ellipse(0.45 * sg, -0.04, 0.035, 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 6 * px;
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.moveTo(0.78 * sg, -0.3);
      ctx.lineTo(0.12 * sg, -0.12);
      ctx.stroke();
    }
    ctx.lineWidth = lw;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(-0.1, 0.25);
    ctx.lineTo(0.1, 0.25);
    ctx.lineTo(0, 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0.36);
    ctx.quadraticCurveTo(-0.1, 0.5, -0.28, 0.46);
    ctx.moveTo(0, 0.36);
    ctx.quadraticCurveTo(0.1, 0.5, 0.28, 0.46);
    ctx.stroke();
    whisk(0.35, 0.34, 0.85, 0.2);
    if (o.cap !== false) {
      ctx.fillStyle = CHARCOAL;
      ctx.beginPath();
      ctx.moveTo(-0.78, -0.48);
      ctx.bezierCurveTo(-0.78, -1.0, 0.78, -1.0, 0.78, -0.48);
      ctx.bezierCurveTo(0.4, -0.4, -0.4, -0.4, -0.78, -0.48);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.moveTo(-0.8, -0.48);
      ctx.quadraticCurveTo(0, -0.28, 0.8, -0.48);
      ctx.quadraticCurveTo(0.7, -0.38, 0, -0.34);
      ctx.quadraticCurveTo(-0.7, -0.38, -0.8, -0.48);
      ctx.fill();
      ctx.fillStyle = PAPER;
      ctx.beginPath();
      ctx.arc(0, -0.7, 0.07, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    for (const sg of [-1, 1]) {
      const ear = () => {
        ctx.beginPath();
        ctx.moveTo(0.35 * sg, -0.72);
        ctx.lineTo(0.95 * sg, -0.75);
        ctx.quadraticCurveTo(1.12 * sg, -0.2, 0.9 * sg, -0.02);
        ctx.quadraticCurveTo(0.78 * sg, -0.45, 0.35 * sg, -0.72);
        ctx.closePath();
      };
      ear();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();
      shade(ear, 70, 0.04, [0.2 * sg - 0.6, -1, 1.6, 1.2]);
    }
    const head = () => {
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.96, 0.86, 0, 0, Math.PI * 2);
    };
    head();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
    shade(head, 52, 0.035);
    ctx.save();
    head();
    ctx.clip();
    hatch(ctx, -1, 0.35, 2, 0.6, 20, 0.03, 2.4 * px, rnd, { alpha: 0.9 });
    ctx.restore();
    eye(-0.42, -0.22, 0.06, 0.07);
    eye(0.42, -0.22, 0.06, 0.07);
    ctx.lineWidth = 3 * px;
    ctx.beginPath();
    ctx.moveTo(-0.56, -0.36);
    ctx.lineTo(-0.28, -0.32);
    ctx.moveTo(0.56, -0.36);
    ctx.lineTo(0.28, -0.32);
    ctx.stroke();
    ctx.lineWidth = lw;
    const snout = () => {
      ctx.beginPath();
      ctx.ellipse(0, 0.22, 0.4, 0.3, 0, 0, Math.PI * 2);
    };
    snout();
    ctx.fillStyle = '#d9cdb5';
    ctx.fill();
    ctx.stroke();
    shade(snout, 70, 0.04, [-0.5, 0.2, 1, 0.5]);
    ctx.fillStyle = INK;
    for (const sg of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(0.15 * sg, 0.22, 0.06, 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/* ----------------------------------------------------------- composites */

export function photoFrame(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  angle: number,
  rnd: Rnd,
  inner: (x: number, y: number, w: number, h: number) => void,
  tapes: 'top' | 'diag' = 'diag',
): void {
  const m = 16;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(angle);
  ctx.shadowColor = 'rgba(30,20,10,0.4)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 7;
  ctx.fillStyle = '#F4EEDF';
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(22,19,17,0.5)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(-w / 2 + m, -h / 2 + m, w - 2 * m, h - 2 * m);
  ctx.clip();
  inner(-w / 2 + m, -h / 2 + m, w - 2 * m, h - 2 * m);
  ctx.restore();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.strokeRect(-w / 2 + m, -h / 2 + m, w - 2 * m, h - 2 * m);
  if (tapes === 'diag') {
    tape(ctx, -w / 2 + 12, -h / 2 + 12, 130, 42, -Math.PI / 4, rnd);
    tape(ctx, w / 2 - 12, -h / 2 + 12, 130, 42, Math.PI / 4, rnd);
  } else {
    tape(ctx, 0, -h / 2 + 4, 150, 44, (rnd() - 0.5) * 0.15, rnd);
  }
  ctx.restore();
}

function backdropHatch(ctx: Ctx, x: number, y: number, w: number, h: number, rnd: Rnd, base = '#d4c8b0'): void {
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  hatch(ctx, x, y, w, h, 62, 9, 1.4, rnd, { alpha: 0.5, color: CHARCOAL });
  hatch(ctx, x, y, w, h * 0.6, -28, 13, 1.1, rnd, { alpha: 0.35, color: CHARCOAL });
}

export function drawPortraitVladek(ctx: Ctx, x: number, y: number, w: number, h: number, rnd: Rnd): void {
  backdropHatch(ctx, x, y, w, h, rnd);
  const cx = x + w / 2;
  const hy = y + h * 0.42;
  const s = w * 0.3;
  ctx.save();
  ctx.lineJoin = 'round';
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(x - 10, y + h + 10);
    ctx.lineTo(x - 10, y + h * 0.88);
    ctx.bezierCurveTo(x + w * 0.1, y + h * 0.74, cx - s * 0.7, y + h * 0.74, cx - s * 0.45, y + h * 0.7);
    ctx.lineTo(cx + s * 0.45, y + h * 0.7);
    ctx.bezierCurveTo(cx + s * 0.7, y + h * 0.74, x + w * 0.9, y + h * 0.74, x + w + 10, y + h * 0.88);
    ctx.lineTo(x + w + 10, y + h + 10);
    ctx.closePath();
  };
  body();
  ctx.fillStyle = CHARCOAL;
  ctx.fill();
  ctx.save();
  body();
  ctx.clip();
  hatch(ctx, x, y + h * 0.7, w, h * 0.3, 70, 8, 1.2, rnd, { color: PAPER, alpha: 0.28 });
  hatch(ctx, x, y + h * 0.7, w, h * 0.3, -20, 11, 1.4, rnd, { color: INK, alpha: 0.6 });
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  body();
  ctx.stroke();
  ctx.fillStyle = PAPER_LIGHT;
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.5, y + h * 0.7);
  ctx.lineTo(cx, y + h * 0.94);
  ctx.lineTo(cx + s * 0.5, y + h * 0.7);
  ctx.lineTo(cx + s * 0.34, y + h * 0.86);
  ctx.lineTo(cx, y + h + 10);
  ctx.lineTo(cx - s * 0.34, y + h * 0.86);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(cx, y + h * (0.9 + i * 0.045), 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(cx, y + h * 0.94);
  ctx.lineTo(cx - s * 0.28, y + h * 0.7);
  ctx.moveTo(cx, y + h * 0.94);
  ctx.lineTo(cx + s * 0.28, y + h * 0.7);
  ctx.stroke();
  ctx.restore();
  drawAnimalFront(ctx, 'mouse', cx, hy, s, rnd, { glasses: true, look: -0.4 });
}

export function drawPortraitAnja(ctx: Ctx, x: number, y: number, w: number, h: number, rnd: Rnd): void {
  backdropHatch(ctx, x, y, w, h, rnd, '#e2d8c2');
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(x + w * (0.25 + i * 0.28), y + h * 0.4);
    ctx.rotate(-0.14 + i * 0.13);
    ctx.fillStyle = '#f6f0e1';
    ctx.strokeStyle = 'rgba(22,19,17,0.55)';
    ctx.lineWidth = 1.5;
    tornPath(ctx, -w * 0.2, -h * 0.28, w * 0.4, h * 0.56, rnd, 5);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(58,52,46,0.4)';
    for (let l = 0; l < 14; l++) {
      ctx.beginPath();
      ctx.moveTo(-w * 0.17, -h * 0.22 + l * 15);
      ctx.lineTo(w * 0.17 - rnd() * 40, -h * 0.22 + l * 15 + rnd() * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  const cx = x + w * 0.5;
  const s = w * 0.3;
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(x - 10, y + h + 10);
    ctx.lineTo(x + w * 0.12, y + h * 0.86);
    ctx.bezierCurveTo(x + w * 0.25, y + h * 0.76, cx - s * 0.2, y + h * 0.76, cx - s * 0.1, y + h * 0.7);
    ctx.lineTo(cx + s * 0.45, y + h * 0.72);
    ctx.bezierCurveTo(cx + s * 0.8, y + h * 0.78, x + w * 0.88, y + h * 0.82, x + w + 10, y + h * 0.95);
    ctx.lineTo(x + w + 10, y + h + 10);
    ctx.closePath();
  };
  ctx.save();
  body();
  ctx.fillStyle = '#4a423a';
  ctx.fill();
  ctx.clip();
  hatch(ctx, x, y + h * 0.7, w, h * 0.3, 80, 7, 1, rnd, { color: PAPER, alpha: 0.25 });
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  body();
  ctx.stroke();
  ctx.fillStyle = CHARCOAL;
  ctx.beginPath();
  ctx.arc(cx - s * 0.62, y + h * 0.42, s * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawMouseProfile(ctx, cx - s * 0.05, y + h * 0.44, s * 0.62, -0.08, rnd, { flip: false, fill: PAPER_LIGHT, fine: true });
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.55 + i * 6, y + h * 0.27 + i * 3);
    ctx.quadraticCurveTo(cx - s * 0.85, y + h * 0.38, cx - s * 0.6 + i * 8, y + h * 0.56);
    ctx.stroke();
  }
}

export function drawRecorder(ctx: Ctx, x: number, y: number, w: number, h: number, barY: number, ticks: number[], rnd: Rnd): void {
  const bx = x + w * 0.22;
  const by = y + h * 0.1;
  const bw = w * 0.6;
  const bh = h * 0.78;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(30,20,10,0.35)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = CHARCOAL;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 26);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.save();
  ctx.clip();
  hatch(ctx, bx, by, bw, bh, 70, 7, 1.2, rnd, { color: INK, alpha: 0.7 });
  hatch(ctx, bx, by, bw * 0.4, bh * 0.4, -30, 14, 1.2, rnd, { color: PAPER, alpha: 0.18 });
  ctx.restore();
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 26);
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(bx + bw * 0.18, by);
  ctx.bezierCurveTo(bx + bw * 0.2, by - bh * 0.18, bx + bw * 0.8, by - bh * 0.18, bx + bw * 0.82, by);
  ctx.stroke();

  const wx = bx + bw * 0.06;
  const wy = by + bh * 0.08;
  const ww = bw * 0.6;
  const wh = bh * 0.42;
  ctx.fillStyle = PAPER_LIGHT;
  ctx.fillRect(wx, wy, ww, wh);
  ctx.lineWidth = 4;
  ctx.strokeRect(wx, wy, ww, wh);
  const reels: [number, number][] = [
    [wx + ww * 0.26, wy + wh * 0.52],
    [wx + ww * 0.74, wy + wh * 0.52],
  ];
  const rr = wh * 0.34;
  for (const [rx, ry] of reels) {
    ctx.lineWidth = 3.5;
    ctx.fillStyle = CHARCOAL;
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PAPER_LIGHT;
    ctx.beginPath();
    ctx.arc(rx, ry, rr * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + 0.3;
      ctx.beginPath();
      ctx.moveTo(rx + Math.cos(a) * rr * 0.36, ry + Math.sin(a) * rr * 0.36);
      ctx.lineTo(rx + Math.cos(a) * rr * 0.9, ry + Math.sin(a) * rr * 0.9);
      ctx.stroke();
    }
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(rx, ry, rr * 0.82, -0.6, 1.0);
    ctx.stroke();
    ctx.strokeStyle = INK;
  }
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(reels[0][0] + rr * 0.9, reels[0][1] - rr * 0.3);
  ctx.lineTo(reels[1][0] - rr * 0.9, reels[1][1] - rr * 0.3);
  ctx.stroke();

  const gx = bx + bw * 0.72;
  const gw = bw * 0.22;
  ctx.lineWidth = 3;
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    ctx.moveTo(gx, wy + i * (wh / 13));
    ctx.lineTo(gx + gw, wy + i * (wh / 13));
    ctx.strokeStyle = PAPER;
    ctx.stroke();
  }
  ctx.strokeStyle = INK;
  for (let i = 0; i < 5; i++) {
    const kx = bx + bw * 0.06 + i * (bw * 0.13);
    ctx.fillStyle = i === 0 ? OXBLOOD : PAPER_LIGHT;
    ctx.beginPath();
    ctx.roundRect(kx, by + bh * 0.66, bw * 0.11, bh * 0.2, 5);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = PAPER_LIGHT;
  ctx.beginPath();
  ctx.arc(bx + bw * 0.86, by + bh * 0.76, bh * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(bx + bw * 0.86, by + bh * 0.76);
  ctx.lineTo(bx + bw * 0.86 + Math.cos(-0.9) * bh * 0.09, by + bh * 0.76 + Math.sin(-0.9) * bh * 0.09);
  ctx.stroke();

  ctx.lineWidth = 9;
  ctx.strokeStyle = '#2a2420';
  ctx.beginPath();
  const sx = reels[0][0] - rr * 0.95;
  const sy = reels[0][1] + rr * 0.6;
  ctx.moveTo(sx, sy);
  ctx.bezierCurveTo(sx - 50, sy + 40, x + w * 0.02, by + bh * 0.9, x + w * 0.06, by + bh * 0.9);
  ctx.bezierCurveTo(x + w * 0.1, by + bh * 1.02, x + w * 0.05, barY - 36, x + w * 0.08, barY - 14);
  ctx.bezierCurveTo(x + w * 0.1, barY + 14, x + w * 0.14, barY + 6, x + w * 0.2, barY);
  ctx.lineTo(x + w, barY);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PAPER;
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.2, barY - 2);
  ctx.lineTo(x + w, barY - 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  for (const tx of ticks) {
    ctx.beginPath();
    ctx.moveTo(tx, barY - 12);
    ctx.lineTo(tx, barY + 22);
    ctx.stroke();
  }
  ctx.restore();
  speckle(ctx, x, y, w, h, 120, rnd, INK, 1.5, 0.25);
}

export function drawClipping(ctx: Ctx, x: number, y: number, w: number, h: number, rnd: Rnd): void {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(-0.012);
  ctx.translate(-(x + w / 2), -(y + h / 2));
  ctx.shadowColor = 'rgba(30,20,10,0.35)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#DCD0B6';
  tornPath(ctx, x, y, w, h, rnd, 8);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.save();
  tornPath(ctx, x, y, w, h, rnd, 8);
  ctx.clip();
  ctx.fillStyle = 'rgba(120,95,50,0.1)';
  for (let i = 0; i < 5; i++) ctx.fillRect(x, y + rnd() * h, w, 1 + rnd() * 3);
  speckle(ctx, x, y, w, h, 260, rnd, '#5a4a30', 1.6, 0.35);
  ctx.restore();
  tape(ctx, x + w * 0.5, y - 2, 150, 40, 0.03, rnd);
  ctx.restore();
}

export function drawRailway(ctx: Ctx, x: number, y: number, w: number, h: number, rnd: Rnd): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const hz = y + h * 0.52;
  const vx = x + w * 0.5;
  const sky = ctx.createLinearGradient(0, y, 0, hz);
  sky.addColorStop(0, '#9c917c');
  sky.addColorStop(1, '#ece3d2');
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, hz - y);
  hatch(ctx, x, y, w, hz - y, 38, 8, 1.8, rnd, { lwFn: (t) => 2.8 * (1 - t) + 0.2 });
  hatch(ctx, x, y, w, (hz - y) * 0.7, -42, 10, 1.4, rnd, { lwFn: (t) => 2.2 * (1 - t / 0.9) });
  const beams: [number, number][] = [
    [x + w * 0.24, 0.07],
    [x + w * 0.8, 0.06],
  ];
  for (const [bxp, sp] of beams) {
    ctx.fillStyle = 'rgba(243,236,220,0.5)';
    ctx.beginPath();
    ctx.moveTo(bxp, hz - h * 0.12);
    ctx.lineTo(bxp - w * sp - w * 0.1, y);
    ctx.lineTo(bxp + w * sp + w * 0.1, y);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = INK;
  ctx.fillRect(x, hz, w, y + h - hz);
  ctx.fillStyle = '#2b2520';
  ctx.beginPath();
  ctx.moveTo(vx - 12, hz);
  ctx.lineTo(x + w * 0.04, y + h);
  ctx.lineTo(x + w * 0.96, y + h);
  ctx.lineTo(vx + 12, hz);
  ctx.closePath();
  ctx.fill();
  hatch(ctx, x, hz, w, y + h - hz, 8, 9, 1.2, rnd, { color: PAPER, alpha: 0.22 });

  const tieN = 15;
  for (let k = 0; k < tieN; k++) {
    const t = Math.pow((k + 1) / tieN, 2.1);
    const ty = hz + (y + h - hz) * t;
    const half = 12 + (w * 0.36 - 12) * t;
    const th = 3 + 20 * t;
    ctx.fillStyle = k % 2 ? '#4a4036' : '#5b5044';
    ctx.fillRect(vx - half * 1.22, ty - th / 2, half * 2.44, th);
    ctx.strokeStyle = PAPER;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(vx - half * 1.22, ty - th / 2, half * 2.44, th);
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = PAPER_LIGHT;
  ctx.lineCap = 'round';
  for (const sg of [-1, 1]) {
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(vx + sg * 12, hz);
    ctx.lineTo(vx + sg * w * 0.43, y + h + 10);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(vx + sg * 12 + sg * 2, hz);
    ctx.lineTo(vx + sg * w * 0.43 + sg * 6, y + h + 10);
    ctx.stroke();
    ctx.strokeStyle = PAPER_LIGHT;
  }

  const gx = vx;
  ctx.fillStyle = INK;
  ctx.fillRect(gx - 150, hz - h * 0.12, 300, h * 0.12);
  ctx.beginPath();
  ctx.moveTo(gx - 170, hz - h * 0.12);
  ctx.lineTo(gx, hz - h * 0.22);
  ctx.lineTo(gx + 170, hz - h * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(gx - 28, hz - h * 0.4, 56, h * 0.2);
  ctx.beginPath();
  ctx.moveTo(gx - 44, hz - h * 0.4);
  ctx.lineTo(gx, hz - h * 0.48);
  ctx.lineTo(gx + 44, hz - h * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d9cfb8';
  ctx.beginPath();
  ctx.moveTo(gx - 22, hz);
  ctx.lineTo(gx - 22, hz - h * 0.05);
  ctx.quadraticCurveTo(gx, hz - h * 0.1, gx + 22, hz - h * 0.05);
  ctx.lineTo(gx + 22, hz);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PAPER;
  ctx.fillRect(gx - 8, hz - h * 0.33, 16, 10);

  for (const sg of [-1, 1]) {
    ctx.fillStyle = INK;
    for (let i = 0; i < 6; i++) {
      const px = gx + sg * (190 + i * 70);
      const ph = h * (0.1 + i * 0.012);
      ctx.fillRect(px - 5, hz - ph, 10, ph);
    }
    for (let r = 0; r < 3; r++) {
      barbedWire(ctx, gx + sg * 190, hz - h * (0.025 + r * 0.03), gx + sg * (190 + 5 * 70), hz - h * (0.025 + r * 0.03) - 6, rnd, INK, 2, 6);
    }
  }
  const tx = x + w * 0.84;
  ctx.fillStyle = INK;
  ctx.fillRect(tx - 36, hz - h * 0.38, 72, h * 0.1);
  ctx.beginPath();
  ctx.moveTo(tx - 52, hz - h * 0.38);
  ctx.lineTo(tx, hz - h * 0.45);
  ctx.lineTo(tx + 52, hz - h * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(tx - 28, hz - h * 0.28);
  ctx.lineTo(tx - 44, hz);
  ctx.moveTo(tx + 28, hz - h * 0.28);
  ctx.lineTo(tx + 44, hz);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(tx - 38, hz - h * 0.2);
  ctx.lineTo(tx + 38, hz - h * 0.1);
  ctx.moveTo(tx + 38, hz - h * 0.2);
  ctx.lineTo(tx - 38, hz - h * 0.1);
  ctx.stroke();
  const fog = ctx.createLinearGradient(0, hz - h * 0.14, 0, hz + h * 0.06);
  fog.addColorStop(0, 'rgba(236,227,210,0)');
  fog.addColorStop(0.5, 'rgba(236,227,210,0.28)');
  fog.addColorStop(1, 'rgba(236,227,210,0)');
  ctx.fillStyle = fog;
  ctx.fillRect(x, hz - h * 0.14, w, h * 0.2);

  barbedWire(ctx, x - 10, y + h * 0.1, x + w + 10, y + h * 0.2, rnd, INK, 3.4, 14);
  barbedWire(ctx, x - 10, y + h * 0.17, x + w + 10, y + h * 0.1, rnd, INK, 3.4, 18);
  ctx.restore();
  inkFrame(ctx, x, y, w, h, rnd, 7);
}

export function drawDesk(ctx: Ctx, x: number, y: number, w: number, h: number, rnd: Rnd): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, w, h);
  hatch(ctx, x, y, w, h, 52, 7, 1.6, rnd, { color: CHARCOAL, alpha: 0.9 });
  const lx = x + w * 0.78;
  const cone = ctx.createLinearGradient(lx, y, lx - w * 0.2, y + h * 0.8);
  cone.addColorStop(0, 'rgba(243,236,220,0.98)');
  cone.addColorStop(1, 'rgba(226,214,188,0.78)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(lx - 30, y);
  ctx.lineTo(lx + 30, y);
  ctx.lineTo(x + w * 0.95, y + h * 0.92);
  ctx.lineTo(x + w * 0.2, y + h * 0.92);
  ctx.closePath();
  ctx.fill();
  hatch(ctx, x, y + h * 0.5, w, h * 0.5, -60, 12, 1.4, rnd, { color: CHARCOAL, alpha: 0.3 });
  ctx.fillStyle = INK;
  ctx.fillRect(lx - 70, y, 140, 26);
  ctx.beginPath();
  ctx.moveTo(lx - 70, y + 26);
  ctx.lineTo(lx + 70, y + 26);
  ctx.lineTo(lx + 30, y);
  ctx.lineTo(lx - 30, y);
  ctx.fill();

  ctx.save();
  ctx.translate(x + w * 0.5, y + h * 0.7);
  ctx.rotate(-0.06);
  ctx.fillStyle = '#d6cbb4';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  for (const sg of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.17);
    ctx.lineTo(sg * w * 0.34, -h * 0.2);
    ctx.lineTo(sg * w * 0.34, h * 0.18);
    ctx.lineTo(0, h * 0.2);
    ctx.closePath();
    ctx.fillStyle = sg < 0 ? '#e6dcc6' : '#ece3d2';
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(22,19,17,0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      const ly = -h * 0.14 + i * (h * 0.019);
      ctx.beginPath();
      ctx.moveTo(sg * 20, ly);
      for (let k = 1; k <= 8; k++) ctx.lineTo(sg * (20 + k * ((w * 0.3) / 8)), ly + (rnd() - 0.5) * 7);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.save();
  ctx.translate(w * 0.12, -h * 0.02);
  ctx.rotate(0.12);
  drawMouseProfile(ctx, 0, 0, h * 0.14, 0, rnd, { fill: 'rgba(22,19,17,0.82)', fine: true });
  ctx.restore();
  ctx.restore();

  ctx.save();
  ctx.translate(x + w * 0.64, y + h * 0.46);
  ctx.rotate(-0.55);
  ctx.fillStyle = CHARCOAL;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.07);
  ctx.bezierCurveTo(w * 0.12, -h * 0.12, w * 0.3, -h * 0.1, w * 0.4, -h * 0.04);
  ctx.lineTo(w * 0.4, h * 0.22);
  ctx.lineTo(w * 0.1, h * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.clip();
  hatch(ctx, 0, -h * 0.1, w * 0.4, h * 0.34, 80, 7, 1.2, rnd, { color: PAPER, alpha: 0.2 });
  ctx.restore();
  ctx.fillStyle = '#e4d3b5';
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.065);
  ctx.bezierCurveTo(-w * 0.03, -h * 0.01, -w * 0.02, h * 0.06, w * 0.03, h * 0.08);
  ctx.bezierCurveTo(w * 0.08, h * 0.09, w * 0.1, h * 0.02, w * 0.09, -h * 0.05);
  ctx.bezierCurveTo(w * 0.07, -h * 0.09, w * 0.02, -h * 0.09, 0, -h * 0.065);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-w * 0.005, -h * 0.045 + i * h * 0.03);
    ctx.quadraticCurveTo(-w * 0.04, -h * 0.03 + i * h * 0.03, -w * 0.045, h * 0.0 + i * h * 0.03);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(x + w * 0.57, y + h * 0.62);
  ctx.rotate(-0.55);
  ctx.fillStyle = '#6b4a2b';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-w * 0.2, -6);
  ctx.lineTo(w * 0.1, -4);
  ctx.lineTo(w * 0.1, 4);
  ctx.lineTo(-w * 0.2, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#b8924a';
  ctx.fillRect(-w * 0.215, -5, 14, 10);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(-w * 0.215, -5);
  ctx.lineTo(-w * 0.255, 0);
  ctx.lineTo(-w * 0.215, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  photoFrame(ctx, x + w * 0.04, y + h * 0.05, w * 0.2, h * 0.27, -0.07, rnd, (px, py, pw, ph) => {
    ctx.fillStyle = '#cfc3aa';
    ctx.fillRect(px, py, pw, ph);
    hatch(ctx, px, py, pw, ph, 60, 6, 1.1, rnd, { color: CHARCOAL, alpha: 0.6 });
    drawAnimalFront(ctx, 'mouse', px + pw / 2, py + ph * 0.52, pw * 0.3, rnd, { fine: true });
    ctx.fillStyle = CHARCOAL;
    ctx.fillRect(px + pw * 0.2, py + ph * 0.82, pw * 0.6, ph * 0.2);
  }, 'top');
  ctx.fillStyle = OXBLOOD;
  ctx.beginPath();
  ctx.arc(x + w * 0.14, y + h * 0.065, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = `700 ${Math.round(h * 0.075)}px ${FONT_HAND}`;
  ctx.textAlign = 'center';
  ctx.save();
  ctx.translate(x + w * 0.14, y + h * 0.37);
  ctx.rotate(-0.07);
  ctx.fillStyle = PAPER_LIGHT;
  ctx.fillText('Richieu', 0, 0);
  ctx.restore();
  ctx.restore();
  inkFrame(ctx, x, y, w, h, rnd, 7);
}

function stampPerf(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.fillStyle = PAPER;
  const nx = Math.round(w / (r * 2.6));
  const ny = Math.round(h / (r * 2.6));
  for (let i = 0; i <= nx; i++) {
    for (const yy of [y, y + h]) {
      ctx.beginPath();
      ctx.arc(x + (i * w) / nx, yy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (let j = 0; j <= ny; j++) {
    for (const xx of [x, x + w]) {
      ctx.beginPath();
      ctx.arc(xx, y + (j * h) / ny, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawEmblem(ctx: Ctx, kind: AnimalKind, x: number, y: number, w: number, h: number, rnd: Rnd): void {
  ctx.save();
  ctx.shadowColor = 'rgba(30,20,10,0.3)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#F4EEDF';
  ctx.fillRect(x, y, w, h);
  ctx.shadowColor = 'transparent';
  const m = 18;
  const ix = x + m;
  const iy = y + m;
  const iw = w - 2 * m;
  const ih = h - 2 * m;
  ctx.fillStyle = kind === 'cat' ? '#bfb29a' : kind === 'pig' ? '#cdbfa3' : '#d6cbb4';
  ctx.fillRect(ix, iy, iw, ih);
  ctx.save();
  ctx.beginPath();
  ctx.rect(ix, iy, iw, ih);
  ctx.clip();
  hatch(ctx, ix, iy, iw, ih, kind === 'cat' ? 50 : 62, 7, 1.6, rnd, { color: CHARCOAL, alpha: 0.55 });
  hatch(ctx, ix, iy, iw, ih, -40, 10, 1.3, rnd, { color: INK, alpha: 0.4 });
  ctx.fillStyle = 'rgba(243,236,220,0.55)';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h * 0.5, iw * 0.42, 0, Math.PI * 2);
  ctx.fill();
  drawAnimalFront(ctx, kind, x + w / 2, y + h * (kind === 'cat' ? 0.56 : 0.5), iw * 0.3, rnd);
  ctx.restore();
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.strokeRect(ix, iy, iw, ih);
  ctx.strokeStyle = OXBLOOD;
  ctx.lineWidth = 2;
  ctx.strokeRect(ix + 8, iy + 8, iw - 16, ih - 16);
  stampPerf(ctx, x, y, w, h, 7);
  ctx.restore();
}

export function drawMaskElastic(ctx: Ctx, x: number, y: number, w: number, h: number, rnd: Rnd): void {
  ctx.save();
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, w * 0.4, h * 0.46, 0, 0, Math.PI * 2);
  ctx.setLineDash([2, 6]);
  ctx.stroke();
  ctx.setLineDash([]);
  drawAnimalFront(ctx, 'mouse', cx, cy + 4, h * 0.34, rnd, { fine: true, maskHollow: true, fill: '#d9cdb5' });
  ctx.strokeStyle = OXBLOOD;
  ctx.lineWidth = 3;
  for (const sg of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + sg * h * 0.26, cy - h * 0.04);
    ctx.bezierCurveTo(cx + sg * w * 0.45, cy - h * 0.2, cx + sg * w * 0.5, cy + h * 0.25, cx + sg * w * 0.34, cy + h * 0.4);
    ctx.stroke();
  }
  ctx.restore();
}

export interface BalloonOpts {
  jagged?: boolean;
  font?: (s: number) => string;
  size?: number;
  tail?: [number, number];
}

export function balloon(ctx: Ctx, x: number, y: number, w: number, h: number, text: string, rnd: Rnd, o: BalloonOpts = {}): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = PAPER_LIGHT;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.beginPath();
  if (o.jagged) {
    const n = 22;
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2;
      const r = i % 2 ? 0.82 : 1.12;
      const px = cx + Math.cos(a) * (w / 2) * r;
      const py = cy + Math.sin(a) * (h / 2) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else {
    ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
  if (o.tail) {
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.14, cy + h * 0.38);
    ctx.lineTo(o.tail[0], o.tail[1]);
    ctx.lineTo(cx + w * 0.06, cy + h * 0.44);
    ctx.closePath();
    ctx.fillStyle = PAPER_LIGHT;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.12, cy + h * 0.36);
    ctx.lineTo(cx + w * 0.04, cy + h * 0.4);
    ctx.strokeStyle = PAPER_LIGHT;
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  const f = o.font ?? ((s: number) => `italic 500 ${s}px ${FONT_SERIF}`);
  const inset = o.jagged ? 0.62 : 0.76;
  fitText(ctx, text, x + (w * (1 - inset)) / 2, y + (h * (1 - inset)) / 2, w * inset, h * inset, {
    font: f,
    maxSize: o.size ?? 40,
    minSize: 16,
    lineRatio: 1.15,
    color: INK,
    align: 'center',
  });
  ctx.restore();
}

function figure(ctx: Ctx, cx: number, baseY: number, s: number, back: boolean, rnd: Rnd, color = INK): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.5, baseY);
  ctx.bezierCurveTo(cx - s * 0.55, baseY - s * 0.9, cx - s * 0.45, baseY - s * 1.15, cx - s * 0.12, baseY - s * 1.25);
  ctx.lineTo(cx + s * 0.12, baseY - s * 1.25);
  ctx.bezierCurveTo(cx + s * 0.45, baseY - s * 1.15, cx + s * 0.55, baseY - s * 0.9, cx + s * 0.5, baseY);
  ctx.closePath();
  ctx.fill();
  const hy = baseY - s * 1.5;
  ctx.beginPath();
  ctx.ellipse(cx, hy, s * 0.22, s * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const sg of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + sg * s * 0.24, hy - s * 0.22, s * 0.17, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!back) {
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.18, hy);
    ctx.lineTo(cx + s * 0.5, hy + s * 0.1);
    ctx.lineTo(cx + s * 0.2, hy + s * 0.2);
    ctx.fill();
  }
  ctx.restore();
  rnd();
}

export function drawComicPanel(ctx: Ctx, index: 0 | 1 | 2, text: string, x: number, y: number, w: number, h: number, rnd: Rnd): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  if (index === 0) {
    ctx.fillStyle = '#e9dfca';
    ctx.fillRect(x, y, w, h);
    hatch(ctx, x, y, w, h * 0.5, 60, 10, 1.3, rnd, { color: CHARCOAL, alpha: 0.4 });
    ctx.fillStyle = CHARCOAL;
    ctx.fillRect(x, y + h * 0.82, w, h * 0.18);
    hatch(ctx, x, y + h * 0.82, w, h * 0.18, 25, 7, 1.4, rnd, { color: INK });
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.62, y);
    ctx.lineTo(x + w * 0.62, y + h * 0.82);
    ctx.stroke();
    figure(ctx, x + w * 0.24, y + h * 0.86, h * 0.36, false, rnd);
    ctx.fillStyle = PAPER_LIGHT;
    ctx.save();
    ctx.translate(x + w * 0.31, y + h * 0.6);
    ctx.rotate(-0.12);
    ctx.fillRect(0, 0, h * 0.14, h * 0.18);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(0, 0, h * 0.14, h * 0.18);
    ctx.beginPath();
    ctx.moveTo(h * 0.025, 0);
    ctx.lineTo(h * 0.025, h * 0.18);
    ctx.stroke();
    ctx.restore();
    figure(ctx, x + w * 0.8, y + h * 0.86, h * 0.4, true, rnd, '#0c0a09');
    balloon(ctx, x + w * 0.05, y + h * 0.04 + 6, w * 0.52, h * 0.3, text, rnd, { tail: [x + w * 0.22, y + h * 0.42], size: 42 });
  } else if (index === 1) {
    ctx.fillStyle = INK;
    ctx.fillRect(x, y, w, h);
    hatch(ctx, x, y, w, h, 48, 8, 1.4, rnd, { color: CHARCOAL, alpha: 0.8 });
    const fx = x + w * 0.5;
    const fy = y + h * 0.84;
    const glow = ctx.createRadialGradient(fx, fy - h * 0.15, 10, fx, fy - h * 0.15, h * 0.62);
    glow.addColorStop(0, 'rgba(255,226,170,0.95)');
    glow.addColorStop(0.45, 'rgba(236,227,210,0.55)');
    glow.addColorStop(1, 'rgba(236,227,210,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = PAPER_LIGHT;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.translate(fx + (i - 1) * w * 0.12, fy - i * 4);
      ctx.rotate((i - 1) * 0.28);
      ctx.beginPath();
      ctx.moveTo(-w * 0.14, 0);
      ctx.lineTo(0, -h * 0.06);
      ctx.lineTo(w * 0.14, 0);
      ctx.lineTo(w * 0.14, h * 0.05);
      ctx.lineTo(-w * 0.14, h * 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    for (let k = 0; k < 7; k++) {
      const bx = fx + (k - 3) * w * 0.07;
      const fh = h * (0.2 + 0.16 * Math.sin(k * 1.3 + 1) ** 2 + (k === 3 ? 0.14 : 0));
      ctx.beginPath();
      ctx.moveTo(bx - w * 0.04, fy);
      ctx.bezierCurveTo(bx - w * 0.06, fy - fh * 0.5, bx + w * 0.01, fy - fh * 0.6, bx - w * 0.005, fy - fh);
      ctx.bezierCurveTo(bx + w * 0.05, fy - fh * 0.62, bx + w * 0.07, fy - fh * 0.3, bx + w * 0.04, fy);
      ctx.closePath();
      const fg = ctx.createLinearGradient(0, fy, 0, fy - fh);
      fg.addColorStop(0, '#fff3cf');
      fg.addColorStop(0.6, '#ece3d2');
      fg.addColorStop(1, '#d9b98a');
      ctx.fillStyle = fg;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(236,227,210,0.7)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      const sx = fx + (k - 1) * w * 0.14;
      ctx.moveTo(sx, y + h * 0.4);
      for (let j = 1; j <= 7; j++) ctx.lineTo(sx + Math.sin(j * 1.2 + k) * 24 * (j / 3), y + h * 0.4 - j * h * 0.045);
      ctx.stroke();
    }
    ctx.fillStyle = PAPER_LIGHT;
    ctx.fillRect(x + 12, y + 12, w - 24, h * 0.22);
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.strokeRect(x + 12, y + 12, w - 24, h * 0.22);
    fitText(ctx, text, x + 28, y + 20, w - 56, h * 0.22 - 16, {
      font: (s) => `italic 500 ${s}px ${FONT_SERIF}`,
      maxSize: 40,
      minSize: 16,
      lineRatio: 1.18,
      color: INK,
    });
  } else {
    ctx.fillStyle = '#e1d6bf';
    ctx.fillRect(x, y, w, h);
    hatch(ctx, x, y, w, h * 0.55, 65, 9, 1.3, rnd, { color: CHARCOAL, alpha: 0.4 });
    const hz = y + h * 0.5;
    ctx.fillStyle = INK;
    for (let i = 0; i < 6; i++) {
      const bw = w * (0.1 + (i % 3) * 0.03);
      const bh = h * (0.18 + ((i * 37) % 5) * 0.06);
      ctx.fillRect(x + i * w * 0.2 - 10, hz - bh, bw, bh);
    }
    ctx.fillStyle = '#d4c9b1';
    for (let i = 0; i < 6; i++) ctx.fillRect(x + i * w * 0.2 + 6, hz - h * 0.12 - i * 3, 10, 14);
    ctx.fillStyle = CHARCOAL;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, hz);
    ctx.lineTo(x + w, hz + h * 0.04);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
    hatch(ctx, x, hz, w, y + h - hz, 14, 8, 1.6, rnd, { color: INK });
    hatch(ctx, x, hz, w, y + h - hz, -50, 14, 1.2, rnd, { color: PAPER, alpha: 0.2 });
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.4;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(x + w * (0.1 + i * 0.2), y + h);
      ctx.lineTo(x + w * (0.4 + i * 0.07), hz + 8);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    figure(ctx, x + w * 0.74, y + h * 0.9, h * 0.34, true, rnd, '#0c0a09');
    balloon(ctx, x + w * 0.1, y + h * 0.05, w * 0.58, h * 0.4, text, rnd, {
      jagged: true,
      font: (s) => `${s}px ${FONT_DISPLAY}`,
      size: 88,
      tail: [x + w * 0.7, y + h * 0.5],
    });
  }
  ctx.restore();
  inkFrame(ctx, x, y, w, h, rnd, 7);
}

export function drawClosing(ctx: Ctx, x: number, y: number, w: number, h: number, rnd: Rnd): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, w, h);
  hatch(ctx, x, y, w, h, 50, 6, 1.6, rnd, { color: CHARCOAL });
  hatch(ctx, x, y, w, h, -50, 8, 1.4, rnd, { color: CHARCOAL, alpha: 0.8 });
  hatch(ctx, x, y, w, h, 8, 10, 1.2, rnd, { color: CHARCOAL, alpha: 0.6 });
  const shaft = ctx.createLinearGradient(x + w, y, x, y + h);
  shaft.addColorStop(0, 'rgba(255,238,200,0.96)');
  shaft.addColorStop(0.55, 'rgba(236,227,210,0.92)');
  shaft.addColorStop(1, 'rgba(226,205,160,0.55)');
  ctx.fillStyle = shaft;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.62, y);
  ctx.lineTo(x + w * 1.0, y);
  ctx.lineTo(x + w * 0.4, y + h);
  ctx.lineTo(x - w * 0.02, y + h);
  ctx.closePath();
  ctx.fill();
  hatch(ctx, x, y, w, h, -50, 14, 1.0, rnd, { color: INK, alpha: 0.22 });

  ctx.save();
  ctx.translate(x + w * 0.45, y + h * 0.58);
  ctx.rotate(-0.1);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  for (const sg of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.2);
    ctx.lineTo(sg * w * 0.3, -h * 0.24);
    ctx.lineTo(sg * w * 0.3, h * 0.2);
    ctx.lineTo(0, h * 0.24);
    ctx.closePath();
    ctx.fillStyle = sg < 0 ? '#e8dec8' : '#f1e9d6';
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(22,19,17,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const ly = -h * 0.15 + i * (h * 0.032);
      ctx.beginPath();
      ctx.moveTo(sg * 16, ly);
      const len = i < 7 || sg > 0 ? 1 : 0.4 + rnd() * 0.3;
      for (let k = 1; k <= 8; k++) ctx.lineTo(sg * (16 + k * ((w * 0.26) / 8) * (sg > 0 ? 0.6 * (i < 8 ? 1 : 0.2) + 0.1 : len)), ly + (rnd() - 0.5) * 6);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(x + w * 0.52, y + h * 0.55);
  ctx.rotate(-0.62);
  ctx.fillStyle = '#1d1a18';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-w * 0.22, -12, w * 0.4, 24, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#b8924a';
  ctx.fillRect(-w * 0.04, -12, 12, 24);
  ctx.fillRect(w * 0.12, -11, 8, 22);
  ctx.fillStyle = '#c9a45a';
  ctx.beginPath();
  ctx.moveTo(w * 0.18, -10);
  ctx.lineTo(w * 0.26, 0);
  ctx.lineTo(w * 0.18, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = PAPER;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.moveTo(-w * 0.2, -6);
  ctx.lineTo(w * 0.1, -6);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  inkFrame(ctx, x, y, w, h, rnd, 7);
}

/* ----------------------------------------------------------------- cover */

export function drawCoverArt(ctx: Ctx, W: number, H: number, rnd: Rnd): void {
  ctx.save();
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    ctx.strokeStyle = `rgba(236,227,210,${0.03 + rnd() * 0.09})`;
    ctx.lineWidth = 0.6 + rnd() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 120, y + (rnd() - 0.5) * 30);
    ctx.stroke();
  }
  speckle(ctx, 0, 0, W, H, 1800, rnd, PAPER, 1.6, 0.22);
  barbedWire(ctx, -20, 520, W + 20, 330, rnd, 'rgba(236,227,210,0.55)', 3, 10);
  barbedWire(ctx, -20, 600, W + 20, 460, rnd, 'rgba(236,227,210,0.35)', 3, 20);

  const px = 124;
  const py = 700;
  const pw = 1312;
  const ph = 1010;
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, pw, ph);
  ctx.clip();
  const wall = ctx.createRadialGradient(px + pw * 0.62, py + ph * 0.3, 40, px + pw * 0.62, py + ph * 0.3, pw * 0.85);
  wall.addColorStop(0, '#f1e9d6');
  wall.addColorStop(0.6, '#d3c7ae');
  wall.addColorStop(1, '#8f8470');
  ctx.fillStyle = wall;
  ctx.fillRect(px, py, pw, ph);
  hatch(ctx, px, py, pw, ph, 0, 11, 1.2, rnd, { color: CHARCOAL, alpha: 0.18 });
  hatch(ctx, px, py, pw, ph, 55, 8, 1.8, rnd, { lwFn: (t) => 2.6 * Math.max(0, 0.7 - t) });
  hatch(ctx, px, py, pw, ph, -55, 8, 1.8, rnd, { lwFn: (t) => 2.4 * Math.max(0, t - 0.45) });

  ctx.save();
  ctx.translate(0, 120);
  ctx.fillStyle = 'rgba(12,10,9,0.94)';
  ctx.beginPath();
  ctx.moveTo(px + 620, py + 380);
  ctx.lineTo(px + 690, py + 30);
  ctx.lineTo(px + 890, py + 235);
  ctx.quadraticCurveTo(px + 1010, py + 190, px + 1130, py + 235);
  ctx.lineTo(px + 1310, py + 20);
  ctx.lineTo(px + 1380, py + 380);
  ctx.bezierCurveTo(px + 1450, py + 540, px + 1260, py + 670, px + 1000, py + 650);
  ctx.bezierCurveTo(px + 740, py + 630, px + 570, py + 520, px + 620, py + 380);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e9dcbc';
  for (const ex of [px + 880, px + 1130]) {
    ctx.beginPath();
    ctx.moveTo(ex - 52, py + 410);
    ctx.quadraticCurveTo(ex, py + 370, ex + 52, py + 410);
    ctx.quadraticCurveTo(ex, py + 442, ex - 52, py + 410);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillRect(ex - 4, py + 382, 8, 56);
    ctx.fillStyle = '#e9dcbc';
  }
  ctx.strokeStyle = 'rgba(12,10,9,0.85)';
  ctx.lineCap = 'round';
  const whiskerSrc: [number, number][] = [[px + 640, py + 470], [px + 650, py + 520], [px + 680, py + 570], [px + 720, py + 610]];
  const whiskerEnd: [number, number][] = [[px - 20, py + 400], [px - 30, py + 520], [px + 10, py + 650], [px + 90, py + 780]];
  whiskerSrc.forEach(([sx, sy], i) => {
    ctx.lineWidth = 7 - i;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo((sx + whiskerEnd[i][0]) / 2, (sy + whiskerEnd[i][1]) / 2 - 30, whiskerEnd[i][0], whiskerEnd[i][1]);
    ctx.stroke();
  });
  ctx.restore();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, pw, ph);
  ctx.clip();
  const mx = px + 420;
  const my = py + 640;
  ctx.fillStyle = CHARCOAL;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  const coat = () => {
    ctx.beginPath();
    ctx.moveTo(px - 10, py + ph + 10);
    ctx.lineTo(px + 10, py + ph - 150);
    ctx.bezierCurveTo(px + 100, py + ph - 330, mx - 300, my + 120, mx - 190, my + 40);
    ctx.lineTo(mx + 250, my + 60);
    ctx.bezierCurveTo(mx + 400, my + 140, px + 760, py + ph - 300, px + 820, py + ph + 10);
    ctx.closePath();
  };
  coat();
  ctx.fill();
  ctx.save();
  coat();
  ctx.clip();
  hatch(ctx, px, py + 500, 900, 600, 75, 9, 1.4, rnd, { color: PAPER, alpha: 0.2 });
  hatch(ctx, px, py + 500, 900, 600, -15, 10, 1.8, rnd, { color: INK, alpha: 0.8 });
  ctx.restore();
  ctx.stroke();
  ctx.fillStyle = '#2a2420';
  for (const sg of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(mx - 20 * sg, my + 60);
    ctx.lineTo(mx + sg * 250, my + 20);
    ctx.lineTo(mx + sg * 300, my + 200);
    ctx.lineTo(mx + sg * 60, my + 330);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    hatch(ctx, Math.min(mx, mx + sg * 300), my + 20, 300, 320, 65 * sg, 8, 1.4, rnd, { color: PAPER, alpha: 0.18 });
  }
  ctx.fillStyle = INK;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(mx - 30, my + 380 + i * 90, 14, 0, Math.PI * 2);
    ctx.fill();
  }
  drawMouseProfile(ctx, mx + 10, my - 60, 250, -0.45, rnd, {});
  ctx.restore();
  barbedWire(ctx, px - 10, py + 120, px + pw + 10, py + 20, rnd, INK, 4, 14);
  barbedWire(ctx, px - 10, py + ph - 60, px + pw + 10, py + ph - 150, rnd, INK, 4, -12);
  ctx.restore();
  ctx.strokeStyle = PAPER;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 3;
  ctx.strokeRect(px - 8, py - 8, pw + 16, ph + 16);
  ctx.globalAlpha = 1;
  ctx.restore();
}
