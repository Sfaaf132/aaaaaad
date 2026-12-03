import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { makeRng } from '../textures/zineIllustrations';
import type { PBRSet } from './realDeskAssets';

const BASE = import.meta.env.BASE_URL;

export const BLOTTER = { w: 5.55, d: 3.68, cx: 0, cz: 0.05, h: 0.012 };
export const DESK_TOP = { w: 18, d: 8.8, cz: 0.85 };

export interface StudyEnvironment {
  root: THREE.Group;
  wallMat: THREE.MeshStandardMaterial;
  books?: THREE.Group;
  photos: THREE.Group[];
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d') as CanvasRenderingContext2D];
}

function tex(c: HTMLCanvasElement, srgb: boolean, aniso: number): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso;
  return t;
}

function leatherMaps(aniso: number): { map: THREE.Texture; bump: THREE.Texture } {
  const W = 1480;
  const H = 980;
  const rnd = makeRng(21);
  const [c, x] = canvas(W, H);
  const [b, bx] = canvas(W, H);
  x.fillStyle = '#2b211b';
  x.fillRect(0, 0, W, H);
  bx.fillStyle = '#808080';
  bx.fillRect(0, 0, W, H);
  for (let i = 0; i < 26000; i++) {
    const px = rnd() * W;
    const py = rnd() * H;
    const r = 1 + rnd() * 2.6;
    const v = rnd();
    x.fillStyle = v > 0.5 ? `rgba(120,92,70,${0.03 + rnd() * 0.05})` : `rgba(0,0,0,${0.06 + rnd() * 0.08})`;
    x.beginPath();
    x.arc(px, py, r, 0, Math.PI * 2);
    x.fill();
    bx.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.2)';
    bx.beginPath();
    bx.arc(px, py, r, 0, Math.PI * 2);
    bx.fill();
  }
  for (let i = 0; i < 40; i++) {
    const g = x.createRadialGradient(rnd() * W, rnd() * H, 0, rnd() * W, rnd() * H, 260);
    g.addColorStop(0, 'rgba(80,60,44,0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
  }
  const m = 46;
  x.save();
  x.strokeStyle = '#d3bf9b';
  x.lineWidth = 3.2;
  x.lineCap = 'round';
  x.setLineDash([16, 9]);
  x.strokeRect(m, m, W - 2 * m, H - 2 * m);
  x.restore();
  bx.save();
  bx.strokeStyle = 'rgba(0,0,0,0.75)';
  bx.lineWidth = 7;
  bx.setLineDash([16, 9]);
  bx.strokeRect(m, m, W - 2 * m, H - 2 * m);
  bx.strokeStyle = 'rgba(0,0,0,0.5)';
  bx.lineWidth = 5;
  bx.setLineDash([]);
  bx.strokeRect(m - 14, m - 14, W - 2 * m + 28, H - 2 * m + 28);
  bx.restore();
  for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H]]) {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, 90);
    g.addColorStop(0, 'rgba(150,120,90,0.35)');
    g.addColorStop(1, 'rgba(150,120,90,0)');
    x.fillStyle = g;
    x.fillRect(cx - 90, cy - 90, 180, 180);
  }
  return { map: tex(c, true, aniso), bump: tex(b, false, aniso) };
}

function corkTexture(aniso: number): THREE.Texture {
  const W = 1280;
  const H = 620;
  const rnd = makeRng(8);
  const [c, x] = canvas(W, H);
  x.fillStyle = '#b98b5a';
  x.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) {
    const r = 1.5 + rnd() * 5;
    const v = rnd();
    x.fillStyle = v > 0.55 ? `rgba(225,185,135,${0.25 + rnd() * 0.3})` : v > 0.2 ? `rgba(120,80,45,${0.2 + rnd() * 0.3})` : `rgba(70,45,25,${0.2 + rnd() * 0.3})`;
    x.beginPath();
    x.ellipse(rnd() * W, rnd() * H, r, r * (0.5 + rnd() * 0.6), rnd() * 3, 0, Math.PI * 2);
    x.fill();
  }
  return tex(c, true, aniso);
}

