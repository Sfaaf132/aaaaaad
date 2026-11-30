import * as C from '../data/fanzineContent';
import {
  CHARCOAL,
  Ctx,
  FONT_DISPLAY,
  FONT_HAND,
  FONT_MONO,
  FONT_SERIF,
  INK,
  OXBLOOD,
  PAPER,
  PAPER_LIGHT,
  Rnd,
  balloon,
  drawClipping,
  drawClosing,
  drawComicPanel,
  drawCoverArt,
  drawDesk,
  drawEmblem,
  drawMaskElastic,
  drawPortraitAnja,
  drawPortraitVladek,
  drawRailway,
  drawRecorder,
  drawWrappedText,
  fitText,
  hatch,
  makeRng,
  measureWrapped,
  photoFrame,
  setLetterSpacing,
  speckle,
  stampBox,
  tape,
  tornPath,
  inkFrame,
  roughLine,
} from './zineIllustrations';

export { drawWrappedText };

export const PAGE_PX_W = 1536;
export const PAGE_PX_H = 2172;
const W = PAGE_PX_W;
const H = PAGE_PX_H;
const OUTER = 84;
const SPINE = 104;
const BOTTOM = 2022;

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

/* ------------------------------------------------------------- paper */

function paperBase(ctx: Ctx, rnd: Rnd): void {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 140; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = 60 + rnd() * 240;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rnd() > 0.5;
    g.addColorStop(0, dark ? 'rgba(150,115,60,0.03)' : 'rgba(255,250,235,0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.lineWidth = 1;
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const a = rnd() * Math.PI * 2;
    const l = 6 + rnd() * 26;
    ctx.strokeStyle = rnd() > 0.5 ? `rgba(120,92,50,${0.04 + rnd() * 0.08})` : `rgba(255,252,240,${0.1 + rnd() * 0.15})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + rnd() * 4, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  speckle(ctx, 0, 0, W, H, 900, rnd, '#6b5a3a', 1.3, 0.28);
}

function paperFinish(ctx: Ctx, spineLeft: boolean, rnd: Rnd): void {
  const edge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number, a: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(105,74,36,${a})`);
    g.addColorStop(1, 'rgba(105,74,36,0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  };
  edge(0, 0, 0, 90, 0, 0, W, 90, 0.2);
  edge(0, H, 0, H - 100, 0, H - 100, W, 100, 0.22);
  if (spineLeft) edge(W, 0, W - 80, 0, W - 80, 0, 80, H, 0.2);
  else edge(0, 0, 80, 0, 0, 0, 80, H, 0.2);
  for (let i = 0; i < 90; i++) {
    const t = rnd();
    ctx.fillStyle = `rgba(95,68,34,${0.05 + rnd() * 0.1})`;
    const s = 2 + rnd() * 5;
    if (i % 2) ctx.fillRect(spineLeft ? W - s : 0, t * H, s, 3 + rnd() * 10);
    else ctx.fillRect(t * W, rnd() > 0.5 ? 0 : H - s, 3 + rnd() * 10, s);
  }
  const gw = 190;
  const gx0 = spineLeft ? 0 : W;
  const gx1 = spineLeft ? gw : W - gw;
  const g = ctx.createLinearGradient(gx0, 0, gx1, 0);
  g.addColorStop(0, 'rgba(36,24,12,0.52)');
  g.addColorStop(0.12, 'rgba(36,24,12,0.3)');
  g.addColorStop(0.45, 'rgba(36,24,12,0.08)');
  g.addColorStop(1, 'rgba(36,24,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(spineLeft ? 0 : W - gw, 0, gw, H);
  ctx.strokeStyle = 'rgba(36,24,12,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const cx = spineLeft ? 1 : W - 1;
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, H);
  ctx.stroke();
}

/* -------------------------------------------------------------- chrome */

function setSpacing(ctx: Ctx, px: number): void {
  setLetterSpacing(ctx, px);
}

function kicker(ctx: Ctx, L: Layout, text: string): void {
  ctx.save();
  ctx.fillStyle = OXBLOOD;
  ctx.font = `600 26px ${FONT_MONO}`;
  setSpacing(ctx, 2);
  ctx.textBaseline = 'top';
  ctx.fillText(text, L.x0, 100);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(L.x0, 146);
  ctx.lineTo(L.x1, 146);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(L.x0, 154);
  ctx.lineTo(L.x1, 154);
  ctx.stroke();
  ctx.restore();
}

function title(ctx: Ctx, L: Layout, text: string, y = 178, h = 236): number {
  return fitText(ctx, text, L.x0, y, L.w, h, {
    font: (s) => `${s}px ${FONT_DISPLAY}`,
    maxSize: 88,
    minSize: 50,
    lineRatio: 1.1,
    color: INK,
  });
}

function folio(ctx: Ctx, L: Layout, face: number): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(22,19,17,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(L.x0, 2044);
  ctx.lineTo(L.x1, 2044);
  ctx.stroke();
  ctx.fillStyle = CHARCOAL;
  ctx.font = `500 22px ${FONT_MONO}`;
  setSpacing(ctx, 2);
  ctx.textBaseline = 'top';
  const num = String(face).padStart(2, '0');
  if (L.spineLeft) {
    ctx.textAlign = 'left';
    ctx.fillText('MAUS: EL SOBREVIVIENTE', L.x0, 2054);
    ctx.textAlign = 'right';
    ctx.fillStyle = OXBLOOD;
    ctx.fillText(num, L.x1, 2054);
  } else {
    ctx.textAlign = 'left';
    ctx.fillStyle = OXBLOOD;
    ctx.fillText(num, L.x0, 2054);
    ctx.textAlign = 'right';
    ctx.fillStyle = CHARCOAL;
    ctx.fillText('MAUS: EL SOBREVIVIENTE', L.x1, 2054);
  }
  ctx.restore();
}

function label(ctx: Ctx, x: number, y: number, text: string, color = OXBLOOD, size = 23): number {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `600 ${size}px ${FONT_MONO}`;
  setSpacing(ctx, 2.5);
  ctx.textBaseline = 'top';
  ctx.fillText(text, x, y);
  ctx.restore();
  return y + size + 12;
}

interface FlowItem {
  label?: string;
  text: string;
  font?: (s: number) => string;
}

const BODY_FONT = (s: number): string => `400 ${s}px ${FONT_SERIF}`;
const LABEL_H = 36;
const PARA_GAP = 26;

/** Lays out labelled paragraphs at the largest size that fits above `bottom`. Returns endY. */
function flow(ctx: Ctx, items: FlowItem[], x: number, y: number, w: number, bottom: number, maxSize = 34, minSize = 22): number {
  let size = maxSize;
  const total = (s: number): number => {
    let t = 0;
    for (const it of items) {
      ctx.font = (it.font ?? BODY_FONT)(s);
      t += measureWrapped(ctx, it.text, w, s * 1.38) + (it.label ? LABEL_H : 0) + PARA_GAP;
    }
    return t - PARA_GAP;
  };
  while (size > minSize && total(size) > bottom - y) size -= 0.5;
  let cy = y;
  ctx.save();
  for (const it of items) {
    if (it.label) cy = label(ctx, x, cy, it.label) - 6;
    ctx.font = (it.font ?? BODY_FONT)(size);
    ctx.fillStyle = INK;
    cy = drawWrappedText(ctx, it.text, x, cy, w, size * 1.38, { maxY: bottom }) + PARA_GAP;
  }
  ctx.restore();
  return cy - PARA_GAP;
}

function pullQuote(ctx: Ctx, x: number, y: number, w: number, h: number, text: string, maxSize = 44): void {
  ctx.save();
  ctx.fillStyle = OXBLOOD;
  ctx.fillRect(x, y, 9, h);
  ctx.restore();
  const end = fitText(ctx, text, x + 36, y + 6, w - 40, h - 12, {
    font: (s) => `italic 500 ${s}px ${FONT_SERIF}`,
    maxSize,
    minSize: 24,
    lineRatio: 1.25,
    color: INK,
  });
  void end;
}

function stampText(ctx: Ctx, x: number, y: number, w: number, h: number, text: string, angle: number, rnd: Rnd): void {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(angle);
  ctx.strokeStyle = OXBLOOD;
  ctx.globalAlpha = 0.92;
  ctx.lineWidth = 5;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2 + 9, -h / 2 + 9, w - 18, h - 18);
  setSpacing(ctx, 1);
  const bw = w - 48;
  let size = 28;
  for (; size > 16; size--) {
    ctx.font = `500 ${size}px ${FONT_MONO}`;
    if (measureWrapped(ctx, text, bw, size * 1.25) <= h - 36) break;
  }
  ctx.font = `500 ${size}px ${FONT_MONO}`;
  const th = measureWrapped(ctx, text, bw, size * 1.25);
  ctx.fillStyle = OXBLOOD;
  drawWrappedText(ctx, text, -bw / 2, -th / 2, bw, size * 1.25, { align: 'center' });
  ctx.fillStyle = PAPER;
  ctx.globalAlpha = 0.45;
  for (let i = 0; i < Math.round((w * h) / 500); i++) ctx.fillRect(-w / 2 + rnd() * w, -h / 2 + rnd() * h, 1 + rnd() * 3, 1 + rnd() * 2);
  ctx.restore();
}

