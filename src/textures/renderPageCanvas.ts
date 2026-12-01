import * as C from '../data/fanzineContent';
import { loadAllImages } from './imageLoader';
import {
  Imgs,
  PrintSurface,
  applyPhysicalPrintFinish,
  createPrintSurface,
  drawArchivalPlate,
  drawFeatheredArt,
  drawFullBleed,
  drawKraftBlock,
  drawRealPaperSheet,
  queueTape,
} from './paperPrintEngine';
import {
  CHARCOAL,
  CRIMSON,
  Ctx,
  FONT_DISPLAY,
  FONT_HAND,
  FONT_MONO,
  FONT_SERIF,
  FONT_TYPE,
  INK,
  OXBLOOD,
  drawWrappedText,
  fitText,
  measureWrapped,
  setLetterSpacing,
  stampBox,
} from './zineIllustrations';

export { drawWrappedText };

export const PAGE_PX_W = 1536;
export const PAGE_PX_H = 2172;
const W = PAGE_PX_W;
const H = PAGE_PX_H;
const OUTER = 76;
const SPINE = 104;
const BOTTOM = 2022;
const CREAM = '#efe6d1';

export interface RenderedFace {
  canvas: HTMLCanvasElement;
  roughness: HTMLCanvasElement;
}

interface Layout {
  x0: number;
  x1: number;
  w: number;
  spineLeft: boolean;
}

function layoutFor(face: number): Layout {
  const spineLeft = face % 2 === 1;
  const x0 = spineLeft ? SPINE : OUTER;
  const x1 = spineLeft ? W - OUTER : W - SPINE;
  return { x0, x1, w: x1 - x0, spineLeft };
}

/* -------------------------------------------------------- text helpers */

const BODY = (s: number): string => `400 ${s}px ${FONT_SERIF}`;
const ITALIC = (s: number): string => `italic 400 ${s}px ${FONT_SERIF}`;

function para(ctx: Ctx, text: string, x: number, y: number, w: number, h: number, o: { max: number; min?: number; ratio?: number; font?: (s: number) => string; color?: string; align?: CanvasTextAlign }): number {
  return fitText(ctx, text, x, y, w, h, { font: o.font ?? BODY, maxSize: o.max, minSize: o.min ?? 18, lineRatio: o.ratio ?? 1.38, color: o.color ?? INK, align: o.align });
}

interface FlowItem {
  label?: string;
  text: string;
}

function flow(ctx: Ctx, items: FlowItem[], x: number, y: number, w: number, bottom: number, max = 34, min = 20, color = INK): number {
  const LABEL_H = 38;
  const GAP = 24;
  let size = max;
  const total = (s: number): number => {
    let t = 0;
    for (const it of items) {
      ctx.font = BODY(s);
      t += measureWrapped(ctx, it.text, w, s * 1.38) + (it.label ? LABEL_H : 0) + GAP;
    }
    return t - GAP;
  };
  while (size > min && total(size) > bottom - y) size -= 0.5;
  let cy = y;
  for (const it of items) {
    if (it.label) {
      ctx.save();
      ctx.font = `600 22px ${FONT_MONO}`;
      setLetterSpacing(ctx, 2);
      ctx.fillStyle = CRIMSON;
      ctx.textBaseline = 'top';
      ctx.fillText(it.label, x, cy);
      ctx.restore();
      cy += LABEL_H;
    }
    ctx.save();
    ctx.font = BODY(size);
    ctx.fillStyle = color;
    cy = drawWrappedText(ctx, it.text, x, cy, w, size * 1.38, { maxY: bottom + 4 }) + GAP;
    ctx.restore();
  }
  return cy - GAP;
}

function kicker(ctx: Ctx, L: Layout, text: string, dark = false): void {
  ctx.save();
  ctx.fillStyle = dark ? '#e6dcc6' : OXBLOOD;
  ctx.font = `600 24px ${FONT_MONO}`;
  setLetterSpacing(ctx, 2.5);
  ctx.textBaseline = 'top';
  ctx.fillText(text, L.x0, 96);
  ctx.strokeStyle = dark ? 'rgba(236,227,210,0.75)' : INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(L.x0, 140);
  ctx.lineTo(L.x1, 140);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(L.x0, 148);
  ctx.lineTo(L.x1, 148);
  ctx.stroke();
  ctx.restore();
}

