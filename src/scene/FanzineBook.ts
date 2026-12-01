import * as THREE from 'three';

export const PAGE_W = 2.1;
export const PAGE_H = 2.97;
export const SEG_X = 44;
export const SEG_Z = 24;
export const HALF_THICKNESS = 0.0022;
export const LEAF_STEP = 0.014;
export const LEAVES = 4;

const BASE_Y = 0.016;
const HINGE_Y = BASE_Y + LEAF_STEP * 1.5;
const ARCH = 0.05;
const ARCH_PEAK = 0.17 * PAGE_W;
const CONVERGE = 0.055 * PAGE_W;
const VERTS = (SEG_X + 1) * (SEG_Z + 1);

interface LeafState {
  turn: number;
  vel: number;
  target: number;
  delay: number;
  hover: number;
  hoverTarget: number;
  dragging: boolean;
  dirty: boolean;
}

interface Leaf {
  group: THREE.Group;
  front: THREE.Mesh;
  back: THREE.Mesh;
  frontGeo: THREE.BufferGeometry;
  backGeo: THREE.BufferGeometry;
  pos: Float32Array;
  nrm: Float32Array;
  state: LeafState;
  edge: THREE.Mesh;
  edgePos: Float32Array;
}

const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const PERIM: number[] = (() => {
  const out: number[] = [];
  const W1 = SEG_X + 1;
  for (let k = 0; k <= SEG_X; k++) out.push(k);
  for (let j = 1; j <= SEG_Z; j++) out.push(j * W1 + SEG_X);
  for (let k = SEG_X - 1; k >= 0; k--) out.push(SEG_Z * W1 + k);
  return out;
})();

export class FanzineBook {
  readonly root = new THREE.Group();
  readonly book = new THREE.Group();
  readonly staples = new THREE.Group();
  readonly outerStaples = new THREE.Group();
  readonly innerStaples = new THREE.Group();
  private leaves: Leaf[] = [];
  private spread = 0;
  private bookX = -PAGE_W / 2;
  private lift = 0;
  private liftTarget = 0;
  private tilt = 0;
  private archScale = 1;
  onSettle?: () => void;
  private wasMoving = false;

  private mats: THREE.MeshStandardMaterial[] = [];
  private translucency = 1;