/* --------------------------------------------------------------- faces */

function face1(ctx: Ctx, rnd: Rnd): void {
  const L = layoutFor(1);
  drawCoverArt(ctx, W, H, rnd);
  ctx.save();
  ctx.translate(W / 2 + 20, 300);
  ctx.rotate(-0.012);
  const bw = 1270;
  const bh = 380;
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = OXBLOOD;
  ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
  ctx.shadowColor = 'transparent';
  speckle(ctx, -bw / 2, -bh / 2, bw, bh, 900, rnd, PAPER, 1.5, 0.14);
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 4;
  ctx.strokeRect(-bw / 2 + 14, -bh / 2 + 14, bw - 28, bh - 28);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-bw / 2 + 24, -bh / 2 + 24, bw - 48, bh - 48);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  let fs = 460;
  ctx.font = `${fs}px ${FONT_DISPLAY}`;
  setSpacing(ctx, 6);
  const fitsBox = (): boolean => {
    const m = ctx.measureText(C.cover.masthead);
    return m.width <= bw - 120 && m.actualBoundingBoxAscent + m.actualBoundingBoxDescent <= bh - 90;
  };
  while (!fitsBox() && fs > 160) {
    fs -= 6;
    ctx.font = `${fs}px ${FONT_DISPLAY}`;
  }
  const mm = ctx.measureText(C.cover.masthead);
  const baseY = (mm.actualBoundingBoxAscent - mm.actualBoundingBoxDescent) / 2;
  ctx.fillStyle = INK;
  ctx.fillText(C.cover.masthead, 8, baseY + 8);
  ctx.fillStyle = PAPER;
  ctx.fillText(C.cover.masthead, 0, baseY);
  ctx.restore();
  tape(ctx, 150, 140, 190, 52, -0.7, rnd);
  tape(ctx, 1420, 142, 190, 52, 0.7, rnd);

  ctx.save();
  ctx.translate(W / 2 + 40, 570);
  ctx.rotate(0.014);
  const sw = 1000;
  const sh = 108;
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = PAPER;
  tornPath(ctx, -sw / 2, -sh / 2, sw, sh, rnd, 4);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = INK;
  ctx.font = `76px ${FONT_DISPLAY}`;
  setSpacing(ctx, 9);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(C.cover.banner, 4, 6);
  ctx.fillStyle = OXBLOOD;
  ctx.fillRect(-sw / 2 + 24, sh / 2 - 14, sw - 48, 5);
  ctx.restore();
  tape(ctx, W / 2 - 480, 568, 120, 42, -0.4, rnd);
  tape(ctx, W / 2 + 560, 578, 120, 42, 0.4, rnd);

  stampBox(ctx, 760, 1618, 600, 82, C.cover.stamp, 29, -0.05, rnd, OXBLOOD, 'rgba(236,227,210,0.9)');

  ctx.save();
  ctx.fillStyle = PAPER;
  ctx.textBaseline = 'top';
  const subEnd = fitText(ctx, C.cover.subline, 124, 1748, 1312, 120, {
    font: (s) => `italic 400 ${s}px ${FONT_SERIF}`,
    maxSize: 46,
    minSize: 28,
    lineRatio: 1.2,
    color: PAPER,
  });
  void subEnd;
  ctx.strokeStyle = 'rgba(236,227,210,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(124, 1890);
  ctx.lineTo(1436, 1890);
  ctx.stroke();
  ctx.fillStyle = PAPER;
  ctx.font = `600 44px ${FONT_SERIF}`;
  ctx.fillText(C.cover.footer[0], 124, 1912);
  ctx.font = `500 29px ${FONT_MONO}`;
  setSpacing(ctx, 1.5);
  ctx.fillStyle = '#d8ccb4';
  ctx.fillText(C.cover.footer[1], 124, 1980);
  ctx.font = `500 25px ${FONT_MONO}`;
  ctx.fillText(C.cover.footer[2], 124, 2030);
  ctx.restore();
  void L;
}