function title(ctx: Ctx, L: Layout, text: string, y = 168, h = 190, color = INK): number {
  return fitText(ctx, text, L.x0, y, L.w, h, { font: (s) => `${s}px ${FONT_DISPLAY}`, maxSize: 82, minSize: 44, lineRatio: 1.1, color, spacing: 0.6 });
}

function folio(ctx: Ctx, L: Layout, face: number): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(22,19,17,0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(L.x0, 2044);
  ctx.lineTo(L.x1, 2044);
  ctx.stroke();
  ctx.font = `500 20px ${FONT_MONO}`;
  setLetterSpacing(ctx, 2);
  ctx.textBaseline = 'top';
  const num = String(face).padStart(2, '0');
  const left = L.spineLeft;
  ctx.fillStyle = left ? CHARCOAL : OXBLOOD;
  ctx.textAlign = 'left';
  ctx.fillText(left ? 'MAUS: EL SOBREVIVIENTE' : num, L.x0, 2056);
  ctx.fillStyle = left ? OXBLOOD : CHARCOAL;
  ctx.textAlign = 'right';
  ctx.fillText(left ? num : 'MAUS: EL SOBREVIVIENTE', L.x1, 2056);
  ctx.restore();
}

function fitLine(ctx: Ctx, text: string, x: number, y: number, w: number, o: { font: (s: number) => string; max: number; color: string; spacing?: number; align?: CanvasTextAlign }): void {
  ctx.save();
  let s = o.max;
  setLetterSpacing(ctx, o.spacing ?? 0);
  for (; s > 12; s -= 1) {
    ctx.font = o.font(s);
    if (ctx.measureText(text).width <= w) break;
  }
  ctx.font = o.font(s);
  ctx.fillStyle = o.color;
  ctx.textBaseline = 'top';
  ctx.textAlign = o.align ?? 'left';
  ctx.fillText(text, o.align === 'center' ? x + w / 2 : x, y);
  ctx.restore();
}

function pullQuote(ctx: Ctx, x: number, y: number, w: number, h: number, text: string, max = 42, color = INK, bar = CRIMSON): void {
  ctx.save();
  ctx.fillStyle = bar;
  ctx.fillRect(x, y, 8, h);
  ctx.restore();
  fitText(ctx, text, x + 30, y + 4, w - 36, h - 8, { font: (s) => `italic 500 ${s}px ${FONT_SERIF}`, maxSize: max, minSize: 22, lineRatio: 1.24, color });
}

function hair(ctx: Ctx, x0: number, x1: number, y: number, color = 'rgba(22,19,17,0.55)', lw = 1.2): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x1, y);
  ctx.stroke();
  ctx.restore();
}


interface DropOpts {
  max: number;
  min?: number;
  ratio?: number;
}

/** Two paragraphs, the first opened by an oversized crimson drop cap. Returns the end Y. */
function dropCapColumn(ctx: Ctx, p1: string, p2: string, x: number, y: number, w: number, h: number, o: DropOpts): number {
  const ratio = o.ratio ?? 1.38;
  const first = p1[0];
  const rest = p1.slice(1);
  const layout = (size: number): { lines: string[]; capW: number; lh: number } => {
    const lh = size * ratio;
    ctx.font = `${lh * 3 * 1.05}px ${FONT_DISPLAY}`;
    const capW = ctx.measureText(first).width + 18;
    ctx.font = BODY(size);
    const words = rest.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let line = '';
    for (const wd of words) {
      const maxW = lines.length < 3 ? w - capW : w;
      const t = line ? `${line} ${wd}` : wd;
      if (ctx.measureText(t).width <= maxW || !line) line = t;
      else {
        lines.push(line);
        line = wd;
      }
    }
    if (line) lines.push(line);
    return { lines, capW, lh };
  };
  let size = o.max;
  const total = (sz: number): number => {
    const L1 = layout(sz);
    ctx.font = BODY(sz);
    return L1.lines.length * L1.lh + 22 + measureWrapped(ctx, p2, w, sz * ratio);
  };
  while (size > (o.min ?? 20) && total(size) > h) size -= 0.5;
  const { lines, capW, lh } = layout(size);
  ctx.save();
  ctx.font = `${lh * 3 * 1.05}px ${FONT_DISPLAY}`;
  ctx.fillStyle = CRIMSON;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(first, x - 2, y + lh * 2.55);
  ctx.font = BODY(size);
  ctx.fillStyle = INK;
  ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, i < 3 ? x + capW : x, y + i * lh + (lh - size) / 2 - 1));
  const end = y + lines.length * lh + 22;
  ctx.restore();
  ctx.save();
  ctx.font = BODY(size);
  ctx.fillStyle = INK;
  const e2 = drawWrappedText(ctx, p2, x, end, w, lh);
  ctx.restore();
  return e2;
}