function indexCard(aniso: number): THREE.Texture {
  const [c, x] = canvas(700, 430);
  x.fillStyle = '#f4ecd8';
  x.fillRect(0, 0, 700, 430);
  x.strokeStyle = 'rgba(190,60,55,0.7)';
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(0, 70);
  x.lineTo(700, 70);
  x.stroke();
  x.strokeStyle = 'rgba(80,120,190,0.35)';
  x.lineWidth = 2;
  for (let y = 120; y < 430; y += 46) {
    x.beginPath();
    x.moveTo(0, y);
    x.lineTo(700, y);
    x.stroke();
  }
  x.fillStyle = '#2b2622';
  x.font = "34px 'Special Elite', 'Courier New', monospace";
  x.fillText('PAUTA · 1° MEDIO', 34, 50);
  x.font = "30px 'Special Elite', 'Courier New', monospace";
  x.fillText('8 CARAS · MAUS', 34, 116);
  x.font = "italic 32px Newsreader, Georgia, serif";
  x.fillStyle = '#1e325c';
  x.fillText('Vladek, Anja, Holocausto,', 34, 176);
  x.fillText('Trauma, Simbolismo,', 34, 222);
  x.fillText('Diarios', 34, 268);
  return tex(c, true, aniso);
}

function shadowTexture(): THREE.CanvasTexture {
  const [c, x] = canvas(256, 256);
  x.filter = 'blur(16px)';
  x.fillStyle = 'rgba(0,0,0,0.9)';
  x.beginPath();
  x.roundRect(40, 40, 176, 176, 18);
  x.fill();
  return new THREE.CanvasTexture(c);
}

const std = (color: number, roughness = 0.6, metalness = 0): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

function pin(color: number): THREE.Group {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.2 }));
  head.position.z = 0.05;
  head.castShadow = true;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8), std(0xc9a24a, 0.3, 0.9));
  stem.rotation.x = Math.PI / 2;
  stem.position.z = 0.02;
  g.add(head, stem);
  return g;
}