function face2(ctx: Ctx, rnd: Rnd): void {
  const L = layoutFor(2);
  const d = C.intro;
  kicker(ctx, L, d.kicker);
  title(ctx, L, d.title);
  const colW = L.w / d.timeline.length;
  const ticks = d.timeline.map((_, i) => L.x0 + colW * (i + 0.5));
  drawRecorder(ctx, L.x0, 440, L.w, 340, 812, ticks, rnd);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  d.timeline.forEach((t, i) => {
    ctx.fillStyle = OXBLOOD;
    ctx.font = `44px ${FONT_DISPLAY}`;
    setSpacing(ctx, 1);
    ctx.fillText(t.year, ticks[i], 846);
    ctx.fillStyle = INK;
    ctx.font = `italic 500 25px ${FONT_SERIF}`;
    setSpacing(ctx, 0);
    drawWrappedText(ctx, t.text, ticks[i] - colW / 2 + 10, 900, colW - 20, 30, { align: 'center', maxY: 990 });
  });
  ctx.restore();
  const clipH = 196;
  const clipY = BOTTOM - clipH;
  flow(ctx, [{ text: d.p1 }, { text: d.p2 }], L.x0, 1020, L.w, clipY - 40, 40, 24);
  drawClipping(ctx, L.x0, clipY, L.w, clipH, rnd);
  label(ctx, L.x0 + 30, clipY + 22, d.clippingLabel);
  fitText(ctx, d.clipping, L.x0 + 30, clipY + 66, L.w - 60, clipH - 80, {
    font: (s) => `italic 500 ${s}px ${FONT_SERIF}`,
    maxSize: 34,
    minSize: 20,
    lineRatio: 1.3,
    color: INK,
  });
  folio(ctx, L, 2);
}