function badge(ctx: Ctx, x: number, y: number, text: string, size = 22): number {
  ctx.save();
  ctx.font = `500 ${size}px ${FONT_TYPE}`;
  setLetterSpacing(ctx, 2.5);
  const w = ctx.measureText(text).width + 40;
  ctx.fillStyle = CRIMSON;
  ctx.fillRect(x, y, w, size + 24);
  ctx.fillStyle = '#f6ecd6';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 20, y + (size + 24) / 2 + 1);
  ctx.restore();
  return w;
}

function darkBand(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.3)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#171513';
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/* ----------------------------------------------------------------- faces */

const CREAM_INK = '#e9dfc9';

function face1(S: PrintSurface): void {
  const c = S.ctx;
  const L = layoutFor(1);
  drawRealPaperSheet(S, 'cover', true);
  const cx = L.x0 + L.w / 2;
  drawFeatheredArt(S, 'maus-cover-complete', cx, 600, 1120, { sx: 0, sy: 0.32, sw: 1, sh: 0.68 }, 'warm-print', '20,18,16', 270);
  c.save();
  setLetterSpacing(c, 8);
  let fs = 560;
  for (; fs > 200; fs -= 6) {
    c.font = `${fs}px ${FONT_DISPLAY}`;
    const m = c.measureText(C.cover.masthead);
    if (m.width <= L.w - 20 && m.actualBoundingBoxAscent + m.actualBoundingBoxDescent <= 400) break;
  }
  c.font = `${fs}px ${FONT_DISPLAY}`;
  const mm = c.measureText(C.cover.masthead);
  c.textAlign = 'center';
  c.fillStyle = '#b8261e';
  c.fillText(C.cover.masthead, cx + 4, 110 + mm.actualBoundingBoxAscent);
  c.restore();
  hair(c, L.x0, L.x1, 556, 'rgba(236,227,210,0.65)', 1.4);
  fitLine(c, C.cover.banner, L.x0, 578, L.w, { font: (s) => `${s}px ${FONT_DISPLAY}`, max: 64, color: CREAM, spacing: 16, align: 'center' });
  hair(c, L.x0, L.x1, 664, 'rgba(236,227,210,0.65)', 1.4);
  fitLine(c, C.cover.stamp, L.x0, 680, L.w, { font: (s) => `500 ${s}px ${FONT_MONO}`, max: 25, color: '#d8806f', spacing: 4, align: 'center' });
  hair(c, L.x0, L.x1, 1736, 'rgba(236,227,210,0.5)', 1.2);
  fitText(c, C.cover.subline, L.x0, 1756, 880, 90, { font: (s) => `italic 400 ${s}px ${FONT_SERIF}`, maxSize: 38, minSize: 22, lineRatio: 1.22, color: CREAM });
  c.save();
  c.textBaseline = 'top';
  c.fillStyle = CREAM;
  c.font = `600 44px ${FONT_SERIF}`;
  c.fillText(C.cover.footer[0], L.x0, 1862);
  c.font = `500 28px ${FONT_MONO}`;
  setLetterSpacing(c, 1);
  c.fillStyle = '#d3c8b0';
  c.fillText(C.cover.footer[1], L.x0, 1930);
  c.font = `500 23px ${FONT_MONO}`;
  c.fillText(C.cover.footer[2], L.x0, 1978);
  c.restore();
  drawArchivalPlate(S, 'colegio-antuquenu', L.x1 - 250, 1872, 250, 0, { grade: 'archival-bw', margin: 0, borderColor: 'rgba(236,227,210,0.7)', flat: true });
}

