import { ImageId } from './imageLoader';
import { FONT_MONO, Rnd, makeRng, setLetterSpacing, wrapLines } from './zineIllustrations';

export type Imgs = Record<ImageId, HTMLImageElement>;
export type Grade = 'comic-ink' | 'archival-bw' | 'warm-print' | 'raw';

export interface Crop {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface PrintSurface {
  ctx: CanvasRenderingContext2D;
  rctx: CanvasRenderingContext2D;
  rnd: Rnd;
  W: number;
  H: number;
  imgs: Imgs;
  tapes: (() => void)[];
}

const ROUGH_PAPER = 240;
const ROUGH_PRINT = 155;
const ROUGH_TAPE = 52;

function mk(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  if (!x) throw new Error('2D canvas no disponible');
  return [c, x];
}

export function createPrintSurface(W: number, H: number, seed: number, imgs: Imgs): { surf: PrintSurface; albedo: HTMLCanvasElement; roughness: HTMLCanvasElement } {
  const [albedo, ctx] = mk(W, H);
  const [roughness, rctx] = mk(W / 2, H / 2);
  rctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
  rctx.fillStyle = `rgb(${ROUGH_PAPER},${ROUGH_PAPER},${ROUGH_PAPER})`;
  rctx.fillRect(0, 0, W, H);
  return { surf: { ctx, rctx, rnd: makeRng(seed), W, H, imgs, tapes: [] }, albedo, roughness };
}

function tile(c: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number, scale: number, mode: GlobalCompositeOperation, alpha: number, ox = 0, oy = 0): void {
  if (!img.width) return;
  const pat = c.createPattern(img, 'repeat');
  if (!pat) return;
  pat.setTransform(new DOMMatrix().translate(ox, oy).scale(scale));
  c.save();
  c.globalCompositeOperation = mode;
  c.globalAlpha = alpha;
  c.fillStyle = pat;
  c.fillRect(0, 0, w, h);
  c.restore();
}

/** Real photographed cotton paper substrate (warm cream) or deep letterpress charcoal for the cover. */
export function drawRealPaperSheet(S: PrintSurface, variant: 'cover' | 'interior', spineLeft: boolean): void {
  const { ctx: c, rnd: r, W, H } = S;
  const cover = variant === 'cover';
  c.fillStyle = cover ? '#141210' : '#ede6d8';
  c.fillRect(0, 0, W, H);
  const cotton = S.imgs['paper-cotton'];
  if (cover) tile(c, cotton, W, H, 1.5, 'overlay', 0.4);
  else tile(c, cotton, W, H, 1.5, 'multiply', 0.55);
  if (cover) {
    const sx = spineLeft ? 0 : W;
    const dir = spineLeft ? 1 : -1;
    for (let i = 0; i < 300; i++) {
      const y = r() * H;
      const x = sx + dir * (r() * r() * 60);
      c.strokeStyle = `rgba(240,236,226,${0.1 + r() * 0.35})`;
      c.lineWidth = 0.8 + r() * 1.6;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + dir * (4 + r() * 18), y + (r() - 0.5) * 14);
      c.stroke();
    }
    c.strokeStyle = 'rgba(240,236,226,0.22)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(sx + dir * 14, 0);
    c.lineTo(sx + dir * 14, H);
    c.stroke();
  }
}

export interface KraftOpts {
  content?: (c: CanvasRenderingContext2D, w: number, h: number) => void;
}

/** Real photographed kraft paper card with an ultra-soft contact shadow. */
export function drawKraftBlock(S: PrintSurface, x: number, y: number, w: number, h: number, o: KraftOpts = {}): void {
  const c = S.ctx;
  c.save();
  c.shadowColor = 'rgba(20,14,8,0.18)';
  c.shadowBlur = 14;
  c.shadowOffsetY = 4;
  c.fillStyle = '#c9ad82';
  c.fillRect(x, y, w, h);
  c.restore();
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.translate(x, y);
  c.fillStyle = '#cdb287';
  c.fillRect(0, 0, w, h);
  tile(c, S.imgs['paper-kraft'], w, h, 1.1, 'multiply', 0.9, -S.rnd() * 300, -S.rnd() * 300);
  c.fillStyle = 'rgba(244,236,220,0.46)';
  c.fillRect(0, 0, w, h);
  c.restore();
  c.save();
  c.strokeStyle = 'rgba(60,40,18,0.35)';
  c.lineWidth = 1;
  c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  c.restore();
  if (o.content) {
    c.save();
    c.translate(x, y);
    o.content(c, w, h);
    c.restore();
  }
}