function face3(ctx: Ctx, rnd: Rnd): void {
  const L = layoutFor(3);
  const d = C.characters;
  kicker(ctx, L, d.kicker);
  title(ctx, L, d.title);
  const cw = 650;
  const xs = [L.x0, L.x1 - cw];
  photoFrame(ctx, xs[0], 450, cw, 470, -0.018, rnd, (x, y, w, h) => drawPortraitVladek(ctx, x, y, w, h, rnd));
  photoFrame(ctx, xs[1], 450, cw, 470, 0.018, rnd, (x, y, w, h) => drawPortraitAnja(ctx, x, y, w, h, rnd));
  const people = [d.vladek, d.anja];
  people.forEach((p, i) => {
    const x = xs[i];
    ctx.save();
    ctx.fillStyle = INK;
    ctx.font = `42px ${FONT_DISPLAY}`;
    setSpacing(ctx, 1.5);
    ctx.textBaseline = 'top';
    ctx.fillText(p.name, x, 950);
    ctx.restore();
    label(ctx, x, 1004, p.tag);
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 1046);
    ctx.lineTo(x + cw, 1046);
    ctx.stroke();
    ctx.restore();
    fitText(ctx, p.body, x, 1062, cw, 600, {
      font: BODY_FONT,
      maxSize: 35,
      minSize: 22,
      lineRatio: 1.38,
      color: INK,
    });
  });
  pullQuote(ctx, L.x0, 1700, L.w, 120, d.vladek.quote, 44);
  ctx.save();
  ctx.translate(L.x0 + 30, 1856);
  ctx.rotate(-0.008);
  ctx.fillStyle = 'rgba(244,238,223,0.7)';
  ctx.shadowColor = 'rgba(30,20,10,0.25)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillRect(0, 0, L.w - 60, 150);
  ctx.shadowColor = 'transparent';
  ctx.restore();
  tape(ctx, L.x0 + 90, 1856, 130, 40, -0.2, rnd);
  ctx.save();
  ctx.translate(L.x0 + 30, 1856);
  ctx.rotate(-0.008);
  fitText(ctx, d.note, 36, 18, L.w - 130, 118, {
    font: (s) => `500 ${s}px ${FONT_HAND}`,
    maxSize: 46,
    minSize: 24,
    lineRatio: 1.15,
    color: '#1f2a5a',
  });
  ctx.restore();
  folio(ctx, L, 3);
}

