import * as THREE from 'three';
import { makeRng } from './zineIllustrations';

function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas no disponible');
  return [c, ctx];
}

function linearTexture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function srgbTexture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Cotton / newsprint fibre bump shared by every page. */
export function createPaperBumpMap(): THREE.CanvasTexture {
  const [c, ctx] = canvasOf(1024, 1448);
  const rnd = makeRng(7);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, c.width, c.height);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (rnd() - 0.5) * 46;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  ctx.lineCap = 'round';
  for (let i = 0; i < 9000; i++) {
    const x = rnd() * c.width;
    const y = rnd() * c.height;
    const a = rnd() * Math.PI * 2;
    const l = 8 + rnd() * 34;
    const bright = rnd() > 0.5;
    ctx.strokeStyle = bright ? `rgba(255,255,255,${0.1 + rnd() * 0.22})` : `rgba(0,0,0,${0.1 + rnd() * 0.22})`;
    ctx.lineWidth = 0.8 + rnd() * 1.3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (rnd() - 0.5) * 8, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  return linearTexture(c);
}

/** Roughness (green channel): matte paper 0.86, smoother 0.48 where ink / tape sits. */
export function createRoughnessMapFromFace(face: HTMLCanvasElement): THREE.CanvasTexture {
  const w = 512;
  const h = 724;
  const [c, ctx] = canvasOf(w, h);
  ctx.drawImage(face, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
    const ink = Math.min(1, Math.max(0, (0.83 - lum) / 0.55));
    const warm = d[i] > d[i + 1] && d[i + 1] > d[i + 2] && d[i] - d[i + 2] > 28 && lum > 0.45 && lum < 0.82;
    let r = 0.9 - 0.07 * ink;
    if (warm) r = 0.58;
    const v = Math.round(r * 255);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return linearTexture(c);
}

export interface PBRMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function createWoodMaps(): PBRMaps {
  const w = 1024;
  const h = 1024;
  const rnd = makeRng(42);
  const [col, cx] = canvasOf(w, h);
  const [bump, bx] = canvasOf(w, h);
  const [rough, rx] = canvasOf(w, h);
  cx.fillStyle = '#523520';
  cx.fillRect(0, 0, w, h);
  bx.fillStyle = '#808080';
  bx.fillRect(0, 0, w, h);
  rx.fillStyle = '#b0b0b0';
  rx.fillRect(0, 0, w, h);
  for (let pl = 0; pl < 4; pl++) {
    cx.fillStyle = pl % 2 ? 'rgba(120,76,38,0.16)' : 'rgba(20,10,4,0.12)';
    cx.fillRect(0, pl * 256, w, 256);
  }
  for (let band = 0; band < 70; band++) {
    const y0 = rnd() * h;
    const thick = 6 + rnd() * 46;
    const tone = rnd();
    cx.fillStyle = tone > 0.5 ? `rgba(94,58,32,${0.1 + rnd() * 0.18})` : `rgba(18,10,5,${0.1 + rnd() * 0.22})`;
    cx.fillRect(0, y0, w, thick);
    cx.fillRect(0, y0 - h, w, thick);
  }
  for (let i = 0; i < 520; i++) {
    const y0 = rnd() * h;
    const amp = 1 + rnd() * 5;
    const fr = 0.004 + rnd() * 0.01;
    const ph = rnd() * 6;
    const dark = rnd() > 0.4;
    const a = 0.08 + rnd() * 0.3;
    const lw = 0.6 + rnd() * 1.8;
    for (const [ctx2, style] of [
      [cx, dark ? `rgba(14,7,3,${a})` : `rgba(130,86,50,${a * 0.7})`],
      [bx, dark ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.6})`],
      [rx, dark ? `rgba(255,255,255,${a * 0.4})` : `rgba(0,0,0,${a * 0.3})`],
    ] as [CanvasRenderingContext2D, string][]) {
      ctx2.strokeStyle = style;
      ctx2.lineWidth = lw;
      ctx2.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const y = y0 + Math.sin(x * fr + ph) * amp + Math.sin(x * fr * 3.1 + ph) * amp * 0.3;
        if (x === 0) ctx2.moveTo(x, y);
        else ctx2.lineTo(x, y);
      }
      ctx2.stroke();
    }
  }
  for (let pl = 0; pl < 4; pl++) {
    const y = pl * 256;
    cx.fillStyle = 'rgba(10,5,2,0.8)';
    cx.fillRect(0, y - 1.5, w, 3);
    bx.fillStyle = 'rgba(0,0,0,0.9)';
    bx.fillRect(0, y - 2, w, 4);
    rx.fillStyle = 'rgba(255,255,255,0.4)';
    rx.fillRect(0, y - 2, w, 4);
  }
  for (let k = 0; k < 3; k++) {
    const kx = rnd() * w;
    const ky = rnd() * h;
    for (let r = 4; r < 46; r += 5) {
      cx.strokeStyle = `rgba(12,6,3,${0.25 - r * 0.004})`;
      cx.lineWidth = 2;
      cx.beginPath();
      cx.ellipse(kx, ky, r * 2.4, r, 0, 0, Math.PI * 2);
      cx.stroke();
    }
  }
  return { map: srgbTexture(col), bumpMap: linearTexture(bump), roughnessMap: linearTexture(rough) };
}

export function createMatMaps(): PBRMaps {
  const w = 1400;
  const h = 920;
  const rnd = makeRng(9);
  const [col, cx] = canvasOf(w, h);
  const [bump, bx] = canvasOf(512, 512);
  const [rough, rx] = canvasOf(64, 64);
  cx.fillStyle = '#26292a';
  cx.fillRect(0, 0, w, h);
  const img = cx.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * 7;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  cx.putImageData(img, 0, 0);
  const cm = 40;
  for (let x = 0; x <= w; x += cm / 10) {
    const major = Math.round(x / (cm / 10)) % 10 === 0;
    cx.strokeStyle = major ? 'rgba(198,215,205,0.12)' : 'rgba(198,215,205,0.035)';
    cx.lineWidth = major ? 1.6 : 0.8;
    cx.beginPath();
    cx.moveTo(x, 0);
    cx.lineTo(x, h);
    cx.stroke();
  }
  for (let y = 0; y <= h; y += cm / 10) {
    const major = Math.round(y / (cm / 10)) % 10 === 0;
    cx.strokeStyle = major ? 'rgba(198,215,205,0.12)' : 'rgba(198,215,205,0.035)';
    cx.lineWidth = major ? 1.6 : 0.8;
    cx.beginPath();
    cx.moveTo(0, y);
    cx.lineTo(w, y);
    cx.stroke();
  }
  for (let i = 0; i < 70; i++) {
    cx.strokeStyle = `rgba(215,222,218,${0.04 + rnd() * 0.1})`;
    cx.lineWidth = 0.8 + rnd();
    const x = rnd() * w;
    const y = rnd() * h;
    cx.beginPath();
    cx.moveTo(x, y);
    cx.lineTo(x + (rnd() - 0.5) * 220, y + (rnd() - 0.5) * 60);
    cx.stroke();
  }
  for (let i = 0; i < 9; i++) {
    cx.strokeStyle = 'rgba(150,160,165,0.35)';
    cx.lineWidth = 1.6;
    cx.beginPath();
    const x = 80 + rnd() * (w - 160);
    const y = 80 + rnd() * (h - 160);
    cx.moveTo(x, y);
    cx.lineTo(x + 14 + rnd() * 40, y + (rnd() - 0.5) * 10);
    cx.stroke();
  }
  for (let i = 0; i < 5; i++) {
    cx.fillStyle = 'rgba(230,226,214,0.1)';
    cx.beginPath();
    cx.ellipse(rnd() * w, rnd() * h, 6 + rnd() * 14, 4 + rnd() * 8, rnd() * 3, 0, Math.PI * 2);
    cx.fill();
  }
  cx.fillStyle = 'rgba(198,215,205,0.5)';
  cx.font = '16px monospace';
  for (let x = cm * 5; x < w; x += cm * 5) cx.fillText(String(Math.round(x / cm)), x + 3, 18);
  for (let y = cm * 5; y < h; y += cm * 5) cx.fillText(String(Math.round(y / cm)), 4, y - 3);
  for (let i = 0; i < 40; i++) {
    cx.strokeStyle = `rgba(215,225,220,${0.03 + rnd() * 0.05})`;
    cx.lineWidth = 1;
    cx.beginPath();
    const x = rnd() * w;
    const y = rnd() * h;
    cx.moveTo(x, y);
    cx.lineTo(x + (rnd() - 0.5) * 120, y + (rnd() - 0.5) * 40);
    cx.stroke();
  }
  const bi = bx.createImageData(512, 512);
  for (let i = 0; i < bi.data.length; i += 4) {
    const v = 128 + (rnd() - 0.5) * 60;
    bi.data[i] = bi.data[i + 1] = bi.data[i + 2] = v;
    bi.data[i + 3] = 255;
  }
  bx.putImageData(bi, 0, 0);
  rx.fillStyle = '#e0e0e0';
  rx.fillRect(0, 0, 64, 64);
  const m = srgbTexture(col);
  m.wrapS = m.wrapT = THREE.ClampToEdgeWrapping;
  return { map: m, bumpMap: linearTexture(bump), roughnessMap: linearTexture(rough) };
}

export function createRulerTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvasOf(2048, 128);
  ctx.fillStyle = '#b8924a';
  ctx.fillRect(0, 0, 2048, 128);
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(255,240,190,0.5)');
  g.addColorStop(0.5, 'rgba(255,240,190,0)');
  g.addColorStop(1, 'rgba(60,40,10,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 2048, 128);
  ctx.strokeStyle = '#2b2008';
  ctx.fillStyle = '#2b2008';
  ctx.font = '20px monospace';
  for (let i = 0; i <= 200; i++) {
    const x = 10 + i * 10;
    const len = i % 10 === 0 ? 46 : i % 5 === 0 ? 32 : 20;
    ctx.lineWidth = i % 10 === 0 ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, len);
    ctx.stroke();
    if (i % 10 === 0 && i > 0) ctx.fillText(String(i / 10), x - 6, 74);
  }
  const t = srgbTexture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function createDustSprite(): THREE.CanvasTexture {
  const [c, ctx] = canvasOf(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,240,210,1)');
  g.addColorStop(0.35, 'rgba(255,225,180,0.45)');
  g.addColorStop(1, 'rgba(255,225,180,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return srgbTexture(c);
}

export function createWallMaps(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const w = 1024;
  const h = 1024;
  const rnd = makeRng(5);
  const [col, cx] = canvasOf(w, h);
  const [bump, bx] = canvasOf(w, h);
  cx.fillStyle = '#b9aea0';
  cx.fillRect(0, 0, w, h);
  bx.fillStyle = '#808080';
  bx.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 30 + rnd() * 160;
    const g = cx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rnd() > 0.5 ? 'rgba(255,248,236,0.07)' : 'rgba(70,56,40,0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    cx.fillStyle = g;
    cx.fillRect(x - r, y - r, r * 2, r * 2);
    const g2 = bx.createRadialGradient(x, y, 0, x, y, r * 0.5);
    g2.addColorStop(0, rnd() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.14)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    bx.fillStyle = g2;
    bx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 14000; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const v = rnd();
    cx.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
    cx.fillRect(x, y, 1 + rnd() * 2, 1 + rnd() * 2);
    bx.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)';
    bx.fillRect(x, y, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  const m = srgbTexture(col);
  m.repeat.set(3, 1.5);
  const b = linearTexture(bump);
  b.repeat.set(3, 1.5);
  return { map: m, bumpMap: b };
}