function gradeImage(img: HTMLImageElement, crop: Crop | undefined, tw: number, th: number, grade: Grade, rnd: Rnd): HTMLCanvasElement {
  const [cv, c] = mk(Math.max(2, Math.round(tw)), Math.max(2, Math.round(th)));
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
      let t = (l - 0.5) * 1.18 + 0.5 + (rnd() - 0.5) * 0.05;
      t = Math.min(1, Math.max(0, t));
      R = 27 + (235 - 27) * t;
      G = 24 + (226 - 24) * t;
      B = 21 + (207 - 21) * t;
    } else if (grade === 'comic-ink') {
      R = (((R - 128) * 1.1 + 128) * 238) / 255;
      G = (((G - 128) * 1.1 + 128) * 231) / 255;
      B = (((B - 128) * 1.1 + 128) * 216) / 255;
      R = Math.max(18, R);
      G = Math.max(16, G);
      B = Math.max(14, B);
    } else {
      const m = l * 255;
      R = ((R * 0.88 + m * 0.12 - 128) * 1.04 + 128) * (246 / 255);
      G = ((G * 0.88 + m * 0.12 - 128) * 1.04 + 128) * (238 / 255);
      B = ((B * 0.88 + m * 0.12 - 128) * 1.04 + 128) * (222 / 255);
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

export interface PlateOpts {
  crop?: Crop;
  grade?: Grade;
  fig?: string;
  angle?: number;
  tape?: boolean;
  captionColor?: string;
  captionAlign?: CanvasTextAlign;
  margin?: number;
  borderColor?: string;
  flat?: boolean;
}

export interface PlateResult {
  ix: number;
  iy: number;
  iw: number;
  ih: number;
  bottom: number;
}

const MARGIN = 9;

/** Museum plate: warm print margin (or a bare ink border when margin = 0), graded image and a Plex Mono figure caption. h = 0 follows the crop aspect. */
export function drawArchivalPlate(S: PrintSurface, id: ImageId, x: number, y: number, w: number, h: number, o: PlateOpts = {}): PlateResult {
  const img = S.imgs[id];
  const c = S.ctx;
  const m = o.margin ?? MARGIN;
  const cr = o.crop ?? { sx: 0, sy: 0, sw: 1, sh: 1 };
  const aspect = img.width ? (cr.sw * img.width) / (cr.sh * img.height) : 1.3;
  const iw = w - 2 * m;
  const ih = h > 0 ? h - 2 * m : iw / aspect;
  const oh = ih + 2 * m;
  const graded = gradeImage(img, o.crop, iw, ih, o.grade ?? 'raw', S.rnd);
  const ang = o.angle ?? 0;
  c.save();
  c.translate(x + w / 2, y + oh / 2);
  c.rotate(ang);
  if (!o.flat) {
    c.shadowColor = 'rgba(20,14,8,0.22)';
    c.shadowBlur = 12;
    c.shadowOffsetY = 4;
  }
  c.fillStyle = m > 0 ? '#f3eee1' : '#000';
  c.fillRect(-w / 2, -oh / 2, w, oh);
  c.shadowColor = 'transparent';
  c.drawImage(graded, -w / 2 + m, -oh / 2 + m, iw, ih);
  c.strokeStyle = o.borderColor ?? (m > 0 ? 'rgba(24,20,16,0.55)' : 'rgba(22,19,17,0.95)');
  c.lineWidth = m > 0 ? 1.2 : 2.5;
  c.strokeRect(-w / 2 + m, -oh / 2 + m, iw, ih);
  c.restore();
  if (o.tape) queueTape(S, x + w / 2, y + 2, 110, 34, ang * 2 + 0.05);
  let bottom = y + oh;
  if (o.fig) {
    c.save();
    c.font = `500 19px ${FONT_MONO}`;
    setLetterSpacing(c, 0.5);
    c.fillStyle = o.captionColor ?? '#4a4036';
    c.textBaseline = 'top';
    const align = o.captionAlign ?? 'left';
    c.textAlign = align;
    const lines = wrapLines(c, o.fig, w);
    const ax = align === 'center' ? x + w / 2 : x;
    lines.forEach((l, i) => c.fillText(l, ax, y + oh + 12 + i * 25));
    bottom = y + oh + 12 + lines.length * 25;
    c.restore();
  }
  return { ix: x + m, iy: y + m, iw, ih, bottom };
}

/** Aspect-preserved artwork centred on cx whose four edges feather into the page colour. */
export function drawFeatheredArt(S: PrintSurface, id: ImageId, cx: number, y: number, h: number, crop: Crop, grade: Grade, fadeColor: string, fade: number): void {
  const img = S.imgs[id];
  const aspect = img.width ? (crop.sw * img.width) / (crop.sh * img.height) : 1;
  const w = h * aspect;
  const x = cx - w / 2;
  const c = S.ctx;
  c.drawImage(gradeImage(img, crop, w, h, grade, S.rnd), x, y, w, h);
  const edge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number): void => {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(${fadeColor},1)`);
    g.addColorStop(1, `rgba(${fadeColor},0)`);
    c.fillStyle = g;
    c.fillRect(rx, ry, rw, rh);
  };
  edge(x - 2, 0, x + fade, 0, x - 2, y, fade + 2, h);
  edge(x + w + 2, 0, x + w - fade, 0, x + w - fade, y, fade + 2, h);
  edge(0, y - 2, 0, y + fade * 1.3, x - 2, y - 2, w + 4, fade * 1.3 + 2);
  edge(0, y + h + 2, 0, y + h - fade * 1.4, x - 2, y + h - fade * 1.4, w + 4, fade * 1.4 + 2);
}

export interface BleedOpts {
  crop?: Crop;
  grade?: Grade;
  fadeColor?: string;
  fadeTop?: number;
  fadeBottom?: number;
  fadeTopAlpha?: number;
  fadeBottomAlpha?: number;
}

/** Edge-to-edge artwork (cover-fit) with optional feathered dark gradients along the top and bottom. */
export function drawFullBleed(S: PrintSurface, id: ImageId, x: number, y: number, w: number, h: number, o: BleedOpts = {}): void {
  const c = S.ctx;
  const graded = gradeImage(S.imgs[id], o.crop, w, h, o.grade ?? 'raw', S.rnd);
  c.drawImage(graded, x, y, w, h);
  const col = o.fadeColor ?? '20,18,16';
  if (o.fadeTop) {
    const g = c.createLinearGradient(0, y, 0, y + o.fadeTop);
    g.addColorStop(0, `rgba(${col},${o.fadeTopAlpha ?? 1})`);
    g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g;
    c.fillRect(x, y, w, o.fadeTop);
  }
  if (o.fadeBottom) {
    const g = c.createLinearGradient(0, y + h, 0, y + h - o.fadeBottom);
    g.addColorStop(0, `rgba(${col},${o.fadeBottomAlpha ?? 1})`);
    g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g;
    c.fillRect(x, y + h - o.fadeBottom, w, o.fadeBottom);
  }
}

/** Single delicate translucent archival tape tab (drawn at the very end so its gloss lands in the roughness map). */
export function queueTape(S: PrintSurface, cx: number, cy: number, len: number, wid: number, angle: number): void {
  S.tapes.push(() => {
    const draw = (c: CanvasRenderingContext2D, albedo: boolean): void => {
      c.save();
      c.translate(cx, cy);
      c.rotate(angle);
      c.beginPath();
      const n = 6;
      c.moveTo(-len / 2, -wid / 2);
      for (let k = 0; k <= n; k++) c.lineTo(-len / 2 + (k % 2 ? 4 : 0), -wid / 2 + (k * wid) / n);
      c.lineTo(len / 2, wid / 2);
      for (let k = n; k >= 0; k--) c.lineTo(len / 2 - (k % 2 ? 4 : 0), -wid / 2 + (k * wid) / n);
      c.closePath();
      if (albedo) {
        c.shadowColor = 'rgba(30,20,10,0.22)';
        c.shadowBlur = 5;
        c.shadowOffsetY = 2;
        c.fillStyle = 'rgba(240,238,226,0.30)';
        c.fill();
        c.shadowColor = 'transparent';
        c.strokeStyle = 'rgba(255,255,255,0.5)';
        c.lineWidth = 1.2;
        c.stroke();
        c.save();
        c.clip();
        const g = c.createLinearGradient(-len / 2, -wid / 2, len / 2, wid / 2);
        g.addColorStop(0.3, 'rgba(255,255,255,0)');
        g.addColorStop(0.45, 'rgba(255,255,255,0.35)');
        g.addColorStop(0.6, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(-len / 2, -wid / 2, len, wid);
        c.restore();
      } else {
        c.fillStyle = `rgb(${ROUGH_TAPE},${ROUGH_TAPE},${ROUGH_TAPE})`;
        c.fill();
      }
      c.restore();
    };
    draw(S.ctx, true);
    draw(S.rctx, false);
  });
}

/** Ink absorbs into the cotton fibres, binding fold shadow, trimmed-edge vignette and the synced roughness map. */
export function applyPhysicalPrintFinish(S: PrintSurface, spineLeft: boolean, cover: boolean, albedo: HTMLCanvasElement, roughness: HTMLCanvasElement): void {
  const { ctx: c, W, H } = S;
  tile(c, S.imgs['paper-cotton'], W, H, 1.5, 'multiply', cover ? 0.1 : 0.18, 200, 300);

  const gw = 190;
  const g = c.createLinearGradient(spineLeft ? 0 : W, 0, spineLeft ? gw : W - gw, 0);
  g.addColorStop(0, 'rgba(24,16,8,0.5)');
  g.addColorStop(0.12, 'rgba(24,16,8,0.28)');
  g.addColorStop(0.5, 'rgba(24,16,8,0.07)');
  g.addColorStop(1, 'rgba(24,16,8,0)');
  c.fillStyle = g;
  c.fillRect(spineLeft ? 0 : W - gw, 0, gw, H);
  c.strokeStyle = 'rgba(20,12,6,0.3)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(spineLeft ? 1 : W - 1, 0);
  c.lineTo(spineLeft ? 1 : W - 1, H);
  c.stroke();
  const vg = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number): void => {
    const gg = c.createLinearGradient(x0, y0, x1, y1);
    gg.addColorStop(0, 'rgba(70,50,28,0.16)');
    gg.addColorStop(1, 'rgba(70,50,28,0)');
    c.fillStyle = gg;
    c.fillRect(rx, ry, rw, rh);
  };
  vg(0, 0, 0, 80, 0, 0, W, 80);
  vg(0, H, 0, H - 80, 0, H - 80, W, 80);
  vg(spineLeft ? W : 0, 0, spineLeft ? W - 70 : 70, 0, spineLeft ? W - 70 : 0, 0, 70, H);

  const rc = roughness.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  const [tmp, tx] = mk(roughness.width, roughness.height);
  tx.drawImage(albedo, 0, 0, tmp.width, tmp.height);
  const src = tx.getImageData(0, 0, tmp.width, tmp.height);
  const out = rc.createImageData(tmp.width, tmp.height);
  for (let i = 0; i < src.data.length; i += 4) {
    const l = (src.data[i] * 0.3 + src.data[i + 1] * 0.59 + src.data[i + 2] * 0.11) / 255;
    const ink = Math.min(1, Math.max(0, (0.78 - l) / 0.4));
    const v = ROUGH_PAPER - (ROUGH_PAPER - ROUGH_PRINT) * ink;
    out.data[i] = out.data[i + 1] = out.data[i + 2] = v;
    out.data[i + 3] = 255;
  }
  rc.setTransform(1, 0, 0, 1, 0, 0);
  rc.putImageData(out, 0, 0);
  rc.setTransform(0.5, 0, 0, 0.5, 0, 0);
  for (const t of S.tapes) t();
}
