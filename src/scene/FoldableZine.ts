import * as THREE from 'three';
import { createBlankMaterial } from './faceMaterials';

export const PW = 1.32;
export const PH = 1.86;
const BASE_Y = 0.012;

export const FOLD_STEPS = [
  { until: 0.06, label: 'Hoja abierta · 8 caras en 1 pliego' },
  { until: 0.34, label: '1. Doblez horizontal a la mitad' },
  { until: 0.7201, label: '2. Apertura en cruz (corte central)' },
  { until: 1.01, label: '3. Fanzine cerrado' },
];

const ease = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));

const UP = new THREE.Vector3(0, 1, 0);
const EPS = 0.004;

/** Rotation whose columns are the panel-local axes (e1 = text right, e2 = printed normal) in world space. */
function basis(e1: THREE.Vector3, e2: THREE.Vector3): THREE.Quaternion {
  const e3 = new THREE.Vector3().crossVectors(e1, e2);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(e1, e2, e3));
}

interface PanelInfo {
  num: number;
  arm: number;
  col: number;
  row: 0 | 1;
}

/*
 * Imposition (printed faces up when flat):
 *   top row    (row 0, rotated 180°):  7 6 5 4
 *   bottom row (row 1, upright):       8 1 2 3
 * Cross arms (leaves): 0 = 1/2, 1 = 3/4, 2 = 5/6, 3 = 7/8.
 */
const LAYOUT: PanelInfo[] = [
  { num: 7, arm: 3, col: 0, row: 0 },
  { num: 6, arm: 2, col: 1, row: 0 },
  { num: 5, arm: 2, col: 2, row: 0 },
  { num: 4, arm: 1, col: 3, row: 0 },
  { num: 8, arm: 3, col: 0, row: 1 },
  { num: 1, arm: 0, col: 1, row: 1 },
  { num: 2, arm: 0, col: 2, row: 1 },
  { num: 3, arm: 1, col: 3, row: 1 },
];

const ARM_SWING = [Math.PI / 2, 0, -Math.PI / 2, -Math.PI];

interface Panel {
  info: PanelInfo;
  group: THREE.Group;
}

export class FoldableZine {
  readonly root = new THREE.Group();
  private panels: Panel[] = [];
  private cutLine: THREE.Line;
  private progress = 0;

  constructor(faceMats: THREE.MeshStandardMaterial[], paperNormal: THREE.Texture) {
    const blank = createBlankMaterial(paperNormal);
    const fg = new THREE.PlaneGeometry(PW, PH);
    fg.rotateX(-Math.PI / 2);
    const bg = new THREE.PlaneGeometry(PW, PH);
    bg.rotateX(Math.PI / 2);
    for (const info of LAYOUT) {
      const group = new THREE.Group();
      const front = new THREE.Mesh(fg, faceMats[info.num - 1]);
      front.position.y = 0.0016;
      const back = new THREE.Mesh(bg, blank);
      back.position.y = -0.0016;
      for (const m of [front, back]) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
      group.add(front, back);
      this.root.add(group);
      this.panels.push({ info, group });
    }
    const pts = [new THREE.Vector3(-PW, 0.004, 0), new THREE.Vector3(PW, 0.004, 0)];
    this.cutLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineDashedMaterial({ color: 0xc23a2d, dashSize: 0.06, gapSize: 0.045, transparent: true, depthWrite: false }),
    );
    this.cutLine.computeLineDistances();
    this.root.add(this.cutLine);
    this.root.position.y = BASE_Y;
    this.setProgress(0);
  }

  get value(): number {
    return this.progress;
  }

  stepLabel(): string {
    for (const s of FOLD_STEPS) if (this.progress < s.until) return s.label;
    return FOLD_STEPS[FOLD_STEPS.length - 1].label;
  }

  /** Stage 1: tent mountain fold. Rows hinge on their outer edge while the centre crease rises. */
  private tent(info: PanelInfo, theta: number, pos: THREE.Vector3): THREE.Quaternion {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const xc = (info.col - 1.5) * PW;
    if (info.row === 1) {
      pos.set(xc, (PH / 2) * s, (PH / 2) * c + EPS * s);
      return basis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, c, s));
    }
    pos.set(xc, (PH / 2) * s, -(PH / 2) * c - EPS * s);
    return basis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, c, -s));
  }

  /** Stage 2: rigid diamond opening of the four centre panels into the standing cross. */
  private diamond(info: PanelInfo, alpha: number, pos: THREE.Vector3): THREE.Quaternion {
    const hx = PW * Math.cos(alpha);
    const dz = PW * Math.sin(alpha);
    const sa = Math.sin(alpha);
    const ca = Math.cos(alpha);
    const cy = PH / 2;
    const n = new THREE.Vector3();
    const { col, row } = info;
    if (col === 0 || col === 3) {
      const sx = col === 0 ? -1 : 1;
      n.set(0, 0, row === 1 ? 1 : -1);
      pos.set(sx * (hx + PW / 2), cy, n.z * EPS);
    } else {
      const sx = col === 1 ? -1 : 1;
      const sz = row === 1 ? 1 : -1;
      n.set(sx * sa, 0, sz * ca);
      pos.set((sx * hx) / 2, cy, (sz * dz) / 2).addScaledVector(n, EPS);
    }
    return basis(new THREE.Vector3().crossVectors(UP, n), n);
  }

  setProgress(p: number): void {
    this.progress = clamp01(p);
    const q = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const e = ease;
    for (const pn of this.panels) {
      const info = pn.info;
      if (this.progress <= 0.34) {
        q.copy(this.tent(info, (Math.PI / 2) * e(this.progress / 0.34), pos));
      } else if (this.progress <= 0.72) {
        q.copy(this.diamond(info, (Math.PI / 2) * e((this.progress - 0.34) / 0.38), pos));
      } else {
        q.copy(this.diamond(info, Math.PI / 2, pos));
        const u = e(clamp01((this.progress - 0.72) / 0.16));
        const ry = new THREE.Quaternion().setFromAxisAngle(UP, ARM_SWING[info.arm] * u);
        pos.applyQuaternion(ry);
        q.premultiply(ry);
        pos.z += (1.5 - info.arm) * 0.011 * u;
        const v = e(clamp01((this.progress - 0.88) / 0.12));
        if (v > 0) {
          const rx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2 * v);
          pos.x -= (PW / 2) * v;
          pos.applyQuaternion(rx);
          q.premultiply(rx);
          pos.z += (PH / 2) * v;
          pos.y += 0.03 * v;
        }
      }
      pn.group.position.copy(pos);
      pn.group.quaternion.copy(q);
    }
    const mat = this.cutLine.material as THREE.LineDashedMaterial;
    mat.opacity = Math.max(0, 1 - this.progress / 0.34);
    this.cutLine.visible = mat.opacity > 0.02;
  }
}
