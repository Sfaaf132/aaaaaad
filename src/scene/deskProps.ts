import * as THREE from 'three';
import { makeRng } from '../textures/zineIllustrations';

const std = (color: number, roughness = 0.5, metalness = 0.0, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

function shadowed<T extends THREE.Object3D>(o: T): T {
  o.traverse((m) => {
    if ((m as THREE.Mesh).isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  return o;
}

function cylX(r: number, len: number, mat: THREE.Material, x: number, seg = 24, r2 = r): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, seg), mat);
  m.rotation.z = Math.PI / 2;
  m.position.x = x;
  return m;
}

function bladeGeometry(len: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.05);
  s.lineTo(len * 0.7, -0.045);
  s.lineTo(len, 0.0);
  s.lineTo(len * 0.7, 0.012);
  s.lineTo(0, 0.05);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, 0);
  g.computeBoundingBox();
  g.translate(0, -(g.boundingBox as THREE.Box3).min.y, 0);
  return g;
}

function scissors(): THREE.Group {
  const steel = std(0xc7ccd1, 0.22, 0.92);
  const plastic = std(0x111111, 0.5, 0.05);
  const g = new THREE.Group();
  for (const sg of [1, -1]) {
    const half = new THREE.Group();
    const blade = new THREE.Mesh(bladeGeometry(1.15), steel);
    blade.scale.z = sg;
    half.add(blade);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.075), plastic);
    stem.position.set(-0.26, 0.03, sg * 0.0);
    half.add(stem);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.034, 12, 32), plastic);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(1, 1.35, 1);
    ring.position.set(-0.6, 0.034, sg * 0.1);
    half.add(ring);
    half.rotation.y = sg * 0.14;
    half.position.y = sg > 0 ? 0 : 0.02;
    g.add(half);
  }
  const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.07, 16), std(0xb8924a, 0.3, 0.9));
  rivet.position.set(0, 0.04, 0);
  g.add(rivet);
  return shadowed(g);
}

function maskingRoll(): THREE.Group {
  const g = new THREE.Group();
  const tapeMat = std(0xd9c9a2, 0.78, 0.0);
  const ring = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.27, 0), new THREE.Vector2(0.43, 0), new THREE.Vector2(0.43, 0.22), new THREE.Vector2(0.27, 0.22)], 48), tapeMat);
  ring.position.y = 0.0;
  g.add(ring);
  for (const y of [0.001, 0.219]) {
    const flat = new THREE.Mesh(new THREE.RingGeometry(0.27, 0.43, 48), tapeMat);
    flat.rotation.x = y < 0.1 ? Math.PI / 2 : -Math.PI / 2;
    flat.position.y = y;
    g.add(flat);
  }
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.235, 40, 1, true), std(0x8a6a44, 0.9, 0, { side: THREE.DoubleSide }));
  core.position.y = 0.11;
  g.add(core);
  const strip = new THREE.PlaneGeometry(1.0, 0.2, 28, 1);
  const p = strip.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i) + 0.5;
    const u = Math.min(1, t / 0.3);
    p.setX(i, 0.43 + t);
    p.setZ(i, 0.003 + 0.107 * Math.pow(1 - u, 2) * (1 + 2 * u));
  }
  strip.computeVertexNormals();
  const tongue = new THREE.Mesh(strip, std(0xd9c9a2, 0.78, 0, { side: THREE.DoubleSide }));
  tongue.rotation.x = -Math.PI / 2;
  g.add(tongue);
  return shadowed(g);
}

