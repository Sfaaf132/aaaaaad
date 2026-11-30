import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PaperSound } from '../audio/paperSound';
import { createDustSprite, createMatMaps, createRulerTexture, createWoodMaps } from '../textures/paperMaterialMaps';
import { CameraRig, ViewMode } from './CameraRig';
import { FanzineBook, PAGE_W } from './FanzineBook';

export type LightPreset = 'lamp' | 'day';

export interface SceneCallbacks {
  onSpreadChange?: (n: number) => void;
  onViewChange?: (mode: ViewMode) => void;
  onFirstInteraction?: () => void;
}

export interface SceneApi {
  renderer: THREE.WebGLRenderer;
  book: FanzineBook;
  rig: CameraRig;
  sound: PaperSound;
  goTo(n: number, animate?: boolean): void;
  next(): void;
  prev(): void;
  setView(mode: ViewMode, instant?: boolean): void;
  setLight(preset: LightPreset, instant?: boolean): void;
  lightPreset(): LightPreset;
  setLeafProgress(i: number, p: number): void;
  setCameraPose(pos: [number, number, number], target: [number, number, number]): void;
  setPaused(p: boolean): void;
  renderOnce(): void;
  consoleErrors: string[];
}

interface LightParams {
  spot: number;
  sun: number;
  fill: number;
  rim: number;
  env: number;
  exposure: number;
  bulb: number;
  bg: THREE.Color;
  fogDensity: number;
}

const PRESETS: Record<LightPreset, LightParams> = {
  lamp: { spot: 100, sun: 0, fill: 0.6, rim: 0.7, env: 0.45, exposure: 1.0, bulb: 5, bg: new THREE.Color(0x0b0908), fogDensity: 0.052 },
  day: { spot: 45, sun: 2.4, fill: 0.9, rim: 0.4, env: 0.95, exposure: 1.05, bulb: 0.6, bg: new THREE.Color(0x51493f), fogDensity: 0.026 },
};

function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material): THREE.Mesh {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 16), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

