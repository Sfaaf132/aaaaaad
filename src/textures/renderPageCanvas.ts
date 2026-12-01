import * as C from '../data/fanzineContent';
import {
  BIC_BLUE,
  CollageSurface,
  PEN_RED,
  createSurface,
  drawCutoutPhoto,
  drawHandArrow,
  drawHandCircle,
  drawHandUnderline,
  drawHandmadePaperBase,
  drawHandwriting,
  drawMaskingTape,
  drawNotebookScrap,
  drawPaperStrip,
  drawPaperclip,
  Crop,
  drawScotchTape,
  markSpan,
} from './handmadeCollage';
import { ImageId, loadAllImages } from './imageLoader';
import {
  CHARCOAL,
  Ctx,
  FONT_DISPLAY,
  FONT_SERIF,
  INK,
  OXBLOOD,
  PAPER,
  barbedWire,
  drawWrappedText,
  fitText,
  measureWrapped,
  setLetterSpacing,
  stampBox,
  wrapLines,
} from './zineIllustrations';

export { drawWrappedText };

export const PAGE_PX_W = 1536;
export const PAGE_PX_H = 2172;
const W = PAGE_PX_W;
const H = PAGE_PX_H;
const OUTER = 76;
const SPINE = 104;
const BOTTOM = 2022;

const MARKER = "'Permanent Marker', 'Segoe Print', 'Marker Felt', cursive";
const TYPE = "'Special Elite', 'Courier New', monospace";
const HAND = "'Patrick Hand', Caveat, 'Segoe Print', cursive";

export interface RenderedFace {
  canvas: HTMLCanvasElement;
  roughness: HTMLCanvasElement;
  bump: HTMLCanvasElement;
}

type Imgs = Record<ImageId, HTMLImageElement>;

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

interface Mark {
  phrase: string;
  color: 'pink' | 'yellow';
}

const BODY = (s: number): string => `400 ${s}px ${FONT_SERIF}`;

function para(
  ctx: Ctx,
  surf: CollageSurface,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
  o: { max: number; min: number; ratio?: number; font?: (s: number) => string; color?: string; marks?: Mark[]; align?: CanvasTextAlign },
): number {
  const ratio = o.ratio ?? 1.38;
  const font = o.font ?? BODY;
  let size = o.max;
  ctx.save();
  for (; size > o.min; size -= 0.5) {
    ctx.font = font(size);
    if (measureWrapped(ctx, text, w, size * ratio) <= h) break;
  }
  ctx.font = font(size);
  const lh = size * ratio;
  const lines = wrapLines(ctx, text, w);
  let off = 0;
  const offs = lines.map((l) => {
    const o2 = off;
    off += l.length + 1;
    return o2;
  });
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  lines.forEach((line, i) => {
    const ly = y + i * lh;
    for (const m of o.marks ?? []) {
      let from = 0;
      for (;;) {
        const at = text.indexOf(m.phrase, from);
        if (at < 0) break;
        from = at + m.phrase.length;
        const a = Math.max(at, offs[i]);
        const b = Math.min(at + m.phrase.length, offs[i] + line.length);
        if (b <= a) continue;
        const px = o.align === 'center' ? x + (w - ctx.measureText(line).width) / 2 : x;
        const x1 = px + ctx.measureText(line.slice(0, a - offs[i])).width;
        const wd = ctx.measureText(line.slice(a - offs[i], b - offs[i])).width;
        markSpan(ctx, x1 - 2, ly + lh * 0.14, wd + 4, size * 0.98, m.color, surf.rnd);
      }
    }
  });
  ctx.fillStyle = o.color ?? INK;
  lines.forEach((line, i) => {
    const px = o.align === 'center' ? x + (w - ctx.measureText(line).width) / 2 : x;
    ctx.fillText(line, px, y + i * lh + (lh - size) / 2 - 1);
  });
  ctx.restore();
  return y + lines.length * lh;
}

interface FlowItem {
  label?: string;
  text: string;
  marks?: Mark[];
  labelMark?: 'pink' | 'yellow';
}

function flow(ctx: Ctx, surf: CollageSurface, items: FlowItem[], x: number, y: number, w: number, bottom: number, max = 34, min = 20): number {
  const LABEL_H = 38;
  const GAP = 22;
  let size = max;
  const total = (s: number): number => {
    let t = 0;
    for (const it of items) {
      ctx.font = BODY(s);
      t += measureWrapped(ctx, it.text, w, s * 1.36) + (it.label ? LABEL_H : 0) + GAP;
    }
    return t - GAP;
  };
  while (size > min && total(size) > bottom - y) size -= 0.5;
  let cy = y;
  for (const it of items) {
    if (it.label) {
      ctx.save();
      ctx.font = `24px ${TYPE}`;
      setLetterSpacing(ctx, 2);
      const lw = ctx.measureText(it.label).width;
      if (it.labelMark) markSpan(ctx, x - 6, cy - 2, lw + 14, 30, it.labelMark, surf.rnd);
      ctx.fillStyle = OXBLOOD;
      ctx.textBaseline = 'top';
      ctx.fillText(it.label, x, cy);
      ctx.restore();
      cy += LABEL_H;
    }
    cy = para(ctx, surf, it.text, x, cy, w, 9999, { max: size, min: size, ratio: 1.36, marks: it.marks }) + GAP;
  }
  return cy - GAP;
}