function glueWrapper(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  x.fillStyle = '#e8c01c';
  x.fillRect(0, 0, 256, 512);
  x.fillStyle = '#c4271f';
  x.fillRect(0, 0, 256, 70);
  x.fillRect(0, 442, 256, 70);
  x.fillStyle = '#f4f1e8';
  x.fillRect(0, 70, 256, 14);
  x.fillRect(0, 428, 256, 14);
  x.save();
  x.translate(128, 256);
  x.rotate(-Math.PI / 2);
  x.fillStyle = '#c4271f';
  x.font = '86px Anton, Impact, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('PEGAMENTO', 0, 0);
  x.restore();
  x.fillStyle = '#f4f1e8';
  x.beginPath();
  x.arc(128, 256, 0, 0, 1);
  x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function glueStick(): THREE.Group {
  const g = new THREE.Group();
  const yellow = std(0xe8c01c, 0.4);
  const red = std(0xc4271f, 0.4);
  const white = std(0xf1eee6, 0.45);
  const black = std(0x15130f, 0.5);
  g.add(cylX(0.097, 0.62, std(0xffffff, 0.45, 0, { map: glueWrapper() }), 0.02));
  g.add(cylX(0.096, 0.2, white, -0.45));
  for (let i = 0; i < 5; i++) g.add(cylX(0.1, 0.012, black, -0.38 - i * 0.04));
  g.add(cylX(0.098, 0.1, black, -0.58));
  g.add(cylX(0.082, 0.12, std(0xf6f4ee, 0.2, 0, { transparent: true, opacity: 0.85 }), 0.42));
  const cap = new THREE.Group();
  cap.add(cylX(0.108, 0.46, yellow, 0));
  cap.add(cylX(0.11, 0.06, red, 0.2));
  cap.position.set(0.1, 0.0, 0.42);
  cap.rotation.y = -0.2;
  g.add(cap);
  return shadowed(g);
}

function highlighter(): THREE.Group {
  const g = new THREE.Group();
  const pink = std(0xe64c8c, 0.35);
  const dark = std(0x24242a, 0.4);
  const body = cylX(0.06, 0.62, pink, 0);
  body.scale.set(1, 1, 0.75);
  g.add(body);
  const back = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), pink);
  back.scale.set(0.5, 1, 0.75);
  back.position.x = -0.31;
  g.add(back);
  const collar = cylX(0.064, 0.05, std(0xf2f2f2, 0.4), 0.3);
  collar.scale.set(1, 1, 0.75);
  g.add(collar);
  const wedge = new THREE.BoxGeometry(0.2, 0.07, 0.07);
  const wp = wedge.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < wp.count; i++) {
    if (wp.getX(i) > 0) {
      wp.setY(i, wp.getY(i) * (wp.getY(i) > 0 ? 0.15 : 0.55));
      wp.setZ(i, wp.getZ(i) * 0.55);
    }
  }
  wedge.computeVertexNormals();
  const tip = new THREE.Mesh(wedge, std(0xff3f93, 0.8));
  tip.position.set(0.43, 0, 0);
  g.add(tip);
  const cap = new THREE.Group();
  const capBody = cylX(0.066, 0.3, dark, 0);
  capBody.scale.set(1, 1, 0.75);
  cap.add(capBody);
  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.03), dark);
  clip.position.set(-0.03, 0.066, 0);
  cap.add(clip);
  cap.position.set(0.05, 0.0, 0.2);
  cap.rotation.y = 0.12;
  g.add(cap);
  return shadowed(g);
}

function sharpie(): THREE.Group {
  const g = new THREE.Group();
  g.add(cylX(0.045, 0.62, std(0xbfc1c3, 0.35, 0.3), 0));
  g.add(cylX(0.052, 0.3, std(0x0e0e0f, 0.4), -0.38));
  for (let i = 0; i < 4; i++) g.add(cylX(0.055, 0.012, std(0x0e0e0f, 0.4), -0.28 - i * 0.04));
  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.01, 0.025), std(0x9a9a9d, 0.3, 0.8));
  clip.position.set(-0.42, 0.058, 0);
  g.add(clip);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.14, 16), std(0x0d0d0d, 0.6));
  tip.rotation.z = -Math.PI / 2;
  tip.position.x = 0.38;
  g.add(tip);
  const lab = cylX(0.0455, 0.2, std(0xe6e6e6, 0.5), 0.05);
  g.add(lab);
  return shadowed(g);
}

function bic(): THREE.Group {
  const g = new THREE.Group();
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.7, 6), std(0xdfe8f0, 0.2, 0, { transparent: true, opacity: 0.6 }));
  barrel.rotation.z = Math.PI / 2;
  g.add(barrel);
  g.add(cylX(0.009, 0.66, std(0x1d3fa8, 0.4), 0));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.25, 6), std(0x1f4fc4, 0.35));
  cap.rotation.z = Math.PI / 2;
  cap.position.x = -0.44;
  g.add(cap);
  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.008, 0.02), std(0x1a3f9e, 0.35));
  clip.position.set(-0.42, 0.04, 0);
  g.add(clip);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.14, 6), std(0xdfe8f0, 0.3, 0, { transparent: true, opacity: 0.75 }));
  tip.rotation.z = -Math.PI / 2;
  tip.position.x = 0.42;
  g.add(tip);
  const ball = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.04, 8), std(0xb8bcc2, 0.25, 0.9));
  ball.rotation.z = -Math.PI / 2;
  ball.position.x = 0.5;
  g.add(ball);
  return shadowed(g);
}