export function createScene(host: HTMLElement, faces: HTMLCanvasElement[], cb: SceneCallbacks = {}): SceneApi {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  renderer.domElement.classList.add('scene-canvas');

  const scene = new THREE.Scene();
  scene.background = PRESETS.lamp.bg.clone();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = PRESETS.lamp.env;
  scene.fog = new THREE.FogExp2(0x0b0908, 0.052);

  const camera = new THREE.PerspectiveCamera(40, host.clientWidth / host.clientHeight, 0.1, 80);
  camera.position.set(2.9, 5.0, 5.4);

  /* ------------------------------------------------------------ desk */
  const wood = createWoodMaps();
  wood.map.repeat.set(5.5, 4);
  wood.bumpMap.repeat.set(5.5, 4);
  wood.roughnessMap.repeat.set(5.5, 4);
  const deskMat = new THREE.MeshStandardMaterial({
    map: wood.map,
    bumpMap: wood.bumpMap,
    bumpScale: 0.6,
    roughnessMap: wood.roughnessMap,
    roughness: 0.85,
    metalness: 0.04,
  });
  const desk = new THREE.Mesh(new THREE.BoxGeometry(40, 0.8, 30), deskMat);
  desk.position.set(0, -0.4, -3);
  desk.receiveShadow = true;
  scene.add(desk);

  const matMaps = createMatMaps();
  const matTop = new THREE.MeshStandardMaterial({
    map: matMaps.map,
    bumpMap: matMaps.bumpMap,
    bumpScale: 0.25,
    roughness: 0.92,
    metalness: 0.0,
  });
  const matSide = new THREE.MeshStandardMaterial({ color: 0x151c1a, roughness: 0.95 });
  const mat = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.012, 4.9), [matSide, matSide, matTop, matSide, matSide, matSide]);
  mat.position.set(0, 0.006, 0.1);
  mat.rotation.y = -0.05;
  mat.receiveShadow = true;
  mat.castShadow = true;
  scene.add(mat);

  /* ------------------------------------------------------------ lamp */
  const black = new THREE.MeshStandardMaterial({ color: 0x141312, roughness: 0.45, metalness: 0.55 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb8924a, roughness: 0.3, metalness: 0.9 });
  const lamp = new THREE.Group();
  const lampBase = new THREE.Vector3(-3.95, 0, -2.05);
  const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.1, 40), black);
  baseDisc.position.copy(lampBase).add(new THREE.Vector3(0, 0.05, 0));
  baseDisc.castShadow = true;
  baseDisc.receiveShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 10, 40), brass);
  ring.rotation.x = Math.PI / 2;
  ring.position.copy(baseDisc.position).add(new THREE.Vector3(0, 0.055, 0));
  const j0 = lampBase.clone().add(new THREE.Vector3(0, 0.15, 0));
  const j1 = new THREE.Vector3(-3.65, 1.32, -1.92);
  const j2 = new THREE.Vector3(-2.95, 2.22, -1.62);
  lamp.add(baseDisc, ring);
  for (const [a, b] of [[j0, j1], [j1, j2]] as [THREE.Vector3, THREE.Vector3][]) {
    const r1 = rod(a.clone().add(new THREE.Vector3(0.06, 0, 0)), b.clone().add(new THREE.Vector3(0.06, 0, 0)), 0.035, black);
    const r2 = rod(a.clone().add(new THREE.Vector3(-0.06, 0, 0)), b.clone().add(new THREE.Vector3(-0.06, 0, 0)), 0.035, black);
    lamp.add(r1, r2);
  }
  for (const p of [j0, j1, j2]) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), brass);
    s.position.copy(p);
    lamp.add(s);
  }
  const lookAt = new THREE.Vector3(0, 0, 0.1);
  const dir = lookAt.clone().sub(j2).normalize();
  const head = new THREE.Group();
  head.position.copy(j2);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
  const shadeGeo = new THREE.CylinderGeometry(0.2, 0.62, 0.7, 40, 1, true);
  const shadeOut = new THREE.Mesh(shadeGeo, new THREE.MeshStandardMaterial({ color: 0x151412, roughness: 0.4, metalness: 0.6, side: THREE.FrontSide }));
  const shadeIn = new THREE.Mesh(shadeGeo, new THREE.MeshStandardMaterial({ color: 0xd2ad66, roughness: 0.35, metalness: 0.85, side: THREE.BackSide, emissive: 0x5a3a12, emissiveIntensity: 0.5 }));
  shadeOut.position.y = shadeIn.position.y = -0.3;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 0.12, 24), black);
  cap.position.y = 0.1;
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffe9bf, emissive: 0xffd08a, emissiveIntensity: PRESETS.lamp.bulb, roughness: 0.4 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 18), bulbMat);
  bulb.position.y = -0.34;
  head.add(shadeOut, shadeIn, cap, bulb);
  lamp.add(head);
  scene.add(lamp);

  const spot = new THREE.SpotLight(0xffe7c2, PRESETS.lamp.spot, 0, 0.62, 0.9, 2);
  lamp.updateMatrixWorld(true);
  spot.position.copy(head.localToWorld(new THREE.Vector3(0, -0.38, 0)));
  spot.target.position.copy(lookAt);
  spot.castShadow = true;
  spot.shadow.mapSize.set(2048, 2048);
  spot.shadow.camera.near = 2.5;
  spot.shadow.camera.far = 16;
  spot.shadow.bias = -0.0004;
  spot.shadow.normalBias = 0.02;
  spot.shadow.radius = 4;
  scene.add(spot, spot.target);

  const fill = new THREE.DirectionalLight(0xbdd4ff, PRESETS.lamp.fill);
  fill.position.set(6, 4, 3.5);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffc48a, PRESETS.lamp.rim);
  rim.position.set(-2, 2.5, -6);
  scene.add(rim);
  const sun = new THREE.DirectionalLight(0xfff3dd, 0);
  sun.position.set(4, 8, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -5;
  sc.right = 5;
  sc.top = 5;
  sc.bottom = -5;
  sc.near = 1;
  sc.far = 24;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  /* ----------------------------------------------------------- props */
  const props = new THREE.Group();
  const ruler = new THREE.Mesh(
    new THREE.BoxGeometry(5.4, 0.014, 0.36),
    [
      brass,
      brass,
      new THREE.MeshStandardMaterial({ map: createRulerTexture(), metalness: 0.85, roughness: 0.32 }),
      brass,
      brass,
      brass,
    ],
  );
  ruler.position.set(-0.5, 0.019, -2.02);
  ruler.rotation.y = -0.03;
  ruler.castShadow = ruler.receiveShadow = true;
  props.add(ruler);

  const penG = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3f1e, roughness: 0.5, metalness: 0.05 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 1.9, 20), woodMat);
  body.rotation.z = Math.PI / 2;
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.2, 20), brass);
  ferrule.rotation.z = Math.PI / 2;
  ferrule.position.x = 1.0;
  const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.036, 0.16, 20), brass);
  holder.rotation.z = Math.PI / 2;
  holder.position.x = 1.14;
  const nib = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.26, 4), new THREE.MeshStandardMaterial({ color: 0xcdb36b, roughness: 0.25, metalness: 1 }));
  nib.rotation.z = -Math.PI / 2;
  nib.scale.set(1, 1, 0.35);
  nib.position.x = 1.34;
  penG.add(body, ferrule, holder, nib);
  penG.position.set(2.1, 0.056, -1.78);
  penG.rotation.y = 0.12;
  penG.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  props.add(penG);

  const bottle = new THREE.Group();
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0a1018, roughness: 0.05, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6 });
  const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.29, 0.38, 40), glass);
  bBody.position.y = 0.19;
  const bNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.1, 28), glass);
  bNeck.position.y = 0.43;
  const bCap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.11, 28), new THREE.MeshStandardMaterial({ color: 0x0d0c0b, roughness: 0.35, metalness: 0.2 }));
  bCap.position.y = 0.53;
  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2915, 0.2915, 0.17, 40, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xb4a78c, roughness: 0.85, side: THREE.DoubleSide }),
  );
  label.position.y = 0.2;
  bottle.add(bBody, bNeck, bCap, label);
  bottle.position.set(3.15, 0.012, -1.0);
  bottle.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  props.add(bottle);
  scene.add(props);

  const DUST = 240;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(DUST * 3);
  const dustVel = new Float32Array(DUST * 3);
  const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
  for (let i = 0; i < DUST; i++) {
    dustPos[i * 3] = rnd(-4, 1.5);
    dustPos[i * 3 + 1] = rnd(0.3, 4.5);
    dustPos[i * 3 + 2] = rnd(-2.5, 1.8);
    dustVel[i * 3] = rnd(-0.02, 0.03);
    dustVel[i * 3 + 1] = rnd(-0.012, 0.02);
    dustVel[i * 3 + 2] = rnd(-0.02, 0.02);
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
      map: createDustSprite(),
      size: 0.05,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      color: 0xffe2b0,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

  /* ------------------------------------------------------------ book */
  const book = new FanzineBook(faces, renderer, envTex);
  scene.add(book.root);
  book.setSpread(0, false);

  const rig = new CameraRig(camera, renderer.domElement);
  const sound = new PaperSound();

  /* ---------------------------------------------------------- lights */
  let preset: LightPreset = 'lamp';
  const cur: LightParams = { ...PRESETS.lamp, bg: PRESETS.lamp.bg.clone() };
  const applyLight = (p: LightParams): void => {
    spot.intensity = p.spot;
    sun.intensity = p.sun;
    fill.intensity = p.fill;
    rim.intensity = p.rim;
    scene.environmentIntensity = p.env;
    renderer.toneMappingExposure = p.exposure;
    bulbMat.emissiveIntensity = p.bulb;
    (scene.background as THREE.Color).copy(p.bg);
    const fog = scene.fog as THREE.FogExp2;
    fog.color.copy(p.bg);
    fog.density = p.fogDensity;
  };
  applyLight(cur);

  const setLight = (p: LightPreset, instant = false): void => {
    preset = p;
    if (instant) {
      const t = PRESETS[p];
      Object.assign(cur, { ...t, bg: t.bg.clone() });
      applyLight(cur);
    }
  };

  /* ----------------------------------------------------- interaction */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane();
  const tmp = new THREE.Vector3();
  const dom = renderer.domElement;
  let interacted = false;
  let paused = false;
  const markInteracted = (): void => {
    if (!interacted) {
      interacted = true;
      cb.onFirstInteraction?.();
    }
  };
  rig.onUserOrbit = markInteracted;

  const setNdc = (e: PointerEvent | MouseEvent): void => {
    const r = dom.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  };

  interface Hit {
    leaf: number;
    local: THREE.Vector3;
  }
  const pick = (e: PointerEvent | MouseEvent): Hit | null => {
    setNdc(e);
    const hits = ray.intersectObjects(book.meshes, false);
    if (!hits.length) return null;
    const h = hits[0];
    return { leaf: h.object.userData.leaf as number, local: book.book.worldToLocal(h.point.clone()) };
  };

  const pointerLocalX = (e: PointerEvent): number | null => {
    setNdc(e);
    const p = new THREE.Vector3(0, 0.03, 0);
    book.book.localToWorld(p);
    const n = new THREE.Vector3(0, 1, 0).transformDirection(book.book.matrixWorld);
    plane.setFromNormalAndCoplanarPoint(n, p);
    const hit = ray.ray.intersectPlane(plane, tmp);
    if (!hit) return null;
    return book.book.worldToLocal(tmp.clone()).x;
  };

  const goTo = (n: number, animate = true): void => {
    const target = Math.max(0, Math.min(4, n));
    if (animate && target === book.spreadIndex) return;
    if (animate) sound.rustle(1);
    book.setSpread(target, animate);
    rig.setSpread(target);
    cb.onSpreadChange?.(target);
  };

  interface Press {
    id: number;
    x: number;
    y: number;
    hit: Hit;
    dragging: boolean;
    leaf: number;
    x0: number;
    t0: number;
    lastT: number;
  }
  let press: Press | null = null;
  let lastClick = { t: 0, side: 0 };
  let clickTimer: number | undefined;

  const enterFocus = (side: number): void => {
    rig.setView(side < 0 ? 'focus-left' : 'focus-right');
    cb.onViewChange?.(rig.mode);
  };

  dom.addEventListener(
    'pointerdown',
    (e) => {
      markInteracted();
      if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      if (book.isMoving) return;
      const hit = pick(e);
      if (!hit) return;
      const side = hit.local.x >= 0 ? 1 : -1;
      const leaf = side > 0 ? book.topRightLeaf() : book.topLeftLeaf();
      if (leaf < 0) return;
      rig.controls.enabled = false;
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, hit, dragging: false, leaf, x0: 0, t0: 0, lastT: performance.now() };
      dom.setPointerCapture(e.pointerId);
    },
    { capture: true },
  );

  dom.addEventListener('pointermove', (e) => {
    if (press && press.id === e.pointerId) {
      const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
      if (!press.dragging && moved > 8 && Math.abs(e.clientY - press.y) > Math.abs(e.clientX - press.x) * 1.4) {
        press = null;
        rig.controls.enabled = true;
        try {
          dom.releasePointerCapture(e.pointerId);
        } catch {
          /* noop */
        }
        return;
      }
      if (press && !press.dragging && moved > 7) {
        const lx = pointerLocalX(e);
        if (lx !== null && Math.abs(e.clientX - press.x) > Math.abs(e.clientY - press.y) * 0.6) {
          press.dragging = true;
          press.t0 = book.turnOf(press.leaf);
          const startLx = press.hit.local.x;
          press.x0 = Math.sign(startLx || 1) * Math.max(Math.abs(startLx), PAGE_W * 0.3);
          book.beginDrag(press.leaf);
          sound.rustle(0.8);
          press.lastT = performance.now();
        }
      }
      if (press.dragging) {
        const lx = pointerLocalX(e);
        if (lx === null) return;
        const now = performance.now();
        const dt = Math.max(0.001, (now - press.lastT) / 1000);
        press.lastT = now;
        const t = press.t0 + (press.x0 - lx) / (2 * Math.abs(press.x0));
        book.dragTo(press.leaf, t, dt);
      }
      return;
    }
    if (e.pointerType === 'mouse' && !book.isMoving && e.buttons === 0) {
      const hit = pick(e);
      let leaf = -1;
      let amount = 0;
      if (hit) {
        const side = hit.local.x >= 0 ? 1 : -1;
        const top = side > 0 ? book.topRightLeaf() : book.topLeftLeaf();
        if (top >= 0 && hit.leaf === top) {
          const u = Math.abs(hit.local.x) / PAGE_W;
          const vz = (hit.local.z + 1.485) / 2.97;
          amount = Math.min(1, Math.max(0, (u - 0.45) / 0.3)) * Math.min(1, Math.max(0, (vz - 0.35) / 0.3));
          leaf = top;
        }
        dom.style.cursor = leaf >= 0 ? 'grab' : 'default';
      } else dom.style.cursor = 'default';
      book.setHover(leaf, amount);
    }
  });

  const release = (e: PointerEvent): void => {
    if (!press || press.id !== e.pointerId) return;
    const p = press;
    press = null;
    rig.controls.enabled = true;
    try {
      dom.releasePointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
    if (p.dragging) {
      book.endDrag(p.leaf);
      rig.setSpread(book.spreadIndex);
      cb.onSpreadChange?.(book.spreadIndex);
      return;
    }
    const side = p.hit.local.x >= 0 ? 1 : -1;
    if (rig.isFocus) {
      rig.exitFocus();
      cb.onViewChange?.(rig.mode);
      return;
    }
    const now = performance.now();
    if (now - lastClick.t < 260 && lastClick.side === side) {
      window.clearTimeout(clickTimer);
      lastClick.t = 0;
      enterFocus(side);
      return;
    }
    lastClick = { t: now, side };
    const u = Math.abs(p.hit.local.x) / PAGE_W;
    if (u > 0.5) {
      window.clearTimeout(clickTimer);
      clickTimer = window.setTimeout(() => {
        if (side > 0) goTo(book.spreadIndex + 1);
        else goTo(book.spreadIndex - 1);
      }, 230);
    }
  };
  dom.addEventListener('pointerup', release);
  dom.addEventListener('pointercancel', release);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && rig.isFocus) {
      rig.exitFocus();
      cb.onViewChange?.(rig.mode);
    }
  });

  const setView = (mode: ViewMode, instant = false): void => {
    rig.setView(mode, instant);
    book.setInspect(mode === 'inspect');
    if (instant) book.snapInspect(mode === 'inspect');
    cb.onViewChange?.(rig.mode);
  };

  const onResize = (): void => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    rig.refresh();
  };
  window.addEventListener('resize', onResize);

  const consoleErrors: string[] = [];

  /* ------------------------------------------------------------ loop */
  const clock = new THREE.Clock();
  let elapsed = 0;
  let readMix = 0;
  const lerpN = (a: number, b: number, k: number): number => a + (b - a) * k;
  const step = (dt: number): void => {
    elapsed += dt;
    const base = PRESETS[preset];
    const reading = rig.mode === 'read' || rig.isFocus;
    readMix = lerpN(readMix, reading ? 1 : 0, 1 - Math.exp(-dt * 3));
    const tgt: LightParams = {
      ...base,
      spot: base.spot * (1 - 0.5 * readMix),
      fill: base.fill * (1 + 0.7 * readMix),
      env: base.env * (1 + 0.8 * readMix),
    };
    const k = 1 - Math.exp(-dt * 4);
    dustMat.opacity = 0.45 * (1 - readMix);
    cur.spot = lerpN(cur.spot, tgt.spot, k);
    cur.sun = lerpN(cur.sun, tgt.sun, k);
    cur.fill = lerpN(cur.fill, tgt.fill, k);
    cur.rim = lerpN(cur.rim, tgt.rim, k);
    cur.env = lerpN(cur.env, tgt.env, k);
    cur.exposure = lerpN(cur.exposure, tgt.exposure, k);
    cur.bulb = lerpN(cur.bulb, tgt.bulb, k);
    cur.fogDensity = lerpN(cur.fogDensity, tgt.fogDensity, k);
    cur.bg.lerp(tgt.bg, k);
    applyLight(cur);
    book.update(dt);
    rig.update(dt);
    for (let i = 0; i < DUST; i++) {
      const p = i * 3;
      dustPos[p] += (dustVel[p] + Math.sin(elapsed * 0.4 + i) * 0.006) * dt * 2.2;
      dustPos[p + 1] += (dustVel[p + 1] + Math.cos(elapsed * 0.3 + i * 1.7) * 0.005) * dt * 2.2;
      dustPos[p + 2] += (dustVel[p + 2] + Math.sin(elapsed * 0.35 + i * 0.6) * 0.006) * dt * 2.2;
      if (dustPos[p] > 1.8 || dustPos[p] < -4.2) dustVel[p] *= -1;
      if (dustPos[p + 1] > 4.6) dustPos[p + 1] = 0.3;
      if (dustPos[p + 1] < 0.2) dustPos[p + 1] = 4.4;
      if (dustPos[p + 2] > 2 || dustPos[p + 2] < -2.6) dustVel[p + 2] *= -1;
    }
    (dustGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  };
  const render = (): void => {
    renderer.render(scene, camera);
  };
  const loop = (): void => {
    requestAnimationFrame(loop);
    if (paused) return;
    step(Math.min(clock.getDelta(), 0.05));
    render();
  };
  loop();

  return {
    renderer,
    book,
    rig,
    sound,
    goTo,
    next: () => goTo(book.spreadIndex + 1),
    prev: () => goTo(book.spreadIndex - 1),
    setView,
    setLight,
    lightPreset: () => preset,
    setLeafProgress: (i, p) => book.setLeafProgress(i, p),
    setCameraPose: (pos, target) => rig.setPose(pos, target),
    setPaused: (p) => {
      paused = p;
      clock.getDelta();
    },
    renderOnce: () => {
      step(0.016);
      render();
    },
    consoleErrors,
  };
}