function kicker(ctx: Ctx, L: Layout, text: string, dark = false): void {
  ctx.save();
  ctx.fillStyle = dark ? '#e8ddc6' : OXBLOOD;
  ctx.font = `26px ${TYPE}`;
  setLetterSpacing(ctx, 2);
  ctx.textBaseline = 'top';
  ctx.fillText(text, L.x0, 96);
  ctx.strokeStyle = dark ? 'rgba(232,221,198,0.7)' : INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(L.x0, 140);
  ctx.lineTo(L.x1, 140);
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(L.x0 + 4, 148);
  ctx.lineTo(L.x1 - 6, 147);
  ctx.stroke();
  ctx.restore();
}

function markerTitle(ctx: Ctx, surf: CollageSurface, L: Layout, text: string, y: number, h: number, hl?: 'pink' | 'yellow'): number {
  let size = 80;
  ctx.save();
  for (; size > 44; size -= 1) {
    ctx.font = `${size}px ${MARKER}`;
    if (measureWrapped(ctx, text, L.w, size * 1.14) <= h) break;
  }
  ctx.font = `${size}px ${MARKER}`;
  const lines = wrapLines(ctx, text, L.w);
  const lh = size * 1.14;
  ctx.textBaseline = 'top';
  if (hl) {
    lines.forEach((l, i) => markSpan(ctx, L.x0 - 6, y + i * lh + size * 0.46, ctx.measureText(l).width + 14, size * 0.5, hl, surf.rnd));
  }
  ctx.fillStyle = INK;
  lines.forEach((l, i) => ctx.fillText(l, L.x0, y + i * lh));
  ctx.restore();
  return y + lines.length * lh;
}