function paperScraps(): THREE.Group {
  const g = new THREE.Group();
  const rnd = makeRng(11);
  const cols = [0xf0e9da, 0xf8f6ef, 0xb6382e, 0xd8c3a0, 0xf2e59d];
  cols.forEach((c, i) => {
    const s = new THREE.Shape();
    const n = 4 + (i % 2);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rnd() * 0.5;
      const r = 0.1 + rnd() * 0.16;
      if (k) s.lineTo(Math.cos(a) * r * 1.5, Math.sin(a) * r);
      else s.moveTo(Math.cos(a) * r * 1.5, Math.sin(a) * r);
    }
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, std(c, 0.9));
    m.position.set((i % 3) * 0.28 - 0.3 + rnd() * 0.1, i * 0.0045, Math.floor(i / 3) * 0.3 + rnd() * 0.1);
    m.rotation.y = rnd() * 6;
    g.add(m);
  });
  return shadowed(g);
}

function looseClip(): THREE.Mesh {
  const pts = [
    [-0.13, 0.06], [-0.13, -0.06], [-0.1, -0.1], [-0.05, -0.06], [-0.05, 0.1], [0.0, 0.14], [0.05, 0.1], [0.05, -0.1], [0.0, -0.14], [-0.04, -0.1],
    [-0.1, 0.03],
  ].map(([x, z]) => new THREE.Vector3(x, 0.007, z));
  const curve = new THREE.CatmullRomCurve3(pts);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.006, 8), std(0xd6dade, 0.18, 0.95));
  m.castShadow = true;
  return m;
}

function mug(): THREE.Group {
  const g = new THREE.Group();
  const ceramic = std(0xd8ccb6, 0.5, 0.03, { map: speckle() });
  const profile = [
    [0.0, 0.0], [0.31, 0.0], [0.36, 0.05], [0.38, 0.5], [0.375, 0.56], [0.34, 0.56], [0.32, 0.52], [0.31, 0.1], [0.0, 0.08],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 48), ceramic);
  body.material.side = THREE.DoubleSide;
  g.add(body);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.036, 12, 28, Math.PI), ceramic);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.37, 0.3, 0);
  g.add(handle);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.3, 40), std(0x1b0f08, 0.08, 0.1));
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.42;
  g.add(coffee);
  const cc = document.createElement('canvas');
  cc.width = cc.height = 128;
  const cx = cc.getContext('2d') as CanvasRenderingContext2D;
  const gr = cx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,0.45)');
  gr.addColorStop(0.6, 'rgba(0,0,0,0.25)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  cx.fillStyle = gr;
  cx.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 40), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  const out = shadowed(g);
  out.add(shadow);
  return out;
}

function speckle(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, 256, 256);
  const r = makeRng(3);
  for (let i = 0; i < 700; i++) {
    x.fillStyle = `rgba(${40 + r() * 40},${28 + r() * 20},${18 + r() * 14},${0.35 + r() * 0.5})`;
    x.beginPath();
    x.arc(r() * 256, r() * 256, 0.5 + r() * 1.6, 0, Math.PI * 2);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function buildDeskProps(): THREE.Group {
  const g = new THREE.Group();
  const place = (o: THREE.Object3D, x: number, y: number, z: number, ry: number): THREE.Object3D => {
    o.position.set(x, y, z);
    o.rotation.y = ry;
    g.add(o);
    return o;
  };
  place(scissors(), 3.05, 0.018, 0.45, 0.38);
  place(maskingRoll(), 3.18, 0.0, -1.25, 0.4);
  place(glueStick(), -3.15, 0.1, 0.92, 0.55);
  place(highlighter(), 2.88, 0.06, -0.42, -0.28);
  place(sharpie(), 1.55, 0.05, -1.62, 0.12);
  place(bic(), -2.95, 0.036, -1.5, -0.45);
  place(paperScraps(), -2.95, 0.014, -0.25, 0.3);
  place(paperScraps(), 2.85, 0.014, 1.38, -0.7);
  place(looseClip(), -2.65, 0.0, -0.55, 0.8);
  place(mug(), 4.15, 0.0, -2.35, -0.55);
  return g;
}