export async function buildStudyEnvironment(wood: PBRSet, plaster: PBRSet, aniso: number): Promise<StudyEnvironment> {
  const root = new THREE.Group();
  const deskMat = new THREE.MeshStandardMaterial({
    map: wood.map,
    normalMap: wood.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: wood.roughnessMap,
    roughness: 0.86,
    color: 0xc2ab94,
    envMapIntensity: 0.9,
  });
  const walnut = new THREE.MeshStandardMaterial({ map: wood.map, normalMap: wood.normalMap, roughnessMap: wood.roughnessMap, roughness: 0.7, color: 0x6a4a34 });

  /* ------------------------------------------------------------ desk */
  const top = new THREE.Mesh(new THREE.BoxGeometry(DESK_TOP.w, 0.32, DESK_TOP.d), deskMat);
  top.position.set(0, -0.16, DESK_TOP.cz);
  top.receiveShadow = true;
  root.add(top);
  root.add(box(18.3, 0.12, 0.16, walnut, 0, -0.06, 5.33, false));
  root.add(box(0.16, 0.12, 8.96, walnut, -9.08, -0.06, 0.85, false));
  root.add(box(0.16, 0.12, 8.96, walnut, 9.08, -0.06, 0.85, false));
  root.add(box(17.2, 0.5, 0.2, walnut, 0, -0.55, 4.6, false));
  root.add(box(0.5, 0.2, 0.05, std(0xb8924a, 0.3, 0.9), 0, -0.5, 4.73, false));
  root.add(box(18, 0.1, 0.22, walnut, 0, 0.05, -3.45));

  /* --------------------------------------------------------- blotter */
  const lm = leatherMaps(aniso);
  const blotter = new THREE.Mesh(
    new THREE.BoxGeometry(BLOTTER.w, BLOTTER.h, BLOTTER.d),
    [std(0x1d1612, 0.8), std(0x1d1612, 0.8), new THREE.MeshStandardMaterial({ map: lm.map, bumpMap: lm.bump, bumpScale: 1.2, roughness: 0.72, metalness: 0.02 }), std(0x1d1612, 0.8), std(0x1d1612, 0.8), std(0x1d1612, 0.8)],
  );
  blotter.position.set(BLOTTER.cx, BLOTTER.h / 2, BLOTTER.cz);
  blotter.receiveShadow = true;
  blotter.castShadow = true;
  root.add(blotter);
  const rim = new THREE.Mesh(new THREE.PlaneGeometry(BLOTTER.w + 0.5, BLOTTER.d + 0.5), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.7 }));
  rim.rotation.x = -Math.PI / 2;
  rim.position.set(BLOTTER.cx, 0.0012, BLOTTER.cz);
  root.add(rim);

  /* ------------------------------------------------------------ wall */
  const wallMat = new THREE.MeshStandardMaterial({ map: plaster.map, normalMap: plaster.normalMap, roughnessMap: plaster.roughnessMap, roughness: 1, color: 0x4d4137 });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(34, 24), wallMat);
  wall.position.set(0, 6, -4.6);
  wall.receiveShadow = true;
  root.add(wall);
  root.add(box(34, 0.5, 0.12, walnut, 0, -3.2, -4.53, false));
  root.add(box(34, 0.14, 0.1, walnut, 0, 0.55, -4.54));
  root.add(box(34, 0.5, 0.08, walnut, 0, 0.3, -4.55));

  /* ------------------------------------------------------- corkboard */
  const bw = 5.4;
  const bh = 2.55;
  const bc = new THREE.Vector3(0.35, 2.35, -4.52);
  const board = new THREE.Group();
  board.position.copy(bc);
  const cork = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshStandardMaterial({ map: corkTexture(aniso), roughness: 0.95 }));
  cork.receiveShadow = true;
  board.add(cork);
  const fr = 0.16;
  board.add(box(bw + 2 * fr, fr, 0.09, walnut, 0, bh / 2 + fr / 2, 0.04));
  board.add(box(bw + 2 * fr, fr, 0.09, walnut, 0, -bh / 2 - fr / 2, 0.04));
  board.add(box(fr, bh, 0.09, walnut, -bw / 2 - fr / 2, 0, 0.04));
  board.add(box(fr, bh, 0.09, walnut, bw / 2 + fr / 2, 0, 0.04));
  root.add(board);

  const tl = new THREE.TextureLoader();
  const clip = (file: string | THREE.Texture, w: number, aspect: number, x: number, y: number, rot: number, z: number, pinColor: number): THREE.Vector3 => {
    const t = typeof file === 'string' ? tl.load(`${BASE}images/${file}`) : file;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    const h = w / aspect;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.z = rot;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.1, h + 0.1), std(0xefe7d4, 0.9));
    back.castShadow = true;
    back.receiveShadow = true;
    const img = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, color: 0xd9d2c4 }));
    img.position.z = 0.003;
    img.receiveShadow = true;
    back.position.z = 0;
    g.add(back, img);
    const p = pin(pinColor);
    p.position.set(0, h / 2 - 0.05, 0.004);
    g.add(p);
    board.add(g);
    return new THREE.Vector3(x, y + h / 2 - 0.05, z + 0.1);
  };
  const pSos = clip('sosnowiec-ghetto.jpg', 1.5, 1.448, -1.85, 0.2, -0.05, 0.02, 0xb8261e);
  const pAus = clip('auschwitz-tracks.jpg', 1.5, 1.5, -0.2, 0.3, 0.04, 0.022, 0xc9a24a);
  clip('art-spiegelman.jpg', 0.92, 0.76, 1.3, 0.05, -0.03, 0.024, 0xb8261e);
  clip('maus-cover-vol2.jpg', 0.78, 0.708, 2.15, -0.05, 0.05, 0.026, 0xc9a24a);
  const pCard = clip(indexCard(aniso), 1.4, 700 / 430, -0.9, -0.62, -0.02, 0.028, 0xb8261e);
  const yarn = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([pSos, new THREE.Vector3((pSos.x + pAus.x) / 2, Math.min(pSos.y, pAus.y) - 0.18, 0.12), pAus, new THREE.Vector3(-0.6, -0.1, 0.13), pCard]),
    new THREE.LineBasicMaterial({ color: 0xa3201a }),
  );
  board.add(yarn);

  const photos = [
    { file: 'sosnowiec-ghetto.jpg', aspect: 941 / 650, x: -1.65, angle: -0.18 },
    { file: 'auschwitz-tracks.jpg', aspect: 1280 / 853, x: -0.55, angle: 0.12 },
  ].map(({ file, aspect, x, angle }) => {
    const w = 0.83;
    const h = w / aspect;
    const map = tl.load(`${BASE}images/${file}`);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = aniso;
    const photo = new THREE.Group();
    photo.position.set(x, 0, -2.35);
    photo.rotation.y = angle;
    const card = box(w + 0.09, 0.018, h + 0.09, std(0xf0e4cb, 0.86), 0, 0.009, 0);
    const image = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.76 }));
    image.rotation.x = -Math.PI / 2;
    image.position.y = 0.019;
    image.receiveShadow = true;
    photo.add(card, image);
    return photo;
  });

  /* ------------------------------------------------------- shelf + books */
  const shelf = new THREE.Group();
  shelf.position.set(4.65, 2.65, -4.25);
  shelf.add(box(3.2, 0.08, 0.58, walnut, 0, 0, 0));
  for (const sx of [-1.2, 1.2]) {
    shelf.add(box(0.06, 0.4, 0.06, std(0x1d1b19, 0.5, 0.7), sx, -0.24, -0.22));
    shelf.add(box(0.06, 0.06, 0.46, std(0x1d1b19, 0.5, 0.7), sx, -0.07, 0.0));
  }
  root.add(shelf);

  let stack: THREE.Group | undefined;
  try {
    const gltf = await new GLTFLoader().loadAsync(`${BASE}assets3d/models/book_encyclopedia_set_01/book_encyclopedia_set_01.gltf`);
    const books: THREE.Object3D[] = [];
    gltf.scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) books.push(o);
    });
    const mk = (i: number): THREE.Group => {
      const src = books[i % books.length] as THREE.Mesh;
      const m = src.clone();
      m.position.set(0, 0, 0);
      m.rotation.set(0, 0, 0);
      m.scale.setScalar(1);
      m.castShadow = true;
      m.receiveShadow = true;
      const g = new THREE.Group();
      g.add(m);
      g.scale.setScalar(3.6);
      g.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(g);
      m.position.set(-(bb.min.x + bb.max.x) / 2 / 3.6, -bb.min.y / 3.6, -(bb.min.z + bb.max.z) / 2 / 3.6);
      return g;
    };
    const standing = [-1.25, -1.07, -0.9, -0.72, -0.55];
    standing.forEach((x, i) => {
      const b = mk(i);
      b.position.set(x, 0.04, 0);
      b.rotation.y = Math.PI;
      shelf.add(b);
    });
    const lean = mk(5);
    lean.position.set(-0.3, 0.04, 0);
    lean.rotation.set(0, Math.PI, 0.2);
    shelf.add(lean);
    const flat = (idx: number, x: number, y: number): void => {
      const b = mk(idx);
      b.rotation.set(0, 0.1, Math.PI / 2);
      b.position.set(x, y, 0);
      shelf.add(b);
    };
    flat(6, 0.9, 0.04 + 0.14);
    flat(7, 0.95, 0.04 + 0.3);
    stack = new THREE.Group();
    stack.position.set(3.35, 0, -2.55);
    let height = 0;
    [8, 9, 10].forEach((idx, i) => {
      const b = mk(idx);
      b.rotation.set(0, 0.35 - i * 0.28, Math.PI / 2);
      const bounds = new THREE.Box3().setFromObject(b);
      const center = bounds.getCenter(new THREE.Vector3());
      b.position.set(-center.x, height - bounds.min.y, -center.z);
      height += bounds.max.y - bounds.min.y;
      stack?.add(b);
    });
  } catch {
    stack = undefined;
  }
  return { root, wallMat, books: stack, photos };
}