function folio(ctx: Ctx, L: Layout, face: number, dark = false): void {
  ctx.save();
  ctx.strokeStyle = dark ? 'rgba(232,221,198,0.5)' : 'rgba(22,19,17,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(L.x0, 2044);
  ctx.lineTo(L.x1, 2044);
  ctx.stroke();
  ctx.font = `22px ${TYPE}`;
  setLetterSpacing(ctx, 2);
  ctx.textBaseline = 'top';
  const num = String(face).padStart(2, '0');
  const dim = dark ? '#d8ccb4' : CHARCOAL;
  if (L.spineLeft) {
    ctx.fillStyle = dim;
    ctx.textAlign = 'left';
    ctx.fillText('MAUS: EL SOBREVIVIENTE', L.x0, 2054);
    ctx.textAlign = 'right';
    ctx.fillStyle = dark ? '#e8ddc6' : OXBLOOD;
    ctx.fillText(num, L.x1, 2054);
  } else {
    ctx.textAlign = 'left';
    ctx.fillStyle = OXBLOOD;
    ctx.fillText(num, L.x0, 2054);
    ctx.textAlign = 'right';
    ctx.fillStyle = dim;
    ctx.fillText('MAUS: EL SOBREVIVIENTE', L.x1, 2054);
  }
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

/* ----------------------------------------------------------------- faces */

function face1(S: CollageSurface, im: Imgs): void {
  const c = S.ctx;
  const L = layoutFor(1);
  drawHandmadePaperBase(S, 'cover-cardstock', true);
  barbedWire(c, -30, 78, W + 30, 42, S.rnd, 'rgba(236,227,210,0.55)', 3, 14);
  barbedWire(c, 820, 1560, W + 40, 1330, S.rnd, 'rgba(236,227,210,0.6)', 3.4, -18);
  barbedWire(c, 700, 1600, W + 40, 1500, S.rnd, 'rgba(180,36,30,0.55)', 3, 12);

  drawPaperStrip(S, 128, 116, 1290, 400, -0.024, {
    fill: '#94251e',
    torn: true,
    content: (cc, w, h) => {
      cc.strokeStyle = 'rgba(240,226,200,0.55)';
      cc.lineWidth = 3;
      cc.strokeRect(26, 26, w - 52, h - 52);
      cc.save();
      let fs = 420;
      setLetterSpacing(cc, 6);
      cc.font = `${fs}px ${MARKER}`;
      for (; fs > 150; fs -= 6) {
        cc.font = `${fs}px ${MARKER}`;
        const m = cc.measureText(C.cover.masthead);
        if (m.width <= w - 150 && m.actualBoundingBoxAscent + m.actualBoundingBoxDescent <= h - 110) break;
      }
      const m = cc.measureText(C.cover.masthead);
      const by = h / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      cc.textAlign = 'center';
      cc.fillStyle = INK;
      cc.fillText(C.cover.masthead, w / 2 + 9, by + 9);
      cc.fillStyle = '#f1e7d0';
      cc.fillText(C.cover.masthead, w / 2, by);
      cc.restore();
    },
    tapes: (s, w, h) => {
      drawMaskingTape(s, -w / 2 + 20, -h / 2 + 18, 190, 54, -0.7);
      drawMaskingTape(s, w / 2 - 20, -h / 2 + 18, 190, 54, 0.7);
      drawMaskingTape(s, w / 2 - 30, h / 2 - 14, 150, 48, -0.5);
    },
  });
  drawNotebookScrap(S, 300, 540, 1010, 118, 0.019, {
    style: 'kraft',
    torn: true,
    content: (cc, w, h) => fitLine(cc, C.cover.banner, 40, h / 2 - 40, w - 80, { font: (s) => `${s}px ${MARKER}`, max: 84, color: INK, spacing: 4, align: 'center' }),
    tapes: (s, w, h) => {
      drawScotchTape(s, -w / 2 + 6, 0, 120, 44, -0.3);
      drawScotchTape(s, w / 2 - 6, 4, 120, 44, 0.35);
      void h;
    },
  });

  drawCutoutPhoto(S, im['maus-cover-complete'], 190, 706, 540, 0, { angle: -0.025, grade: 'warm-print', tape: 'scotch-corners', border: 14 });
  drawCutoutPhoto(S, im['maus-cover-vol2'], 690, 880, 450, 0, { angle: 0.045, grade: 'warm-print', tape: 'masking-corners', border: 14 });
  drawPaperclip(S, 870, 868, 0.1);
  stampBox(c, 760, 706, 640, 84, C.cover.stamp, 29, -0.05, S.rnd, '#c23a2d', 'rgba(236,227,210,0.93)');

  drawNotebookScrap(S, 150, 1580, 1260, 450, -0.01, {
    style: 'grid',
    content: (cc, w) => {
      fitText(cc, C.cover.subline, 82, 28, 840, 100, { font: (s) => `italic 400 ${s}px ${FONT_SERIF}`, maxSize: 40, minSize: 24, lineRatio: 1.2, color: INK });
      cc.strokeStyle = INK;
      cc.lineWidth = 2;
      cc.beginPath();
      cc.moveTo(82, 140);
      cc.lineTo(w - 86, 138);
      cc.stroke();
      fitLine(cc, C.cover.footer[0], 82, 160, 920, { font: (s) => `${s}px ${TYPE}`, max: 54, color: INK });
      fitLine(cc, C.cover.footer[1], 82, 236, 920, { font: (s) => `${s}px ${TYPE}`, max: 34, color: CHARCOAL });
      fitText(cc, C.cover.footer[2], 82, 290, 900, 100, { font: (s) => `${s}px ${TYPE}`, maxSize: 30, minSize: 18, lineRatio: 1.25, color: CHARCOAL });
    },
    tapes: (s, w, h) => {
      drawScotchTape(s, -w / 2 + 40, -h / 2 + 6, 150, 46, -0.35);
      drawScotchTape(s, w / 2 - 40, -h / 2 + 6, 150, 46, 0.35);
    },
  });
  drawCutoutPhoto(S, im['colegio-antuquenu'], 1120, 1610, 250, 0, { angle: 0.02, border: 9, grade: 'raw', tape: 'scotch-top' });
  void L;
}

function face2(S: CollageSurface, im: Imgs): void {
  const c = S.ctx;
  const L = layoutFor(2);
  const d = C.intro;
  drawHandmadePaperBase(S, 'interior-bond', false);
  kicker(c, L, d.kicker);
  markerTitle(c, S, L, d.title, 158, 200, 'pink');

  drawCutoutPhoto(S, im['art-spiegelman'], L.x0 + 14, 398, 280, 0, { angle: -0.028, grade: 'archival-bw', tape: 'masking-top', caption: 'Art Spiegelman' });
  drawCutoutPhoto(S, im['cassette-1968'], L.x0 + 380, 404, 480, 0, { angle: 0.02, grade: 'warm-print', tape: 'scotch-corners', caption: 'Grabadora de entrevistas' });
  drawCutoutPhoto(S, im['sosnowiec-ghetto'], L.x0 + 900, 412, 440, 0, { angle: -0.02, grade: 'archival-bw', tape: 'masking-corners', caption: 'Gueto de Sosnowiec, Polonia' });

  const colW = L.w / d.timeline.length;
  const lineY = 912;
  c.save();
  c.strokeStyle = '#1b1b1b';
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(L.x0 + 4, lineY);
  for (let x = L.x0 + 4; x < L.x1 - 20; x += 40) c.lineTo(x + 40, lineY + (S.rnd() - 0.5) * 4);
  c.stroke();
  c.restore();
  drawHandArrow(S, L.x1 - 70, lineY + 1, L.x1 - 4, lineY, 0.02, '#1b1b1b');
  d.timeline.forEach((t, i) => {
    const cx = L.x0 + colW * (i + 0.5);
    c.save();
    c.font = `36px ${TYPE}`;
    c.textAlign = 'center';
    c.textBaseline = 'top';
    c.fillStyle = INK;
    c.fillText(t.year, cx, 852);
    c.restore();
    drawHandCircle(S, cx, 872, 56, 26, i % 2 ? '#1e325c' : PEN_RED);
    c.fillStyle = INK;
    c.beginPath();
    c.arc(cx, lineY, 7, 0, Math.PI * 2);
    c.fill();
    drawHandwriting(c, t.text, cx - colW / 2 + 10, lineY + 14, colW - 20, 27, i % 2 ? BIC_BLUE : '#2a2a2a', 'center', HAND);
  });

  drawNotebookScrap(S, L.x0 + 10, 1020, L.w - 20, 770, -0.0105, {
    style: 'lined',
    content: (cc, w, h) => {
      flow(
        cc,
        S,
        [
          { text: d.p1, marks: [{ phrase: 'Premio Pulitzer (1992)', color: 'yellow' }] },
          { text: d.p2, marks: [{ phrase: 'Auschwitz-Birkenau', color: 'yellow' }] },
        ],
        86,
        34,
        w - 130,
        h - 30,
        37,
        22,
      );
    },
    tapes: (s, w, h) => {
      drawScotchTape(s, -w / 2 + 50, -h / 2 + 8, 150, 46, -0.4);
      drawScotchTape(s, w / 2 - 50, -h / 2 + 8, 150, 46, 0.4);
    },
  });
  drawNotebookScrap(S, L.x0 + 250, 1818, 1020, 196, -0.02, {
    style: 'postit',
    content: (cc, w, h) => {
      fitLine(cc, d.clippingLabel, 36, 20, w - 70, { font: (s) => `${s}px ${TYPE}`, max: 26, color: OXBLOOD, spacing: 3 });
      fitText(cc, d.clipping, 36, 58, w - 72, h - 76, { font: (s) => `500 ${s}px ${HAND}`, maxSize: 38, minSize: 20, lineRatio: 1.2, color: '#26263a' });
    },
    tapes: (s, w, h) => drawScotchTape(s, 0, -h / 2 + 4, 150, 44, 0.05),
  });
  folio(c, L, 2);
}

function face3(S: CollageSurface, im: Imgs): void {
  const c = S.ctx;
  const L = layoutFor(3);
  const d = C.characters;
  drawHandmadePaperBase(S, 'interior-bond', true);
  kicker(c, L, d.kicker);
  markerTitle(c, S, L, d.title, 158, 200, 'yellow');
  const cw = 650;
  const xs = [L.x0, L.x1 - cw];
  drawCutoutPhoto(S, im['maus-vladek-tattoo'], xs[0] + 20, 392, 610, 0, {
    angle: -0.02,
    crop: { sx: 0.31, sy: 0, sw: 0.69, sh: 1 },
    grade: 'comic-ink',
    tape: 'scotch-top',
    caption: 'Vladek mostrando su número 175113',
  });
  drawHandwriting(c, 'Auschwitz', xs[0] + 470, 956, 160, 34, PEN_RED, 'left', HAND);
  drawHandUnderline(S, xs[0] + 470, 992, 120, PEN_RED);
  drawCutoutPhoto(S, im['maus-vladek-anja'], xs[1] + 135, 392, 380, 0, {
    angle: 0.022,
    grade: 'comic-ink',
    tape: 'masking-top',
    caption: 'Vladek y Anja sin adónde ir · Sosnowiec',
    captionSize: 25,
  });
  const people = [d.vladek, d.anja];
  people.forEach((p, i) => {
    drawNotebookScrap(S, xs[i], 1000, cw, 680, i ? 0.011 : -0.009, {
      style: i ? 'lined' : 'grid',
      content: (cc, w, h) => {
        fitLine(cc, p.name, 70, 20, w - 100, { font: (s) => `${s}px ${MARKER}`, max: 38, color: INK });
        fitLine(cc, p.tag, 70, 70, w - 100, { font: (s) => `${s}px ${TYPE}`, max: 24, color: OXBLOOD, spacing: 2 });
        para(cc, S, p.body, 72, 112, w - 108, h - 130, { max: 31, min: 20, ratio: 1.36 });
      },
      tapes: (s, w, h) => {
        if (i) drawScotchTape(s, w / 2 - 70, -h / 2 + 6, 130, 42, 0.3);
        else drawMaskingTape(s, -w / 2 + 70, -h / 2 + 6, 140, 44, -0.25);
      },
    });
  });
  drawNotebookScrap(S, L.x0, 1706, L.w, 118, -0.004, {
    style: 'kraft',
    torn: true,
    content: (cc, w, h) => {
      cc.fillStyle = OXBLOOD;
      cc.fillRect(24, 18, 9, h - 36);
      para(cc, S, d.vladek.quote, 56, 14, w - 100, h - 28, { max: 44, min: 22, ratio: 1.2, font: (s) => `italic 500 ${s}px ${FONT_SERIF}`, marks: [{ phrase: 'No es fácil vivir con alguien', color: 'pink' }] });
    },
    tapes: (s, w, h) => {
      drawMaskingTape(s, -w / 2 + 30, -h / 2 + 8, 120, 40, -0.4);
      drawMaskingTape(s, w / 2 - 30, h / 2 - 8, 120, 40, -0.4);
    },
  });
  drawNotebookScrap(S, L.x0 + 190, 1846, 960, 170, -0.025, {
    style: 'postit',
    content: (cc, w, h) => fitText(cc, d.note, 40, 18, w - 80, h - 40, { font: (s) => `500 ${s}px ${HAND}`, maxSize: 40, minSize: 20, lineRatio: 1.2, color: BIC_BLUE }),
    tapes: (s, w, h) => drawScotchTape(s, 0, -h / 2 + 4, 150, 44, 0.04),
  });
  folio(c, L, 3);
}

function face4(S: CollageSurface, im: Imgs): void {
  const c = S.ctx;
  const L = layoutFor(4);
  const d = C.holocaust;
  drawHandmadePaperBase(S, 'interior-bond', false);
  kicker(c, L, d.kicker);
  stampBox(c, L.x1 - 560, 80, 560, 60, d.stamp, 22, 0.03, S.rnd, '#b02c22', 'rgba(240,233,214,0.9)');
  markerTitle(c, S, L, d.title, 176, 100, 'yellow');
  drawCutoutPhoto(S, im['auschwitz-tracks'], L.x0 + 14, 412, 780, 0, { angle: -0.015, grade: 'archival-bw', tape: 'masking-corners', caption: 'Vías de entrada a Auschwitz-Birkenau' });
  drawCutoutPhoto(S, im['maus-ghetto-raid'], L.x0 + 840, 440, 470, 0, { angle: 0.025, grade: 'comic-ink', tape: 'scotch-top', caption: 'Redada en el gueto · Maus I' });
  drawCutoutPhoto(S, im['star-armband'], L.x0 + 1030, 392, 300, 0, {
    angle: -0.04,
    crop: { sx: 0.06, sy: 0.08, sw: 0.88, sh: 0.64 },
    grade: 'warm-print',
    tape: 'scotch-top',
    border: 10,
  });
  drawNotebookScrap(S, L.x0, 1030, 890, 790, -0.006, {
    style: 'lined',
    content: (cc, w, h) => {
      flow(cc, S, [{ text: d.p1 }, { text: d.p2 }], 80, 36, w - 120, h - 30, 36, 22);
    },
    tapes: (s, w, h) => {
      drawScotchTape(s, -w / 2 + 50, -h / 2 + 6, 140, 44, -0.35);
      drawScotchTape(s, w / 2 - 50, -h / 2 + 6, 140, 44, 0.35);
    },
  });
  const rx = L.x0 + 930;
  const rw = L.w - 930;
  c.save();
  c.font = `22px ${TYPE}`;
  setLetterSpacing(c, 2);
  c.fillStyle = OXBLOOD;
  c.textBaseline = 'top';
  c.fillText(d.routeLabel, rx, 1036);
  c.restore();
  const th = 112;
  d.route.forEach((r, i) => {
    const ty = 1082 + i * (th + 32);
    drawNotebookScrap(S, rx + 6, ty, rw - 12, th, i % 2 ? 0.02 : -0.018, {
      style: 'kraft',
      torn: true,
      content: (cc, w, h) => {
        cc.fillStyle = OXBLOOD;
        cc.font = `20px ${TYPE}`;
        cc.textBaseline = 'top';
        cc.fillText(String(i + 1).padStart(2, '0'), 18, 12);
        fitText(cc, r, 18, 38, w - 36, h - 46, { font: (s) => `${s}px ${MARKER}`, maxSize: 30, minSize: 16, lineRatio: 1.1, color: INK });
      },
      tapes: i % 2 ? (s, w, h) => drawMaskingTape(s, w / 2 - 34, -h / 2 + 4, 90, 32, 0.4) : undefined,
    });
    if (i < d.route.length - 1) drawHandArrow(S, rx + rw / 2, ty + th + 2, rx + rw / 2 + 6, ty + th + 32, 0.25, PEN_RED);
  });
  drawNotebookScrap(S, L.x0, 1846, L.w, 168, 0.005, {
    style: 'kraft',
    torn: true,
    content: (cc, w, h) => {
      cc.fillStyle = '#2b2723';
      cc.fillRect(0, 0, w, h);
      para(cc, S, d.quote, 56, 20, w - 110, h - 40, { max: 46, min: 22, ratio: 1.22, font: (s) => `italic 500 ${s}px ${FONT_SERIF}`, color: '#efe6d1' });
    },
    tapes: (s, w, h) => {
      drawMaskingTape(s, -w / 2 + 40, -h / 2 + 6, 140, 44, -0.3);
      drawMaskingTape(s, w / 2 - 40, h / 2 - 6, 140, 44, -0.3);
    },
  });
  folio(c, L, 4);
}

function face5(S: CollageSurface, im: Imgs): void {
  const c = S.ctx;
  const L = layoutFor(5);
  const d = C.trauma;
  drawHandmadePaperBase(S, 'interior-bond', true);
  kicker(c, L, d.kicker);
  stampBox(c, L.x1 - 660, 80, 660, 60, d.stamp, 21, 0.03, S.rnd, '#b02c22', 'rgba(240,233,214,0.9)');
  markerTitle(c, S, L, d.title, 168, 190, 'pink');
  drawCutoutPhoto(S, im['maus-timeflies-mask'], L.x0 + 14, 430, 760, 0, { angle: -0.018, grade: 'comic-ink', tape: 'scotch-corners', caption: 'Art con máscara de ratón en su mesa (Maus II)' });
  drawCutoutPhoto(S, im['maus-hellplanet-grief'], L.x0 + 800, 520, 540, 0, { angle: 0.028, grade: 'comic-ink', tape: 'masking-top', caption: 'El duelo tras la muerte de Anja (1968)', captionSize: 30 });
  drawPaperclip(S, L.x0 + 1290, 530, 0.1);
  drawHandwriting(c, 'culpa heredada', L.x0 + 790, 440, 300, 40, PEN_RED, 'left', HAND);
  drawHandArrow(S, L.x0 + 1030, 466, L.x0 + 1100, 536, 0.3, PEN_RED);
  drawHandArrow(S, L.x0 + 800, 470, L.x0 + 700, 520, -0.25, PEN_RED);
  drawNotebookScrap(S, L.x0, 1052, L.w, 760, 0.006, {
    style: 'grid',
    content: (cc, w, h) => {
      flow(
        cc,
        S,
        [
          { text: d.p1, marks: [{ phrase: 'trauma intergeneracional', color: 'pink' }] },
          { text: d.p2, marks: [{ phrase: 'memoria histórica', color: 'pink' }] },
        ],
        84,
        34,
        w - 130,
        h - 30,
        38,
        22,
      );
    },
    tapes: (s, w, h) => {
      drawScotchTape(s, -w / 2 + 50, -h / 2 + 6, 150, 46, -0.35);
      drawScotchTape(s, w / 2 - 50, -h / 2 + 6, 150, 46, 0.35);
    },
  });
  c.save();
  c.font = `22px ${TYPE}`;
  setLetterSpacing(c, 2);
  c.fillStyle = OXBLOOD;
  c.textBaseline = 'top';
  c.fillText(d.stampsLabel, L.x0, 1836);
  c.restore();
  const gap = 30;
  const sw = (L.w - gap * 2) / 3;
  d.stamps.forEach((t, i) => {
    drawNotebookScrap(S, L.x0 + i * (sw + gap), 1876, sw, 136, (i - 1) * 0.022, {
      style: 'kraft',
      torn: true,
      content: (cc, w, h) => {
        cc.strokeStyle = '#b02c22';
        cc.lineWidth = 4;
        cc.strokeRect(12, 12, w - 24, h - 24);
        cc.lineWidth = 1.5;
        cc.strokeRect(20, 20, w - 40, h - 40);
        fitText(cc, t, 34, 30, w - 68, h - 60, { font: (s) => `${s}px ${HAND}`, maxSize: 40, minSize: 18, lineRatio: 1.1, color: '#8c1f18', align: 'center' });
      },
      tapes: (s, w, h) => drawMaskingTape(s, 0, -h / 2 + 2, 110, 34, 0.05 * (i - 1)),
    });
  });
  folio(c, L, 5);
}

function face6(S: CollageSurface, im: Imgs): void {
  const c = S.ctx;
  const L = layoutFor(6);
  const d = C.symbolism;
  drawHandmadePaperBase(S, 'interior-bond', false);
  kicker(c, L, d.kicker);
  markerTitle(c, S, L, d.title, 158, 190, 'yellow');
  drawNotebookScrap(S, L.x0, 352, L.w, 168, 0.004, {
    style: 'lined',
    content: (cc, w, h) => para(cc, S, d.intro, 80, 18, w - 120, h - 30, { max: 32, min: 20, ratio: 1.32, font: (s) => `italic 400 ${s}px ${FONT_SERIF}` }),
    tapes: (s, w, h) => drawScotchTape(s, w / 2 - 60, -h / 2 + 4, 130, 42, 0.3),
  });
  const rows: { id: ImageId; crop: Crop; w: number; h: number; ang: number; tape: 'scotch-top' | 'masking-top' | 'scotch-corners' }[] = [
    { id: 'maus-prologue-friends', crop: { sx: 0.02, sy: 0.34, sw: 0.46, sh: 0.31 }, w: 290, h: 290, ang: -0.02, tape: 'scotch-top' },
    { id: 'maus-1972-cat-mouse', crop: { sx: 0.57, sy: 0.17, sw: 0.41, sh: 0.75 }, w: 300, h: 290, ang: 0.026, tape: 'masking-top' },
    { id: 'maus-vladek-tattoo', crop: { sx: 0.02, sy: 0.02, sw: 0.3, sh: 0.76 }, w: 215, h: 290, ang: -0.016, tape: 'scotch-corners' },
  ];
  rows.forEach((r, i) => {
    const y = 560 + i * 308;
    drawCutoutPhoto(S, im[r.id], L.x0 + 10 + (290 - r.w) / 2, y, r.w, r.h, { angle: r.ang, crop: r.crop, grade: 'comic-ink', tape: r.tape, border: 12 });
    const card = d.cards[i];
    drawNotebookScrap(S, L.x0 + 330, y, L.w - 330, 286, i % 2 ? 0.006 : -0.005, {
      style: 'lined',
      content: (cc, w, h) => {
        cc.save();
        cc.textBaseline = 'top';
        cc.font = `46px ${MARKER}`;
        cc.fillStyle = INK;
        cc.fillText(card.animal, 70, 16);
        const aw = cc.measureText(card.animal).width;
        cc.font = `46px ${FONT_SERIF}`;
        cc.fillStyle = OXBLOOD;
        cc.fillText(' → ', 70 + aw, 14);
        const bw = cc.measureText(' → ').width;
        cc.font = `italic 600 44px ${FONT_SERIF}`;
        cc.fillStyle = INK;
        cc.fillText(card.group, 70 + aw + bw, 16);
        cc.restore();
        para(cc, S, card.body, 70, 76, w - 100, h - 88, { max: 31, min: 18, ratio: 1.3 });
      },
      tapes: (s, w, h) => drawScotchTape(s, w / 2 - 60, -h / 2 + 4, 120, 40, 0.3),
    });
  });
  drawNotebookScrap(S, L.x0, 1494, L.w, 70, -0.003, {
    style: 'kraft',
    torn: true,
    content: (cc, w, h) => {
      cc.font = `26px ${TYPE}`;
      const tw = Math.min(w - 70, cc.measureText(d.badges).width);
      markSpan(cc, (w - tw) / 2 - 8, h / 2 - 17, tw + 16, 32, 'yellow', S.rnd);
      fitLine(cc, d.badges, 35, h / 2 - 15, w - 70, { font: (s) => `${s}px ${TYPE}`, max: 26, color: INK, align: 'center' });
    },
  });
  const ay = 1592;
  drawNotebookScrap(S, L.x0, ay, L.w, 430, -0.004, {
    style: 'lined',
    content: (cc, w, h) => {
      fitLine(cc, d.answerLabel, 80, 20, 760, { font: (s) => `${s}px ${TYPE}`, max: 24, color: OXBLOOD, spacing: 2 });
      para(cc, S, d.answer, 80, 62, 695, h - 80, { max: 31, min: 18, ratio: 1.32 });
      void w;
    },
    tapes: (s, w, h) => {
      drawMaskingTape(s, -w / 2 + 50, -h / 2 + 6, 150, 46, -0.3);
      drawMaskingTape(s, w / 2 - 50, h / 2 - 6, 150, 46, -0.3);
    },
  });
  drawCutoutPhoto(S, im['maus-mouse-cat-mask'], L.x0 + 822, ay + 44, 500, 0, { angle: 0.025, grade: 'comic-ink', tape: 'scotch-top', caption: 'El mismo prisionero: ¿ratón o gato?', captionSize: 30 });
  drawHandArrow(S, L.x0 + 850, ay + 340, L.x0 + 925, ay + 250, -0.3, PEN_RED);
  folio(c, L, 6);
}

function face7(S: CollageSurface, im: Imgs): void {
  const c = S.ctx;
  const L = layoutFor(7);
  const d = C.scene;
  drawHandmadePaperBase(S, 'interior-bond', true);
  kicker(c, L, d.kicker);
  markerTitle(c, S, L, d.title, 158, 190, 'pink');
  drawCutoutPhoto(S, im['maus-murderer-panel'], L.x0 + 10, 410, 760, 0, {
    angle: -0.015,
    grade: 'comic-ink',
    tape: 'masking-corners',
    caption: '«¡Asesino!» — el quiebre total entre Art y Vladek',
    captionSize: 34,
  });
  {
    const pw = 760;
    const iw = pw - 28;
    const ih = iw / (414 / 366);
    const ph = ih + 28;
    const imgX = -pw / 2 + 14;
    const imgY = -ph / 2 + 14;
    c.save();
    c.translate(L.x0 + 10 + pw / 2, 410 + ph / 2);
    c.rotate(-0.015);
    markSpan(c, imgX + iw * 0.26, imgY + ih * 0.175, iw * 0.37, ih * 0.068, 'pink', S.rnd);
    drawHandCircle(S, imgX + iw * 0.445, imgY + ih * 0.205, iw * 0.19, ih * 0.052, PEN_RED);
    c.restore();
  }
  drawNotebookScrap(S, L.x0 + 840, 440, 516, 470, 0.028, {
    style: 'lined',
    torn: true,
    scorch: true,
    content: (cc, w) => {
      drawHandwriting(cc, 'Maus I, cap. 6 · Trampa para ratones', 40, 24, w - 80, 30, '#5a3a1c', 'left', HAND);
      let y = 106;
      d.panels.forEach((t, i) => {
        y = drawHandwriting(cc, `${i + 1}. ${t}`, 46, y, w - 100, 40, i === 1 ? PEN_RED : BIC_BLUE, 'left', HAND) + 24;
      });
    },
    tapes: (s, w, h) => drawScotchTape(s, 0, -h / 2 + 4, 160, 46, 0.06),
  });
  drawHandArrow(S, L.x0 + 835, 740, L.x0 + 770, 700, 0.3, PEN_RED);
  drawNotebookScrap(S, L.x0, 1180, L.w, 834, 0.004, {
    style: 'lined',
    content: (cc, w, h) => {
      flow(
        cc,
        S,
        d.blocks.map((b, i) => ({ label: b.label, text: b.body, labelMark: (i % 2 ? 'pink' : 'yellow') as 'pink' | 'yellow' })),
        86,
        30,
        w - 130,
        h - 26,
        33,
        20,
      );
    },
    tapes: (s, w, h) => {
      drawScotchTape(s, -w / 2 + 50, -h / 2 + 6, 150, 46, -0.35);
      drawScotchTape(s, w / 2 - 50, -h / 2 + 6, 150, 46, 0.35);
    },
  });
  folio(c, L, 7);
}

function face8(S: CollageSurface, im: Imgs): void {
  const c = S.ctx;
  const L = layoutFor(8);
  const d = C.reflection;
  drawHandmadePaperBase(S, 'interior-bond', false);
  c.fillStyle = 'rgba(190,160,110,0.12)';
  c.fillRect(0, 0, W, H);
  kicker(c, L, d.kicker);
  markerTitle(c, S, L, d.title, 158, 190);
  drawCutoutPhoto(S, im['maus-final-tombstone'], L.x0 + 300, 392, 760, 0, {
    angle: -0.01,
    grade: 'comic-ink',
    tape: 'scotch-corners',
    caption: 'Última viñeta de Maus II · Vladek llama «Richieu» a Art sobre la lápida familiar',
    captionSize: 30,
  });
  drawNotebookScrap(S, L.x0, 1010, L.w, 650, 0.004, {
    style: 'grid',
    content: (cc, w, h) => {
      flow(
        cc,
        S,
        d.blocks.map((b, i) => ({
          label: b.label,
          text: b.body,
          marks: i ? [{ phrase: 'quitarle dignidad al otro', color: 'yellow' as const }] : [],
        })),
        86,
        30,
        w - 130,
        h - 26,
        34,
        20,
      );
    },
    tapes: (s, w, h) => {
      drawScotchTape(s, -w / 2 + 50, -h / 2 + 6, 150, 46, -0.35);
      drawScotchTape(s, w / 2 - 50, -h / 2 + 6, 150, 46, 0.35);
    },
  });
  drawPaperStrip(S, L.x0, 1686, L.w, 156, -0.008, {
    fill: '#2b2723',
    torn: true,
    content: (cc, w, h) => {
      cc.fillStyle = '#b02c22';
      cc.fillRect(26, 16, 120, 6);
      fitText(cc, d.quote, 44, 34, w - 90, h - 54, { font: (s) => `italic 500 ${s}px ${FONT_SERIF}`, maxSize: 42, minSize: 20, lineRatio: 1.22, color: '#efe6d1' });
    },
    tapes: (s, w, h) => {
      drawMaskingTape(s, -w / 2 + 40, -h / 2 + 6, 130, 42, -0.3);
      drawMaskingTape(s, w / 2 - 40, h / 2 - 6, 130, 42, -0.3);
    },
  });
  const cy = 1870;
  const ch = BOTTOM - cy;
  c.save();
  c.strokeStyle = '#b02c22';
  c.lineWidth = 4;
  c.setLineDash([14, 8]);
  c.strokeRect(L.x0, cy, L.w, ch);
  c.restore();
  drawCutoutPhoto(S, im['colegio-antuquenu'], L.x0 + 26, cy + 34, 250, 0, { angle: -0.03, border: 8, grade: 'raw', tape: 'scotch-top' });
  fitText(c, d.colophon, L.x0 + 310, cy + 18, L.w - 340, ch - 36, {
    font: (s) => `${s}px ${TYPE}`,
    maxSize: 26,
    minSize: 14,
    lineRatio: 1.4,
    color: '#8c1f18',
    align: 'left',
  });
  folio(c, L, 8);
}

/* ----------------------------------------------------------------- API */

const FACES: ((S: CollageSurface, im: Imgs) => void)[] = [face1, face2, face3, face4, face5, face6, face7, face8];

export function renderFace(index: number, im: Imgs): RenderedFace {
  const { surf, albedo, roughness, bump } = createSurface(PAGE_PX_W, PAGE_PX_H, 1000 + index * 77);
  FACES[index](surf, im);
  finishSpine(surf, (index + 1) % 2 === 1);
  return { canvas: albedo, roughness, bump };
}

function finishSpine(S: CollageSurface, spineLeft: boolean): void {
  const c = S.ctx;
  const dark = spineLeft ? false : false;
  void dark;
  const gw = 170;
  const g = c.createLinearGradient(spineLeft ? 0 : W, 0, spineLeft ? gw : W - gw, 0);
  g.addColorStop(0, 'rgba(30,20,10,0.4)');
  g.addColorStop(0.15, 'rgba(30,20,10,0.22)');
  g.addColorStop(0.5, 'rgba(30,20,10,0.06)');
  g.addColorStop(1, 'rgba(30,20,10,0)');
  c.fillStyle = g;
  c.fillRect(spineLeft ? 0 : W - gw, 0, gw, H);
  const e = c.createLinearGradient(0, 0, 0, 100);
  e.addColorStop(0, 'rgba(90,64,34,0.16)');
  e.addColorStop(1, 'rgba(90,64,34,0)');
  c.fillStyle = e;
  c.fillRect(0, 0, W, 100);
  const e2 = c.createLinearGradient(0, H, 0, H - 100);
  e2.addColorStop(0, 'rgba(90,64,34,0.18)');
  e2.addColorStop(1, 'rgba(90,64,34,0)');
  c.fillStyle = e2;
  c.fillRect(0, H - 100, W, 100);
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
    `500 40px Caveat`,
    `700 40px Caveat`,
    `400 40px 'Permanent Marker'`,
    `400 40px 'Special Elite'`,
    `400 40px 'Patrick Hand'`,
  ];
  const timeout = new Promise<void>((r) => setTimeout(r, 6000));
  const loading = (async () => {
    await Promise.all(specs.map((s) => document.fonts.load(s, 'AÁáÑñ¿¡→0123«»').catch(() => [])));
    await document.fonts.ready;
  })();
  await Promise.race([loading, timeout]);
}

export async function renderAllFaces(onProgress?: (i: number) => void): Promise<RenderedFace[]> {
  const [, images] = await Promise.all([loadFonts(), loadAllImages()]);
  await document.fonts.ready;
  const out: RenderedFace[] = [];
  for (let i = 0; i < FACES.length; i++) {
    out.push(renderFace(i, images));
    onProgress?.(i + 1);
    await new Promise((r) => setTimeout(r, 0));
  }
  return out;
}

void FONT_DISPLAY;
void PAPER;
void drawHandUnderline;