function face4(ctx: Ctx, rnd: Rnd): void {
  const L = layoutFor(4);
  const d = C.holocaust;
  kicker(ctx, L, d.kicker);
  stampText(ctx, L.x1 - 520, 86, 520, 58, d.stamp, 0.03, rnd);
  const tEnd = title(ctx, L, d.title, 190, 230);
  const artTop = Math.min(440, Math.round(tEnd + 34));
  drawRailway(ctx, L.x0, artTop, L.w, 960 - artTop, rnd);
  const colW = 900;
  flow(ctx, [{ text: d.p1 }, { text: d.p2 }], L.x0, 1000, colW, 1796, 37, 22);
  const rx = L.x0 + colW + 44;
  const rw = L.w - colW - 44;
  label(ctx, rx, 1000, d.routeLabel, OXBLOOD, 20);
  const th = 112;
  let ty = 1048;
  d.route.forEach((r, i) => {
    ctx.save();
    ctx.translate(rx + rw / 2, ty + th / 2);
    ctx.rotate(i % 2 ? 0.012 : -0.012);
    ctx.shadowColor = 'rgba(30,20,10,0.3)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#DCD0B6';
    tornPath(ctx, -rw / 2, -th / 2, rw, th, rnd, 5);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = OXBLOOD;
    ctx.font = `600 20px ${FONT_MONO}`;
    ctx.textBaseline = 'top';
    ctx.fillText(String(i + 1).padStart(2, '0'), -rw / 2 + 18, -th / 2 + 12);
    fitText(ctx, r, -rw / 2 + 18, -th / 2 + 38, rw - 36, th - 46, {
      font: (s) => `600 ${s}px ${FONT_SERIF}`,
      maxSize: 30,
      minSize: 18,
      lineRatio: 1.15,
      color: INK,
    });
    ctx.restore();
    if (i < d.route.length - 1) {
      const ax = rx + rw / 2;
      const ay = ty + th + 3;
      ctx.fillStyle = INK;
      ctx.fillRect(ax - 2, ay, 4, 14);
      ctx.beginPath();
      ctx.moveTo(ax - 10, ay + 12);
      ctx.lineTo(ax + 10, ay + 12);
      ctx.lineTo(ax, ay + 26);
      ctx.closePath();
      ctx.fill();
    }
    ty += th + 36;
  });
  pullQuote(ctx, L.x0, 1850, L.w, 150, d.quote, 46);
  folio(ctx, L, 4);
}

function face5(ctx: Ctx, rnd: Rnd): void {
  const L = layoutFor(5);
  const d = C.trauma;
  kicker(ctx, L, d.kicker);
  stampText(ctx, L.x1 - 560, 86, 560, 58, d.stamp, 0.03, rnd);
  const tEnd = title(ctx, L, d.title, 190, 230);
  const artTop = Math.min(440, Math.round(tEnd + 34));
  drawDesk(ctx, L.x0, artTop, L.w, 1010 - artTop, rnd);
  const stampsTop = 1846;
  flow(ctx, [{ text: d.p1 }, { text: d.p2 }], L.x0, 1050, L.w, stampsTop - 40, 40, 22);
  label(ctx, L.x0, stampsTop - 4, d.stampsLabel, OXBLOOD, 20);
  const gap = 26;
  const sw = (L.w - gap * 2) / 3;
  d.stamps.forEach((s, i) => {
    stampText(ctx, L.x0 + i * (sw + gap), stampsTop + 36, sw, 124, s, (i - 1) * 0.025, rnd);
  });
  folio(ctx, L, 5);
}