function face2(S: PrintSurface): void {
  const c = S.ctx;
  const L = layoutFor(2);
  const d = C.intro;
  drawRealPaperSheet(S, 'interior', false);
  drawFullBleed(S, 'sosnowiec-ghetto', 0, 0, W, 640, {
    crop: { sx: 0, sy: 0.2, sw: 1, sh: 0.7 },
    grade: 'archival-bw',
    fadeColor: '16,14,12',
    fadeTop: 300,
    fadeBottom: 400,
    fadeTopAlpha: 0.92,
    fadeBottomAlpha: 0.96,
  });
  kicker(c, L, d.kicker, true);
  title(c, L, d.title, 400, 200, '#f6f0e2');
  c.save();
  c.font = `500 19px ${FONT_MONO}`;
  c.fillStyle = '#cbbfa6';
  c.textAlign = 'right';
  c.textBaseline = 'top';
  c.fillText('FIG. 01 · Gueto de Sosnowiec, Polonia', L.x1, 612);
  c.restore();
  const lw = 410;
  const a = drawArchivalPlate(S, 'art-spiegelman', L.x0, 690, lw, 380, { crop: { sx: 0, sy: 0.04, sw: 1, sh: 0.7 }, grade: 'archival-bw', margin: 0, fig: 'FIG. 02 · Art Spiegelman' });
  drawArchivalPlate(S, 'cassette-1968', L.x0, a.bottom + 26, lw, 290, { grade: 'warm-print', margin: 0, fig: 'FIG. 03 · Grabadora Philips, 1968' });
  dropCapColumn(c, d.p1, d.p2, L.x0 + lw + 44, 690, L.w - lw - 44, 880, { max: 36 });
  const ly = 1690;
  hair(c, L.x0, L.x1, ly, INK, 2);
  const colW = L.w / d.timeline.length;
  d.timeline.forEach((t, i) => {
    const x = L.x0 + colW * (i + 0.5);
    fitLine(c, t.year, x - colW / 2, ly - 54, colW, { font: (s) => `${s}px ${FONT_DISPLAY}`, max: 38, color: INK, spacing: 1, align: 'center' });
    c.fillStyle = CRIMSON;
    c.beginPath();
    c.arc(x, ly, 9, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#ede6d8';
    c.lineWidth = 3;
    c.stroke();
    c.save();
    c.font = ITALIC(22);
    c.fillStyle = CHARCOAL;
    drawWrappedText(c, t.text, x - colW / 2 + 10, ly + 18, colW - 20, 27, { align: 'center' });
    c.restore();
  });
  darkBand(c, L.x0, 1808, L.w, 204);
  c.fillStyle = CRIMSON;
  c.fillRect(L.x0, 1808, 10, 204);
  fitLine(c, d.clippingLabel, L.x0 + 40, 1832, L.w - 80, { font: (s) => `600 ${s}px ${FONT_MONO}`, max: 22, color: '#d8503f', spacing: 3 });
  fitText(c, d.clipping, L.x0 + 40, 1874, L.w - 80, 124, { font: (s) => `italic 500 ${s}px ${FONT_SERIF}`, maxSize: 38, minSize: 20, lineRatio: 1.26, color: CREAM });
  folio(c, L, 2);
}

function face3(S: PrintSurface): void {
  const c = S.ctx;
  const L = layoutFor(3);
  const d = C.characters;
  drawRealPaperSheet(S, 'interior', true);
  kicker(c, L, d.kicker);
  title(c, L, d.title, 168, 170);
  const cw = 650;
  const xs = [L.x0, L.x1 - cw];
  const v = drawArchivalPlate(S, 'maus-vladek-tattoo', xs[0], 372, cw, 0, { crop: { sx: 0.31, sy: 0, sw: 0.69, sh: 1 }, grade: 'comic-ink', margin: 0, fig: 'FIG. 04 · Vladek mostrando su tatuaje (175113)' });
  const ah = v.ih;
  const aw = ah * (402 / 579);
  drawArchivalPlate(S, 'maus-vladek-anja', xs[1] + (cw - aw) / 2, 372, aw, ah, { grade: 'comic-ink', margin: 0, fig: 'FIG. 05 · Vladek y Anja sin adónde ir · Sosnowiec', captionAlign: 'left' });
  const top = Math.max(v.bottom, 372 + ah + 60) + 26;
  [d.vladek, d.anja].forEach((p, i) => {
    const x = xs[i];
    c.save();
    c.font = `230px ${FONT_DISPLAY}`;
    c.fillStyle = 'rgba(168,40,32,0.14)';
    c.textAlign = 'right';
    c.textBaseline = 'top';
    c.fillText(i ? '02' : '01', x + cw + 6, top - 56);
    c.restore();
    fitLine(c, p.name, x, top, cw, { font: (s) => `${s}px ${FONT_DISPLAY}`, max: 44, color: INK, spacing: 1 });
    fitLine(c, p.tag, x, top + 58, cw, { font: (s) => `600 ${s}px ${FONT_MONO}`, max: 22, color: CRIMSON, spacing: 3 });
    hair(c, x, x + cw, top + 96, INK, 1.4);
    para(c, p.body, x, top + 112, cw, 1700 - (top + 112), { max: 31, min: 20, ratio: 1.36 });
  });
  pullQuote(c, L.x0, 1722, L.w, 112, d.vladek.quote, 44);
  drawKraftBlock(S, L.x0, 1860, L.w, 150, {
    content: (cc, w, h) => {
      cc.save();
      cc.translate(40, 20);
      fitText(cc, d.note, 0, 0, w - 130, h - 44, { font: (s) => `500 ${s}px ${FONT_HAND}`, maxSize: 44, minSize: 22, lineRatio: 1.15, color: '#33322f' });
      cc.restore();
    },
  });
  folio(c, L, 3);
}

const BAND = 940;

function face4(S: PrintSurface): void {
  const c = S.ctx;
  const L = layoutFor(4);
  const d = C.holocaust;
  drawRealPaperSheet(S, 'interior', false);
  drawFullBleed(S, 'auschwitz-tracks', 0, 0, W, BAND, {
    crop: { sx: 0, sy: 0.05, sw: 1, sh: 0.9 },
    grade: 'archival-bw',
    fadeColor: '16,14,12',
    fadeTop: 460,
    fadeTopAlpha: 0.95,
    fadeBottom: 120,
    fadeBottomAlpha: 0.35,
  });
  kicker(c, L, d.kicker, true);
  badge(c, L.x0, 176, d.stamp);
  title(c, L, d.title, 250, 110, '#f6f0e2');
  c.save();
  c.font = `500 19px ${FONT_MONO}`;
  c.fillStyle = '#e1d7c0';
  c.textAlign = 'right';
  c.textBaseline = 'top';
  c.fillText('FIG. 06 · Vías hacia Auschwitz-Birkenau', L.x1, BAND - 36);
  c.restore();
  const lw = 830;
  const rx = L.x0 + lw + 34;
  const rw = L.w - lw - 34;
  const y0 = BAND + 40;
  flow(c, [{ text: d.p1 }, { text: d.p2 }], L.x0, y0, lw, 1810, 34, 20);
  const g = drawArchivalPlate(S, 'maus-ghetto-raid', rx, y0, rw, 250, { crop: { sx: 0, sy: 0.1, sw: 1, sh: 0.8 }, grade: 'comic-ink', margin: 0, fig: 'FIG. 07 · Redada en el gueto · Maus I' });
  const ar = drawArchivalPlate(S, 'star-armband', rx, g.bottom + 12, rw, 120, { crop: { sx: 0.06, sy: 0.08, sw: 0.88, sh: 0.64 }, grade: 'warm-print', margin: 0, fig: 'Brazalete impuesto' });
  const ky = ar.bottom + 18;
  darkBand(c, rx, ky, rw, 1810 - ky);
  fitLine(c, d.routeLabel, rx + 24, ky + 22, rw - 40, { font: (s) => `600 ${s}px ${FONT_MONO}`, max: 19, color: '#d8503f', spacing: 2 });
  const step = (1810 - ky - 70) / d.route.length;
  d.route.forEach((r, i) => {
    const y = ky + 66 + i * step;
    if (i < d.route.length - 1) {
      c.fillStyle = CRIMSON;
      c.fillRect(rx + 45, y + 36, 3, step - 36);
    }
    c.fillStyle = CRIMSON;
    c.beginPath();
    c.arc(rx + 46, y + 20, 20, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#f3e9d2';
    c.font = `20px ${FONT_DISPLAY}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(i + 1).padStart(2, '0'), rx + 46, y + 22);
    c.textAlign = 'left';
    fitText(c, r, rx + 82, y + 2, rw - 100, step - 8, { font: (s) => `600 ${s}px ${FONT_SERIF}`, maxSize: 27, minSize: 15, lineRatio: 1.14, color: CREAM });
  });
  pullQuote(c, L.x0, 1840, L.w, 170, d.quote, 46);
  folio(c, L, 4);
}

function face5(S: PrintSurface): void {
  const c = S.ctx;
  const L = layoutFor(5);
  const d = C.trauma;
  drawRealPaperSheet(S, 'interior', true);
  c.fillStyle = '#151311';
  c.fillRect(0, 0, W, BAND);
  kicker(c, L, d.kicker, true);
  badge(c, L.x0, 176, d.stamp);
  title(c, L, d.title, 250, 130, '#f6f0e2');
  const lw = 640;
  const rw = 520;
  const a = drawArchivalPlate(S, 'maus-timeflies-mask', L.x0, 420, lw, 0, { grade: 'comic-ink', margin: 0, fig: 'FIG. 08 · Art con máscara de ratón en su mesa · Maus II', captionColor: '#cbbfa6' });
  drawArchivalPlate(S, 'maus-hellplanet-grief', L.x1 - rw, 420, rw, 0, { grade: 'comic-ink', margin: 0, fig: 'FIG. 09 · Prisionero en el planeta infierno · 1968', captionColor: '#cbbfa6' });
  void a;
  const cardsTop = 1818;
  dropCapColumn(c, d.p1, d.p2, L.x0, BAND + 50, L.w, cardsTop - 70 - (BAND + 50), { max: 36 });
  fitLine(c, d.stampsLabel, L.x0, cardsTop - 32, L.w, { font: (s) => `600 ${s}px ${FONT_MONO}`, max: 20, color: CRIMSON, spacing: 3 });
  const gap = 30;
  const cwid = (L.w - gap * 2) / 3;
  d.stamps.forEach((t, i) => {
    drawKraftBlock(S, L.x0 + i * (cwid + gap), cardsTop, cwid, 190, {
      content: (cc, w, h) => {
        cc.fillStyle = CRIMSON;
        cc.font = `56px ${FONT_DISPLAY}`;
        cc.textBaseline = 'top';
        cc.fillText(String(i + 1).padStart(2, '0'), 24, 14);
        fitText(cc, t, 24, 86, w - 48, h - 100, { font: (s) => `600 ${s}px ${FONT_SERIF}`, maxSize: 34, minSize: 18, lineRatio: 1.15, color: '#23201c' });
      },
    });
  });
  folio(c, L, 5);
}

function face6(S: PrintSurface): void {
  const c = S.ctx;
  const L = layoutFor(6);
  const d = C.symbolism;
  drawRealPaperSheet(S, 'interior', false);
  kicker(c, L, d.kicker);
  title(c, L, d.title, 168, 170);
  para(c, d.intro, L.x0, 346, L.w, 100, { max: 30, min: 20, ratio: 1.32, font: ITALIC, color: CHARCOAL });
  const rows: { id: 'maus-prologue-friends' | 'maus-1972-cat-mouse' | 'maus-vladek-tattoo'; crop: { sx: number; sy: number; sw: number; sh: number } }[] = [
    { id: 'maus-prologue-friends', crop: { sx: 0.02, sy: 0.34, sw: 0.46, sh: 0.31 } },
    { id: 'maus-1972-cat-mouse', crop: { sx: 0.57, sy: 0.17, sw: 0.41, sh: 0.75 } },
    { id: 'maus-vladek-tattoo', crop: { sx: 0.02, sy: 0.02, sw: 0.3, sh: 0.76 } },
  ];
  const rh = 280;
  rows.forEach((r, i) => {
    const y = 470 + i * (rh + 14);
    hair(c, L.x0, L.x1, y - 8, INK, 1.4);
    drawArchivalPlate(S, r.id, L.x0, y + 4, 262, 262, { crop: r.crop, grade: 'comic-ink', margin: 0 });
    const card = d.cards[i];
    const tx = L.x0 + 300;
    const tw = L.w - 300;
    fitLine(c, `0${i + 1} /`, tx, y + 2, 120, { font: (s) => `600 ${s}px ${FONT_MONO}`, max: 22, color: CRIMSON, spacing: 2 });
    c.save();
    c.textBaseline = 'top';
    setLetterSpacing(c, 1.5);
    c.font = `50px ${FONT_DISPLAY}`;
    c.fillStyle = INK;
    c.fillText(card.animal, tx, y + 32);
    const aw = c.measureText(card.animal).width;
    setLetterSpacing(c, 0);
    c.font = `46px ${FONT_SERIF}`;
    c.fillStyle = CRIMSON;
    c.fillText(' → ', tx + aw, y + 34);
    const bw = c.measureText(' → ').width;
    c.font = `italic 600 46px ${FONT_SERIF}`;
    c.fillStyle = INK;
    c.fillText(card.group, tx + aw + bw, y + 34);
    c.restore();
    para(c, card.body, tx, y + 98, tw, rh - 108, { max: 30, min: 18, ratio: 1.32 });
  });
  const sy = 470 + 3 * (rh + 14) - 4;
  hair(c, L.x0, L.x1, sy, INK, 1.4);
  fitLine(c, d.badges, L.x0, sy + 16, L.w, { font: (s) => `500 ${s}px ${FONT_MONO}`, max: 22, color: OXBLOOD, spacing: 0.5, align: 'center' });
  hair(c, L.x0, L.x1, sy + 58, INK, 1.4);
  const ay = sy + 84;
  darkBand(c, 0, ay, W, BOTTOM - ay + 6);
  c.fillStyle = CRIMSON;
  c.fillRect(0, ay, W, 6);
  fitLine(c, d.answerLabel, L.x0 + 10, ay + 36, 700, { font: (s) => `600 ${s}px ${FONT_MONO}`, max: 22, color: '#d8503f', spacing: 2 });
  para(c, d.answer, L.x0 + 10, ay + 82, 695, BOTTOM - ay - 100, { max: 33, min: 18, ratio: 1.34, color: CREAM });
  drawArchivalPlate(S, 'maus-mouse-cat-mask', L.x0 + 790, ay + 52, 560, 0, { grade: 'comic-ink', margin: 0, fig: 'FIG. 10 · El mismo prisionero: ratón y gato', captionColor: '#cbbfa6' });
  folio(c, L, 6);
}

function face7(S: PrintSurface): void {
  const c = S.ctx;
  const L = layoutFor(7);
  const d = C.scene;
  drawRealPaperSheet(S, 'interior', true);
  c.fillStyle = '#141210';
  c.fillRect(0, 0, W, 1090);
  kicker(c, L, d.kicker, true);
  title(c, L, d.title, 168, 170, '#f6f0e2');
  const lw = 760;
  const p = drawArchivalPlate(S, 'maus-murderer-panel', L.x0, 372, lw, 0, { grade: 'comic-ink', margin: 0, fig: 'FIG. 11 · Maus I, cap. 6 · "Trampa para ratones"', captionColor: '#cbbfa6' });
  const cx = L.x0 + lw + 40;
  const cwid = L.w - lw - 40;
  const chh = p.ih;
  const step = chh / 3;
  d.panels.forEach((t, i) => {
    const y = 372 + i * step;
    c.save();
    c.fillStyle = CRIMSON;
    c.font = `46px ${FONT_DISPLAY}`;
    c.textBaseline = 'top';
    c.fillText(String(i + 1).padStart(2, '0'), cx, y + 2);
    c.restore();
    if (i < 2) hair(c, cx, cx + cwid, y + step - 10, 'rgba(236,227,210,0.25)');
    const last = i === 2;
    fitText(c, t, cx, y + 54, cwid, step - 72, {
      font: (s) => (last ? `${s}px ${FONT_DISPLAY}` : `italic 500 ${s}px ${FONT_SERIF}`),
      maxSize: last ? 96 : 36,
      minSize: 18,
      lineRatio: last ? 1.05 : 1.22,
      color: last ? '#d8352a' : CREAM,
    });
  });
  flow(c, d.blocks.map((b) => ({ label: b.label, text: b.body })), L.x0, 1140, L.w, BOTTOM + 6, 34, 20);
  folio(c, L, 7);
}

function face8(S: PrintSurface): void {
  const c = S.ctx;
  const L = layoutFor(8);
  const d = C.reflection;
  drawRealPaperSheet(S, 'interior', false);
  kicker(c, L, d.kicker);
  title(c, L, d.title, 168, 170);
  const pw = 780;
  const p = drawArchivalPlate(S, 'maus-final-tombstone', L.x0 + (L.w - pw) / 2, 372, pw, 0, { grade: 'comic-ink', margin: 0, fig: 'FIG. 12 · Viñeta final de Maus II · Lápida familiar firmada por Art Spiegelman', tape: true, captionAlign: 'center' });
  const qy = 1720;
  flow(c, d.blocks.map((b) => ({ label: b.label, text: b.body })), L.x0, p.bottom + 30, L.w, qy - 26, 34, 20);
  darkBand(c, 0, qy, W, 130);
  c.fillStyle = CRIMSON;
  c.fillRect(L.x0, qy, 10, 130);
  fitText(c, d.quote, L.x0 + 40, qy + 16, L.w - 80, 98, { font: (s) => `italic 500 ${s}px ${FONT_SERIF}`, maxSize: 40, minSize: 20, lineRatio: 1.24, color: CREAM });
  const cy = qy + 130 + 24;
  const ch = BOTTOM - cy;
  c.save();
  c.strokeStyle = CRIMSON;
  c.lineWidth = 3;
  c.strokeRect(L.x0, cy, L.w, ch);
  c.lineWidth = 1;
  c.strokeRect(L.x0 + 8, cy + 8, L.w - 16, ch - 16);
  c.restore();
  drawArchivalPlate(S, 'colegio-antuquenu', L.x0 + 30, cy + (ch - 90) / 2, 230, 0, { grade: 'archival-bw', margin: 0, flat: true });
  fitText(c, d.colophon, L.x0 + 292, cy + 20, L.w - 322, ch - 40, { font: (s) => `500 ${s}px ${FONT_MONO}`, maxSize: 25, minSize: 14, lineRatio: 1.42, color: '#7d1e18' });
  queueTape(S, L.x1 - 120, cy + 4, 90, 28, 0.1);
  folio(c, L, 8);
}

/* ----------------------------------------------------------------- API */

const FACES: ((S: PrintSurface) => void)[] = [face1, face2, face3, face4, face5, face6, face7, face8];

export function renderFace(index: number, imgs: Imgs): RenderedFace {
  const { surf, albedo, roughness } = createPrintSurface(PAGE_PX_W, PAGE_PX_H, 1000 + index * 77, imgs);
  FACES[index](surf);
  applyPhysicalPrintFinish(surf, (index + 1) % 2 === 1, index === 0, albedo, roughness);
  return { canvas: albedo, roughness };
}

export async function loadFonts(): Promise<void> {
  const specs = [
    `400 40px Anton`,
    `400 40px Newsreader`,
    `italic 400 40px Newsreader`,
    `600 40px Newsreader`,
    `italic 500 40px Newsreader`,
    `italic 600 40px Newsreader`,
    `500 24px 'IBM Plex Mono'`,
    `600 24px 'IBM Plex Mono'`,
    `500 40px Caveat`,
    `400 40px 'Special Elite'`,
  ];
  const timeout = new Promise<void>((r) => setTimeout(r, 6000));
  const loading = (async () => {
    await Promise.all(specs.map((s) => document.fonts.load(s, 'AÁáÑñ¿¡→0123«»').catch(() => [])));
    await document.fonts.ready;
  })();
  await Promise.race([loading, timeout]);
}

export async function renderAllFaces(onProgress?: (i: number) => void): Promise<{ faces: RenderedFace[]; imgs: Imgs }> {
  const [, imgs] = await Promise.all([loadFonts(), loadAllImages()]);
  await document.fonts.ready;
  const out: RenderedFace[] = [];
  for (let i = 0; i < FACES.length; i++) {
    out.push(renderFace(i, imgs));
    onProgress?.(i + 1);
    await new Promise((r) => setTimeout(r, 0));
  }
  return { faces: out, imgs };
}

void FONT_TYPE;
