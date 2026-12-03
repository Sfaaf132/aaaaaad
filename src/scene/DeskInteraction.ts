import * as THREE from 'three';
import type { PaperSound } from '../audio/paperSound';
import { BLOTTER, DESK_TOP } from './studyEnvironment';

interface UsePose {
  lift: number;
  tilt?: [number, number, number];
  slide?: [number, number];
  towardCamera?: number;
}

interface DeskProp {
  object: THREE.Group;
  rest: THREE.Vector3;
  rotation: THREE.Quaternion;
  useRotation: THREE.Quaternion;
  surface: Parameters<PaperSound['playPlace']>[0];
  use: UsePose;
  used: boolean;
  limits: THREE.Box3;
  blotter: THREE.Box3;
}

interface Grab {
  prop: DeskProp;
  pointer: number;
  x: number;
  y: number;
  start: THREE.Vector3;
  offset: THREE.Vector3;
  plane: THREE.Plane;
  moved: boolean;
}

export class DeskInteraction {
  readonly root = new THREE.Group();
  private props: DeskProp[] = [];
  private owners = new Map<THREE.Object3D, DeskProp>();
  private meshes: THREE.Object3D[] = [];
  private held: Grab | null = null;
  private hovered: DeskProp | null = null;
  private lastTap: { prop: DeskProp; time: number; x: number; y: number } | null = null;
  private point = new THREE.Vector3();
  private target = new THREE.Vector3();
  private direction = new THREE.Vector3();
  private sweep = new THREE.Ray();

  constructor(private sound: PaperSound) {}

  register(object: THREE.Group, surface: DeskProp['surface'], use: UsePose): void {
    const bounds = new THREE.Box3().setFromObject(object);
    const minX = bounds.min.x - object.position.x;
    const maxX = bounds.max.x - object.position.x;
    const minZ = bounds.min.z - object.position.z;
    const maxZ = bounds.max.z - object.position.z;
    const rotation = object.quaternion.clone();
    const prop: DeskProp = {
      object,
      rest: object.position.clone(),
      rotation,
      useRotation: rotation.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...(use.tilt ?? [0, 0, 0])))),
      surface,
      use,
      used: false,
      limits: new THREE.Box3(
        new THREE.Vector3(-DESK_TOP.w / 2 - minX, 0, DESK_TOP.cz - DESK_TOP.d / 2 + 0.22 - minZ),
        new THREE.Vector3(DESK_TOP.w / 2 - maxX, 0, DESK_TOP.cz + DESK_TOP.d / 2 - maxZ),
      ),
      blotter: new THREE.Box3(
        new THREE.Vector3(BLOTTER.cx - BLOTTER.w / 2 - maxX, -1, BLOTTER.cz - BLOTTER.d / 2 - maxZ),
        new THREE.Vector3(BLOTTER.cx + BLOTTER.w / 2 - minX, 1, BLOTTER.cz + BLOTTER.d / 2 - minZ),
      ),
    };
    this.props.push(prop);
    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      this.owners.set(child, prop);
      this.meshes.push(child);
    });
    this.root.add(object);
  }

  get grabbing(): boolean {
    return this.held !== null;
  }

  show(visible: boolean): void {
    if (!visible) {
      this.hovered = null;
      this.lastTap = null;
      for (const prop of this.props) prop.used = false;
    }
    this.root.visible = visible;
  }

  private pick(ray: THREE.Raycaster, before: number): THREE.Intersection | undefined {
    if (!this.root.visible) return;
    const hit = ray.intersectObjects(this.meshes, false)[0];
    if (hit && hit.distance < before) return hit;
  }

  hover(ray?: THREE.Raycaster, before = Infinity): boolean {
    const hit = ray && this.pick(ray, before);
    this.hovered = hit ? this.owners.get(hit.object) ?? null : null;
    return this.hovered !== null;
  }

  grab(e: PointerEvent, ray: THREE.Raycaster, before: number): boolean {
    if (this.held) return false;
    const hit = this.pick(ray, before);
    if (!hit) return false;
    const prop = this.owners.get(hit.object)!;
    this.held = {
      prop,
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      start: prop.rest.clone(),
      offset: prop.rest.clone().sub(hit.point),
      plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -hit.point.y),
      moved: false,
    };
    this.hovered = prop;
    this.sound.rustle(0.35);
    return true;
  }

  move(e: PointerEvent, ray: THREE.Ray): void {
    const held = this.held;
    if (!held || held.pointer !== e.pointerId) return;
    if (!held.moved && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 5) return;
    if (!ray.intersectPlane(held.plane, this.point)) return;
    held.moved = true;
    held.prop.used = false;
    const { prop } = held;
    this.point.add(held.offset);
    prop.limits.clampPoint(this.point, this.target);
    this.sweep.origin.set(prop.object.position.x, 0, prop.object.position.z);
    this.direction.subVectors(this.target, this.sweep.origin);
    const distance = this.direction.length();
    if (distance > 0 && !prop.blotter.containsPoint(this.sweep.origin)) {
      this.sweep.direction.copy(this.direction).divideScalar(distance);
      if (this.sweep.intersectBox(prop.blotter, this.point)) {
        const entry = this.point.distanceTo(this.sweep.origin);
        if (entry < distance) this.sweep.at(Math.max(0, entry - 0.01), this.target);
      }
    }
    prop.rest.copy(this.target);
  }

  release(pointer: number, cancelled: boolean): boolean {
    const held = this.held;
    if (!held || held.pointer !== pointer) return false;
    this.held = null;
    this.sound.playPlace(held.prop.surface);
    if (cancelled || held.moved) {
      this.lastTap = null;
      if (cancelled) held.prop.rest.copy(held.start);
    } else {
      const time = performance.now();
      const last = this.lastTap;
      if (last?.prop === held.prop && time - last.time < 450 && Math.hypot(last.x - held.x, last.y - held.y) < 12) {
        this.useHovered();
        this.lastTap = null;
      } else this.lastTap = { prop: held.prop, time, x: held.x, y: held.y };
    }
    return true;
  }

  cancel(): number | undefined {
    const pointer = this.held?.pointer;
    if (pointer !== undefined) this.release(pointer, true);
    return pointer;
  }

  useHovered(): boolean {
    if (this.held || !this.root.visible || !this.hovered) return false;
    this.hovered.used = !this.hovered.used;
    this.sound.playPlace(this.hovered.surface);
    return true;
  }

  update(dt: number, camera: THREE.Camera): void {
    const blend = 1 - Math.exp(-dt * 16);
    for (const prop of this.props) {
      const { object } = prop;
      const held = this.held?.prop === prop;
      const used = prop.used && !held;
      this.target.copy(prop.rest);
      if (held) this.target.y += 0.19;
      if (used) {
        const { lift, slide, towardCamera } = prop.use;
        this.target.y += lift;
        if (slide) {
          this.target.x += slide[0];
          this.target.z += slide[1];
        }
        if (towardCamera) {
          this.direction.subVectors(camera.position, prop.rest).setY(0).normalize();
          this.target.addScaledVector(this.direction, towardCamera);
        }
        const y = this.target.y;
        prop.limits.clampPoint(this.target, this.target);
        this.target.y = y;
      }
      object.position.lerp(this.target, blend);
      object.quaternion.slerp(used ? prop.useRotation : prop.rotation, blend);
    }
  }
}