function face6(ctx: Ctx, rnd: Rnd): void {
  const L = layoutFor(6);
  const d = C.symbolism;
  kicker(ctx, L, d.kicker);
  title(ctx, L, d.title, 178, 236);
  fitText(ctx, d.intro, L.x0, 436, L.w, 140, {
    font: (s) => `italic 400 ${s}px ${FONT_SERIF}`,
    maxSize: 32,
    minSize: 22,
    lineRatio: 1.36,
    color: INK,
  });
  const kinds = ['mouse', 'cat', 'pig'] as const;
  const ch = 296;
  d.cards.forEach((c, i) => {
    const y = 598 + i * (ch + 20);
    drawEmblem(ctx, kinds[i], L.x0, y, ch - 6, ch - 6, rnd);
    const tx = L.x0 + ch + 28;
    const tw = L.w - ch - 28;
    ctx.save();
    ctx.textBaseline = 'top';
    ctx.font = `48px ${FONT_DISPLAY}`;
    setSpacing(ctx, 1.5);
    ctx.fillStyle = INK;
    ctx.fillText(c.animal, tx, y + 2);
    const aw = ctx.measureText(c.animal).width;
    ctx.fillStyle = OXBLOOD;
    ctx.fillText(' → ', tx + aw, y + 2);
    const bw = ctx.measureText(' → ').width;
    ctx.fillStyle = INK;
    ctx.font = `italic 600 44px ${FONT_SERIF}`;
    setSpacing(ctx, 0);
    ctx.fillText(c.group, tx + aw + bw, y + 4);
    ctx.restore();
    fitText(ctx, c.body, tx, y + 66, tw, ch - 78, {
      font: BODY_FONT,
      maxSize: 35,
      minSize: 20,
      lineRatio: 1.36,
      color: INK,
    });
    if (i < 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(22,19,17,0.45)';
      ctx.lineWidth = 2;
      roughLine(ctx, L.x0, y + ch + 8, L.x1, y + ch + 8, rnd, 2);
      ctx.restore();
    }
  });
  const by = 598 + 3 * (ch + 20) - 6;
  ctx.save();
  ctx.fillStyle = 'rgba(139,35,29,0.1)';
  ctx.fillRect(L.x0, by, L.w, 62);
  ctx.strokeStyle = OXBLOOD;
  ctx.lineWidth = 2;
  ctx.strokeRect(L.x0, by, L.w, 62);
  ctx.restore();
  fitText(ctx, d.badges, L.x0 + 20, by + 16, L.w - 40, 34, {
    font: (s) => `500 ${s}px ${FONT_MONO}`,
    maxSize: 23,
    minSize: 14,
    lineRatio: 1.3,
    color: OXBLOOD,
    align: 'center',
  });
  const ay = by + 86;
  const ah = BOTTOM - ay;
  ctx.save();
  ctx.fillStyle = 'rgba(244,238,223,0.65)';
  ctx.fillRect(L.x0, ay, L.w, ah);
  ctx.restore();
  inkFrame(ctx, L.x0, ay, L.w, ah, rnd, 5);
  drawMaskElastic(ctx, L.x1 - 250, ay + ah - 190, 230, 170, rnd);
  label(ctx, L.x0 + 28, ay + 20, d.answerLabel);
  fitText(ctx, d.answer, L.x0 + 28, ay + 66, L.w - 56 - 240, ah - 84, {
    font: BODY_FONT,
    maxSize: 34,
    minSize: 20,
    lineRatio: 1.36,
    color: INK,
  });
  folio(ctx, L, 6);
}