  constructor(mats: THREE.MeshStandardMaterial[]) {
    this.root.add(this.book);
    this.book.position.x = -PAGE_W / 2;

    this.mats = mats;
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0xdcd3c0, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });

    const idx: number[] = [];
    const idxBack: number[] = [];
    const uvF = new Float32Array(VERTS * 2);
    const uvB = new Float32Array(VERTS * 2);
    for (let j = 0; j <= SEG_Z; j++) {
      for (let i = 0; i <= SEG_X; i++) {
        const k = j * (SEG_X + 1) + i;
        const u = i / SEG_X;
        const v = j / SEG_Z;
        uvF[k * 2] = u;
        uvF[k * 2 + 1] = 1 - v;
        uvB[k * 2] = 1 - u;
        uvB[k * 2 + 1] = 1 - v;
      }
    }
    for (let j = 0; j < SEG_Z; j++) {
      for (let i = 0; i < SEG_X; i++) {
        const a = j * (SEG_X + 1) + i;
        const b = a + 1;
        const c = a + (SEG_X + 1);
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
        idxBack.push(a, b, c, b, d, c);
      }
    }

    for (let i = 0; i < LEAVES; i++) {
      const pos = new Float32Array(VERTS * 3);
      const nrm = new Float32Array(VERTS * 3);
      const mk = (uv: Float32Array, index: number[]): THREE.BufferGeometry => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(VERTS * 3), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(VERTS * 3), 3));
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        g.setIndex(index);
        return g;
      };
      const frontGeo = mk(uvF, idx);
      const backGeo = mk(uvB, idxBack);
      const front = new THREE.Mesh(frontGeo, mats[i * 2]);
      const back = new THREE.Mesh(backGeo, mats[i * 2 + 1]);
      for (const m of [front, back]) {
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
        m.userData.leaf = i;
      }
      const N = PERIM.length;
      const edgeGeo = new THREE.BufferGeometry();
      const edgePos = new Float32Array(N * 2 * 3);
      edgeGeo.setAttribute('position', new THREE.BufferAttribute(edgePos, 3));
      const edgeIdx: number[] = [];
      for (let n = 0; n < N - 1; n++) edgeIdx.push(n, n + 1, N + n + 1, n, N + n + 1, N + n);
      edgeGeo.setIndex(edgeIdx);
      const edge = new THREE.Mesh(edgeGeo, edgeMat);
      edge.frustumCulled = false;
      edge.receiveShadow = true;
      const group = new THREE.Group();
      group.add(front, back, edge);
      this.book.add(group);
      this.leaves.push({
        group,
        front,
        back,
        frontGeo,
        backGeo,
        pos,
        nrm,
        state: { turn: 0, vel: 0, target: 0, delay: 0, hover: 0, hoverTarget: 0, dragging: false, dirty: true },
        edge,
        edgePos,
      });
    }
    this.buildStaples();
    this.staples.add(this.outerStaples, this.innerStaples);
    this.book.add(this.staples);
    this.updateGeometry(true);
  }

  /* ----------------------------------------------------------- staples */

  private buildStaples(): void {
    const mat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.92, roughness: 0.22, envMapIntensity: 1.0 });
    const r = 0.0075;
    const half = 0.17;
    const seg = (a: THREE.Vector3, b: THREE.Vector3, g: THREE.Group): void => {
      const len = a.distanceTo(b);
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat);
      cyl.position.copy(a).add(b).multiplyScalar(0.5);
      cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      cyl.castShadow = true;
      g.add(cyl);
    };
    const ball = (p: THREE.Vector3, g: THREE.Group): void => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
      s.position.copy(p);
      s.castShadow = true;
      g.add(s);
    };
    for (const z0 of [-PAGE_H * 0.25, PAGE_H * 0.25]) {
      const yBot = -0.028;
      const yLeg = -0.004;
      const yIn = 0.004;
      const A = new THREE.Vector3(0, yBot, z0 - half);
      const B = new THREE.Vector3(0, yBot, z0 + half);
      const A2 = new THREE.Vector3(0, yLeg, z0 - half);
      const B2 = new THREE.Vector3(0, yLeg, z0 + half);
      seg(A, B, this.outerStaples);
      seg(A, A2, this.outerStaples);
      seg(B, B2, this.outerStaples);
      [A, B, A2, B2].forEach((p) => ball(p, this.outerStaples));
      const A3 = new THREE.Vector3(0, yIn, z0 - half);
      const B3 = new THREE.Vector3(0, yIn, z0 + half);
      const A4 = new THREE.Vector3(0, yIn, z0 - half + 0.1);
      const B4 = new THREE.Vector3(0, yIn, z0 + half - 0.1);
      seg(A3, A4, this.innerStaples);
      seg(B3, B4, this.innerStaples);
      [A3, B3, A4, B4].forEach((p) => ball(p, this.innerStaples));
    }
    const spineGeo = new THREE.CylinderGeometry(0.0215, 0.0215, PAGE_H * 0.996, 20, 1, true, -Math.PI / 2, Math.PI);
    spineGeo.rotateX(Math.PI / 2);
    const spine = new THREE.Mesh(spineGeo, new THREE.MeshStandardMaterial({ color: 0x26221e, roughness: 0.9, side: THREE.DoubleSide }));
    spine.receiveShadow = true;
    this.outerStaples.add(spine);
    this.staples.position.set(0, HINGE_Y, 0);
  }

  /* --------------------------------------------------------- geometry */

  private restY(i: number, s: number, side: number, vz: number, len: number): number {
    const stack = BASE_Y + (side > 0 ? LEAVES - 1 - i : i) * LEAF_STEP;
    const w = Math.exp(-Math.pow(s / CONVERGE, 2));
    const bump = ARCH * this.archScale * (s / ARCH_PEAK) * Math.exp(1 - s / ARCH_PEAK);
    const hinge = HINGE_Y + (side > 0 ? 1 : -1) * (1.5 - i) * 0.0032 * w;
    const sn = s / len;
    const wave = 0.0055 * Math.sin(sn * 5.4 + i * 2.1 + vz * 2.7) * Math.sin(sn * Math.PI) * (1 - w);
    const curl = 0.004 * Math.pow(sn, 2.2) * (i % 2 === 0 ? 1 : -0.6) * (1 - w);
    return stack + (hinge - stack) * w + bump + wave + curl;
  }

  private updateLeaf(i: number): void {
    const L = this.leaves[i];
    const st = L.state;
    const t = st.turn;
    const pos = L.pos;
    const sinT = Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
    const m = Math.pow(sinT, 0.6);
    const kapBase = 0.95 * sinT + Math.min(0.5, Math.abs(st.vel) * 0.16);
    const theta = t * Math.PI;
    const side = t < 0.5 ? 1 : -1;
    const hov = st.hover * (1 - sinT);
    const len = PAGE_W + (i === 1 || i === 2 ? 0.014 : 0);
    const ds = len / SEG_X;

    for (let j = 0; j <= SEG_Z; j++) {
      const vz = j / SEG_Z;
      const z = -PAGE_H / 2 + vz * PAGE_H;
      const cross = 1 - Math.pow(2 * vz - 1, 2);
      const kap = kapBase * (1 - 0.5 * vz) * (1 + 0.28 * cross);
      let cx = 0;
      let cy = HINGE_Y;
      let prevPhi = theta;
      for (let k = 0; k <= SEG_X; k++) {
        const s = k * ds;
        const sn = s / len;
        const phi = theta - kap * Math.pow(sn, 1.15);
        if (k > 0) {
          const mid = (phi + prevPhi) / 2;
          cx += Math.cos(mid) * ds;
          cy += Math.sin(mid) * ds;
        }
        prevPhi = phi;
        const curveY = cy + 0.035 * sinT * sn;
        const restX = side * s;
        let restYv = this.restY(i, s, side, vz, len);
        if (hov > 0.001) restYv += hov * 0.3 * Math.pow(sn, 2.4) * Math.pow(vz, 2.2);
        const restXv = restX - side * hov * 0.2 * Math.pow(sn, 2.4) * Math.pow(vz, 2.2);
        const p = (j * (SEG_X + 1) + k) * 3;
        pos[p] = restXv + (cx - restXv) * m;
        pos[p + 1] = restYv + (curveY - restYv) * m;
        pos[p + 2] = z;
      }
    }

    const nrm = L.nrm;
    const W1 = SEG_X + 1;
    const flip = 1;
    for (let j = 0; j <= SEG_Z; j++) {
      for (let k = 0; k <= SEG_X; k++) {
        const k0 = Math.max(0, k - 1);
        const k1 = Math.min(SEG_X, k + 1);
        const j0 = Math.max(0, j - 1);
        const j1 = Math.min(SEG_Z, j + 1);
        const a = (j * W1 + k0) * 3;
        const b = (j * W1 + k1) * 3;
        const c = (j0 * W1 + k) * 3;
        const d = (j1 * W1 + k) * 3;
        const ux = pos[b] - pos[a];
        const uy = pos[b + 1] - pos[a + 1];
        const uz = pos[b + 2] - pos[a + 2];
        const vx = pos[d] - pos[c];
        const vy = pos[d + 1] - pos[c + 1];
        const vzz = pos[d + 2] - pos[c + 2];
        let nx = vy * uz - vzz * uy;
        let ny = vzz * ux - vx * uz;
        let nz = vx * uy - vy * ux;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx = (nx / len) * flip;
        ny = (ny / len) * flip;
        nz = (nz / len) * flip;
        const o = (j * W1 + k) * 3;
        nrm[o] = nx;
        nrm[o + 1] = ny;
        nrm[o + 2] = nz;
      }
    }

    const fp = L.frontGeo.attributes.position as THREE.BufferAttribute;
    const bp = L.backGeo.attributes.position as THREE.BufferAttribute;
    const fn = L.frontGeo.attributes.normal as THREE.BufferAttribute;
    const bn = L.backGeo.attributes.normal as THREE.BufferAttribute;
    for (let n = 0; n < VERTS * 3; n++) {
      fp.array[n] = pos[n] + nrm[n] * HALF_THICKNESS;
      bp.array[n] = pos[n] - nrm[n] * HALF_THICKNESS;
      fn.array[n] = nrm[n];
      bn.array[n] = -nrm[n];
    }
    fp.needsUpdate = bp.needsUpdate = fn.needsUpdate = bn.needsUpdate = true;
    const N = PERIM.length;
    for (let n = 0; n < N; n++) {
      const vi = PERIM[n] * 3;
      L.edgePos[n * 3] = fp.array[vi];
      L.edgePos[n * 3 + 1] = fp.array[vi + 1];
      L.edgePos[n * 3 + 2] = fp.array[vi + 2];
      L.edgePos[(N + n) * 3] = bp.array[vi];
      L.edgePos[(N + n) * 3 + 1] = bp.array[vi + 1];
      L.edgePos[(N + n) * 3 + 2] = bp.array[vi + 2];
    }
    (L.edge.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    L.edge.geometry.computeVertexNormals();
    L.edge.geometry.computeBoundingSphere();
    L.frontGeo.computeBoundingSphere();
    L.backGeo.computeBoundingSphere();
    st.dirty = false;
  }

  private updateGeometry(force = false): void {
    let mean = 0;
    for (const L of this.leaves) mean += L.state.turn;
    mean /= LEAVES;
    const cl = Math.abs(2 * mean - 1);
    const arch = 1 - 0.9 * Math.pow(cl, 3);
    if (Math.abs(arch - this.archScale) > 0.002 || force) {
      this.archScale = arch;
      for (const L of this.leaves) L.state.dirty = true;
    }
    this.leaves.forEach((L, i) => {
      if (L.state.dirty || force) this.updateLeaf(i);
    });
    const t0 = this.leaves[0].state.turn;
    const t3 = this.leaves[LEAVES - 1].state.turn;
    this.staples.rotation.z = -(Math.PI / 2) * (1 - t0) + (Math.PI / 2) * t3;
    const t1 = this.leaves[1].state.turn;
    const t2 = this.leaves[2].state.turn;
    this.innerStaples.visible = t1 > 0.72 && t2 < 0.28;
  }

  /* -------------------------------------------------------------- API */

  get spreadIndex(): number {
    return this.spread;
  }

  get isMoving(): boolean {
    return this.leaves.some((L) => L.state.dragging || Math.abs(L.state.turn - L.state.target) > 0.002 || L.state.delay > 0);
  }

  get meshes(): THREE.Mesh[] {
    return this.leaves.flatMap((L) => [L.front, L.back]);
  }

  turnOf(i: number): number {
    return this.leaves[i].state.turn;
  }

  topRightLeaf(): number {
    return this.spread < LEAVES ? this.spread : -1;
  }

  topLeftLeaf(): number {
    return this.spread > 0 ? this.spread - 1 : -1;
  }

  private bookXFor(n: number): number {
    return n === 0 ? -PAGE_W / 2 : n >= LEAVES ? PAGE_W / 2 : 0;
  }

  setSpread(n: number, animate = true): void {
    const next = Math.max(0, Math.min(LEAVES, n));
    const prev = this.spread;
    this.spread = next;
    this.leaves.forEach((L, i) => {
      const target = i < next ? 1 : 0;
      const st = L.state;
      st.dragging = false;
      st.hoverTarget = 0;
      if (!animate) {
        st.turn = target;
        st.target = target;
        st.vel = 0;
        st.delay = 0;
        st.hover = 0;
        st.dirty = true;
      } else if (target !== st.target) {
        st.target = target;
        st.delay = next > prev ? Math.max(0, i - prev) * 0.13 : Math.max(0, prev - 1 - i) * 0.13;
      }
    });
    if (!animate) {
      this.bookX = this.bookXFor(next);
      this.book.position.x = this.bookX;
      this.updateGeometry(true);
    }
  }

  next(): boolean {
    if (this.spread >= LEAVES) return false;
    this.setSpread(this.spread + 1);
    return true;
  }

  prev(): boolean {
    if (this.spread <= 0) return false;
    this.setSpread(this.spread - 1);
    return true;
  }

  setLeafProgress(i: number, p: number): void {
    const L = this.leaves[i];
    if (!L) return;
    const v = Math.min(1, Math.max(0, p));
    L.state.turn = v;
    L.state.target = v;
    L.state.vel = 0;
    L.state.delay = 0;
    L.state.hover = 0;
    L.state.dirty = true;
    this.updateGeometry(true);
  }

  setHover(leaf: number, amount: number): void {
    this.leaves.forEach((L, i) => {
      L.state.hoverTarget = i === leaf ? amount : 0;
    });
  }

  beginDrag(leaf: number): void {
    const st = this.leaves[leaf].state;
    st.dragging = true;
    st.hoverTarget = 0;
    st.hover = 0;
    st.vel = 0;
  }

  dragTo(leaf: number, t: number, dt: number): void {
    const st = this.leaves[leaf].state;
    const nt = Math.min(1, Math.max(0, t));
    st.vel = dt > 0 ? st.vel * 0.6 + ((nt - st.turn) / dt) * 0.4 : 0;
    st.turn = nt;
    st.target = nt;
    st.dirty = true;
  }

  endDrag(leaf: number): void {
    const st = this.leaves[leaf].state;
    st.dragging = false;
    const v = st.vel;
    const go = v > 0.9 ? 1 : v < -0.9 ? 0 : st.turn > 0.5 ? 1 : 0;
    st.target = go;
    st.delay = 0;
    this.spread = go === 1 ? leaf + 1 : leaf;
    this.leaves.forEach((L, i) => {
      if (i !== leaf) {
        L.state.target = i < this.spread ? 1 : 0;
      }
    });
  }

  setInspect(on: boolean): void {
    this.liftTarget = on ? 1 : 0;
  }

  snapInspect(on: boolean): void {
    this.lift = this.liftTarget = on ? 1 : 0;
    this.applyLift();
  }

  private applyLift(): void {
    const e = this.lift * this.lift * (3 - 2 * this.lift);
    this.root.position.y = 0.85 * e;
    this.root.rotation.x = -0.3 * e;
    this.tilt = e;
  }

  update(dt: number): void {
    dt = Math.min(dt, 0.05);
    const k = 70;
    const c = 2 * 0.86 * Math.sqrt(k);
    let moving = false;
    for (const L of this.leaves) {
      const st = L.state;
      if (st.dragging) {
        moving = true;
        continue;
      }
      if (st.delay > 0) {
        st.delay -= dt;
        moving = true;
        continue;
      }
      const d = st.target - st.turn;
      if (Math.abs(d) > 0.0004 || Math.abs(st.vel) > 0.004) {
        moving = true;
        st.vel += (k * d - c * st.vel) * dt;
        st.turn += st.vel * dt;
        if (st.turn > 1) {
          st.turn = 1;
          st.vel = 0;
        } else if (st.turn < 0) {
          st.turn = 0;
          st.vel = 0;
        }
        st.dirty = true;
      } else if (st.turn !== st.target || st.vel !== 0) {
        st.turn = st.target;
        st.vel = 0;
        st.dirty = true;
      }
      const hd = st.hoverTarget - st.hover;
      if (Math.abs(hd) > 0.002) {
        st.hover += hd * Math.min(1, dt * 8);
        st.dirty = true;
      } else if (st.hover !== st.hoverTarget) {
        st.hover = st.hoverTarget;
        st.dirty = true;
      }
    }
    for (let i = 0; i < LEAVES; i++) {
      const t = this.leaves[i].state.turn;
      const e = 0.16 * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * this.translucency;
      this.mats[i * 2].emissiveIntensity = e;
      this.mats[i * 2 + 1].emissiveIntensity = e;
    }
    const tx = this.bookXFor(this.spread);
    const dx = tx - this.bookX;
    if (Math.abs(dx) > 0.0003) {
      this.bookX += dx * Math.min(1, dt * 4.2);
      this.book.position.x = this.bookX;
    }
    const dl = this.liftTarget - this.lift;
    if (Math.abs(dl) > 0.0005) {
      this.lift += dl * Math.min(1, dt * 3.5);
      this.applyLift();
    }
    this.updateGeometry();
    if (this.wasMoving && !moving) this.onSettle?.();
    this.wasMoving = moving;
  }

  setTranslucency(k: number): void {
    this.translucency = k;
  }

  get inspectLift(): number {
    return this.tilt;
  }
}
