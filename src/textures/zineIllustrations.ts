export type Ctx = CanvasRenderingContext2D;
export type Rnd = () => number;

export const INK = '#161311';
export const CHARCOAL = '#3A342E';
export const OXBLOOD = '#8B231D';
export const CRIMSON = '#a82820';

export const FONT_DISPLAY = "Anton, Impact, 'Arial Narrow', sans-serif";
export const FONT_SERIF = "Newsreader, Georgia, 'Times New Roman', serif";
export const FONT_MONO = "'IBM Plex Mono', 'Courier New', monospace";
export const FONT_TYPE = "'Special Elite', 'Courier New', monospace";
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

interface WrapOpts {
  align?: CanvasTextAlign;
  maxY?: number;
}

/** Draws wrapped text with the current ctx font/fillStyle; y is the top of the first line. Returns the exact bottom (endY). */
export function drawWrappedText(ctx: Ctx, text: string, x: number, y: number, maxW: number, lineH: number, opts: WrapOpts = {}): number {
  const lines = wrapLines(ctx, text, maxW);
  ctx.save();
  ctx.textBaseline = 'top';
  ctx.textAlign = opts.align ?? 'left';
  const ax = opts.align === 'center' ? x + maxW / 2 : opts.align === 'right' ? x + maxW : x;
  const fs = parseFloat(ctx.font.match(/(\d+(\.\d+)?)px/)?.[1] ?? '0');
  let cy = y;
  for (const l of lines) {
    if (opts.maxY !== undefined && cy + lineH > opts.maxY + 0.5) {
      console.warn('[fanzine] text clipped by bounds:', l.slice(0, 40));
      break;
    }
    ctx.fillText(l, ax, cy + (lineH - fs) / 2 - 1);
    cy += lineH;
  }
  ctx.restore();
  return cy;
}

export function measureWrapped(ctx: Ctx, text: string, maxW: number, lineH: number): number {
  return wrapLines(ctx, text, maxW).length * lineH;
}

interface FitOpts {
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
