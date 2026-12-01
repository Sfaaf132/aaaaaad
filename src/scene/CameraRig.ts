import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LEAVES, PAGE_H, PAGE_W } from './FanzineBook';

export type ViewMode = 'desk' | 'read' | 'inspect' | 'fold' | 'focus-left' | 'focus-right';

interface Pose {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

export class CameraRig {
  readonly controls: OrbitControls;
  mode: ViewMode = 'desk';
  private spread = 0;
  private goal: Pose;
  private following = true;
  private userStarted = false;
  private previous: ViewMode = 'desk';
  onUserOrbit?: () => void;

  constructor(
    private camera: THREE.PerspectiveCamera,
    dom: HTMLElement,
  ) {
    this.controls = new OrbitControls(camera, dom);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 0.9;
    this.controls.maxDistance = 16;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    this.controls.zoomSpeed = 0.9;
    this.controls.rotateSpeed = 0.7;
    this.controls.screenSpacePanning = true;
    this.controls.addEventListener('start', () => {
      this.following = false;
      if (!this.userStarted) {
        this.userStarted = true;
        this.onUserOrbit?.();
      }
    });
    this.goal = this.compute('desk');
    this.snap();
  }

  setSpread(n: number): void {
    this.spread = n;
    if (this.mode === 'read' || this.mode === 'focus-left' || this.mode === 'focus-right') this.apply(this.mode, false);
  }

  private fitDistance(halfW: number, halfH: number, margin = 1.08): number {
    const vf = THREE.MathUtils.degToRad(this.camera.fov) / 2;
    const tv = Math.tan(vf);
    const th = tv * this.camera.aspect;
    return Math.max((halfH * margin) / tv, (halfW * margin) / th);
  }

  private compute(mode: ViewMode): Pose {
    const open = this.spread > 0 && this.spread < LEAVES;
    switch (mode) {
      case 'desk':
        return { pos: new THREE.Vector3(2.95, 4.5, 5.25), target: new THREE.Vector3(0.25, 0.12, -0.05) };
      case 'read': {
        const d = this.fitDistance(open ? PAGE_W : PAGE_W / 2, PAGE_H / 2, 1.2);
        return { pos: new THREE.Vector3(0, d * 0.997, d * 0.075 + 0.14), target: new THREE.Vector3(0, 0, 0.14) };
      }
      case 'fold':
        return { pos: new THREE.Vector3(0.6, 6.2, 5.2), target: new THREE.Vector3(0, 0.1, 0.1) };
      case 'inspect':
        return { pos: new THREE.Vector3(-2.8, 3.9, 4.6), target: new THREE.Vector3(0, 0.75, 0) };
      case 'focus-left':
      case 'focus-right': {
        const d = this.fitDistance(PAGE_W / 2, PAGE_H / 2, 1.18);
        const x = !open ? 0 : mode === 'focus-left' ? -PAGE_W / 2 : PAGE_W / 2;
        return { pos: new THREE.Vector3(x, d * 0.997, d * 0.075 + 0.12), target: new THREE.Vector3(x, 0, 0.12) };
      }
    }
  }

  private apply(mode: ViewMode, instant: boolean): void {
    this.goal = this.compute(mode);
    this.following = true;
    this.controls.maxPolarAngle = mode === 'inspect' ? Math.PI * 0.98 : Math.PI / 2 - 0.03;
    this.controls.minPolarAngle = 0;
    if (instant) this.snap();
  }

  setView(mode: ViewMode, instant = false): void {
    if (mode !== 'focus-left' && mode !== 'focus-right' && this.mode !== mode) this.previous = mode;
    else if ((mode === 'focus-left' || mode === 'focus-right') && this.mode !== 'focus-left' && this.mode !== 'focus-right') this.previous = this.mode;
    this.mode = mode;
    this.apply(mode, instant);
  }

  exitFocus(): ViewMode | null {
    if (this.mode !== 'focus-left' && this.mode !== 'focus-right') return null;
    const back = this.previous === 'focus-left' || this.previous === 'focus-right' ? 'desk' : this.previous;
    this.setView(back);
    return back;
  }

  get isFocus(): boolean {
    return this.mode === 'focus-left' || this.mode === 'focus-right';
  }

  refresh(): void {
    this.apply(this.mode, false);
  }

  setPose(pos: [number, number, number], target: [number, number, number]): void {
    this.goal = { pos: new THREE.Vector3(...pos), target: new THREE.Vector3(...target) };
    this.following = false;
    this.snap();
  }

  snap(): void {
    this.camera.position.copy(this.goal.pos);
    this.controls.target.copy(this.goal.target);
    this.camera.lookAt(this.goal.target);
    this.controls.update();
  }

  update(dt: number): void {
    if (this.following) {
      const k = 1 - Math.exp(-dt * 4.2);
      this.camera.position.lerp(this.goal.pos, k);
      this.controls.target.lerp(this.goal.target, k);
      if (this.camera.position.distanceTo(this.goal.pos) < 0.004 && this.controls.target.distanceTo(this.goal.target) < 0.004) {
        this.following = false;
      }
    }
    this.controls.update();
  }
}