function face7(ctx: Ctx, rnd: Rnd): void {
  const L = layoutFor(7);
  const d = C.scene;
  kicker(ctx, L, d.kicker);
  title(ctx, L, d.title);
  const pw = (L.w - 28) / 2;
  drawComicPanel(ctx, 0, d.panels[0], L.x0, 446, pw, 410, rnd);
  drawComicPanel(ctx, 1, d.panels[1], L.x0 + pw + 28, 446, pw, 410, rnd);
  drawComicPanel(ctx, 2, d.panels[2], L.x0, 884, L.w, 390, rnd);
  flow(ctx, d.blocks.map((b) => ({ label: b.label, text: b.body })), L.x0, 1316, L.w, BOTTOM, 36, 21);
  folio(ctx, L, 7);
}

function face8(ctx: Ctx, rnd: Rnd): void {
  const L = layoutFor(8);
  const d = C.reflection;
  kicker(ctx, L, d.kicker);
  title(ctx, L, d.title);
  drawClosing(ctx, L.x0, 440, L.w, 410, rnd);
  flow(ctx, d.blocks.map((b) => ({ label: b.label, text: b.body })), L.x0, 888, L.w, 1654, 40, 22);
  const qy = 1684;
  const qh = 160;
  ctx.save();
  ctx.fillStyle = INK;
  tornPath(ctx, L.x0, qy, L.w, qh, rnd, 5);
  ctx.fill();
  ctx.fillStyle = OXBLOOD;
  ctx.fillRect(L.x0 + 24, qy + 14, 120, 6);
  ctx.restore();
  fitText(ctx, d.quote, L.x0 + 40, qy + 32, L.w - 80, qh - 56, {
    font: (s) => `italic 500 ${s}px ${FONT_SERIF}`,
    maxSize: 42,
    minSize: 22,
    lineRatio: 1.25,
    color: PAPER,
  });
  const cy = qy + qh + 28;
  const ch = BOTTOM - cy;
  ctx.save();
  ctx.strokeStyle = OXBLOOD;
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 8]);
  ctx.strokeRect(L.x0, cy, L.w, ch);
  ctx.restore();
  fitText(ctx, d.colophon, L.x0 + 26, cy + 18, L.w - 52, ch - 36, {
    font: (s) => `500 ${s}px ${FONT_MONO}`,
    maxSize: 22,
    minSize: 14,
    lineRatio: 1.45,
    color: OXBLOOD,
    align: 'center',
    spacing: 1,
  });
  folio(ctx, L, 8);
}

/* ----------------------------------------------------------------- API */

const FACES: ((ctx: Ctx, rnd: Rnd) => void)[] = [face1, face2, face3, face4, face5, face6, face7, face8];

export function renderFace(index: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_PX_W;
  canvas.height = PAGE_PX_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas no disponible');
  const rnd = makeRng(1000 + index * 77);
  const faceNo = index + 1;
  paperBase(ctx, rnd);
  FACES[index](ctx, rnd);
  paperFinish(ctx, faceNo % 2 === 1, rnd);
  return canvas;
}

export async function loadFonts(): Promise<void> {
  const specs = [
    `400 40px Anton`,
    `400 40px Newsreader`,
    `italic 400 40px Newsreader`,
    `600 40px Newsreader`,
    `italic 500 40px Newsreader`,
    `500 24px 'IBM Plex Mono'`,
    `600 24px 'IBM Plex Mono'`,
    `500 40px Caveat`,
    `700 40px Caveat`,
  ];
  const timeout = new Promise<void>((r) => setTimeout(r, 6000));
  const loading = (async () => {
    await Promise.all(specs.map((s) => document.fonts.load(s, 'AÁáÑñ¿¡→0123').catch(() => [])));
    await document.fonts.ready;
  })();
  await Promise.race([loading, timeout]);
}

export async function renderAllFaces(onProgress?: (i: number) => void): Promise<HTMLCanvasElement[]> {
  await loadFonts();
  const out: HTMLCanvasElement[] = [];
  for (let i = 0; i < FACES.length; i++) {
    out.push(renderFace(i));
    onProgress?.(i + 1);
    await new Promise((r) => setTimeout(r, 0));
  }
  return out;
}

export { balloon, hatch, PAPER_LIGHT };
