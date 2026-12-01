import * as THREE from 'three';
import { PaperSound } from '../audio/paperSound';
import type { RenderedFace } from '../textures/renderPageCanvas';
import { CameraRig, ViewMode } from './CameraRig';
import { FanzineBook, PAGE_W } from './FanzineBook';
import { FoldableZine } from './FoldableZine';
import { createFaceMaterials } from './faceMaterials';
import { RealAssets, loadRealAssets } from './realDeskAssets';

export type LightPreset = 'lamp' | 'day';

export interface SceneCallbacks {
  onSpreadChange?: (n: number) => void;
  onViewChange?: (mode: ViewMode) => void;
  onFirstInteraction?: () => void;
}

export interface SceneApi {
  renderer: THREE.WebGLRenderer;
  book: FanzineBook;
  zine: FoldableZine;
  rig: CameraRig;
  sound: PaperSound;
  goTo(n: number, animate?: boolean): void;
  next(): void;
  prev(): void;
  setView(mode: ViewMode, instant?: boolean): void;
  setLight(preset: LightPreset, instant?: boolean): void;
  lightPreset(): LightPreset;
  setLeafProgress(i: number, p: number): void;
  setFoldProgress(p: number): void;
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
  wall: THREE.Color;
}

const PRESETS: Record<LightPreset, LightParams> = {
  lamp: { spot: 58, sun: 0, fill: 0.42, rim: 0.38, env: 0.52, exposure: 1.0, bulb: 1, bg: new THREE.Color(0x161210), fogDensity: 0.015, wall: new THREE.Color(0x5d5044) },
  day: { spot: 10, sun: 2.0, fill: 0.55, rim: 0.3, env: 0.95, exposure: 1.05, bulb: 0.1, bg: new THREE.Color(0x7e756a), fogDensity: 0.008, wall: new THREE.Color(0xc2b8aa) },
};

function roundedShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  x.filter = 'blur(14px)';
  x.fillStyle = 'rgba(0,0,0,0.85)';
  x.beginPath();
  x.roundRect(44, 44, 168, 168, 14);
  x.fill();
  return new THREE.CanvasTexture(c);
}

function dustSprite(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,240,210,1)');
  g.addColorStop(1, 'rgba(255,225,180,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function createScene(host: HTMLElement, rendered: RenderedFace[], cb: SceneCallbacks = {}): Promise<SceneApi> {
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

  const assets: RealAssets = await loadRealAssets(renderer);

  const scene = new THREE.Scene();
  scene.background = PRESETS.lamp.bg.clone();
  scene.environment = assets.lampEnv;
  scene.environmentIntensity = PRESETS.lamp.env;
  scene.fog = new THREE.FogExp2(0x161210, PRESETS.lamp.fogDensity);

  const camera = new THREE.PerspectiveCamera(40, host.clientWidth / host.clientHeight, 0.1, 80);
  camera.position.set(2.3, 4.2, 4.7);

  /* ------------------------------------------------------- real room */
  const deskMat = new THREE.MeshStandardMaterial({
    map: assets.wood.map,
    normalMap: assets.wood.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: assets.wood.roughnessMap,
    roughness: 1,
    metalness: 0,
  });
  const desk = new THREE.Mesh(new THREE.BoxGeometry(28, 0.36, 9.6), deskMat);
  desk.position.set(0, -0.18, 0.95);
  desk.receiveShadow = true;
  scene.add(desk);

  const wallMat = new THREE.MeshStandardMaterial({
    map: assets.plaster.map,
    normalMap: assets.plaster.normalMap,
    roughnessMap: assets.plaster.roughnessMap,
    roughness: 1,
    color: PRESETS.lamp.wall.getHex(),
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(34, 16), wallMat);
  wall.position.set(0, 8, -6.0);
  wall.receiveShadow = true;
  scene.add(wall);
  const baseboard = new THREE.Mesh(new THREE.BoxGeometry(34, 0.5, 0.12), new THREE.MeshStandardMaterial({ color: 0x3a2818, roughness: 0.55 }));
  baseboard.position.set(0, 0.25, -5.93);
  baseboard.castShadow = baseboard.receiveShadow = true;
  scene.add(baseboard);
  const bounce = new THREE.PointLight(0xffb870, 30, 0, 2);
  bounce.position.set(-3.6, 3.4, -4.9);
  scene.add(bounce);

  scene.add(assets.props);

  /* ---------------------------------------------------------- lights */
  const spot = new THREE.SpotLight(0xffe1b5, PRESETS.lamp.spot, 0, 0.72, 0.92, 2);
  spot.position.copy(assets.lampHead);
  spot.target.position.set(0, 0, 0.1);
  spot.castShadow = true;
  spot.shadow.mapSize.set(2048, 2048);
  spot.shadow.camera.near = 1.5;
  spot.shadow.camera.far = 18;
  spot.shadow.bias = -0.0004;
  spot.shadow.normalBias = 0.02;
  spot.shadow.radius = 4;
  scene.add(spot, spot.target);

  const fill = new THREE.DirectionalLight(0xdfe6ee, PRESETS.lamp.fill);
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
  sc.left = -6;
  sc.right = 6;
  sc.top = 6;
  sc.bottom = -6;
  sc.near = 1;
  sc.far = 24;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  const DUST = 140;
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
  const dustMat = new THREE.PointsMaterial({ map: dustSprite(), size: 0.02, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, color: 0xffe2b0 });
  scene.add(new THREE.Points(dustGeo, dustMat));

  /* ------------------------------------------------- book + 1-sheet */
  const faceMats = createFaceMaterials(rendered, renderer, assets.paperNormal);
  const book = new FanzineBook(faceMats);
  scene.add(book.root);
  book.setSpread(0, false);
  const zine = new FoldableZine(faceMats, assets.paperNormal);
  zine.root.visible = false;
  scene.add(zine.root);

  const bookShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: roundedShadowTexture(), transparent: true, depthWrite: false, opacity: 0.8 }),
  );
  bookShadow.rotation.x = -Math.PI / 2;
  bookShadow.position.y = 0.0018;
  scene.add(bookShadow);

  const rig = new CameraRig(camera, renderer.domElement);
  const sound = new PaperSound();

  /* ------------------------------------------------------- light state */
  let preset: LightPreset = 'lamp';
  const cur: LightParams = { ...PRESETS.lamp, bg: PRESETS.lamp.bg.clone(), wall: PRESETS.lamp.wall.clone() };
  const applyLight = (p: LightParams): void => {
    spot.intensity = p.spot;
    sun.intensity = p.sun;
    fill.intensity = p.fill;
    rim.intensity = p.rim;
    scene.environmentIntensity = p.env;
    renderer.toneMappingExposure = p.exposure;
    (scene.background as THREE.Color).copy(p.bg);
    wallMat.color.copy(p.wall);
    const dayT = Math.min(1, Math.max(0, (0.015 - p.fogDensity) / 0.007));
    bounce.intensity = 30 * (1 - dayT) + 4 * dayT;
    book.setTranslucency(1 - 0.7 * dayT);
    const fog = scene.fog as THREE.FogExp2;
    fog.color.copy(p.bg);
    fog.density = p.fogDensity;
    for (const m of assets.lampBulbMaterials) if (m.name.endsWith('_light')) m.emissiveIntensity = 3.2 * p.bulb;
  };
  applyLight(cur);

  const setLight = (p: LightPreset, instant = false): void => {
    preset = p;
    scene.environment = p === 'lamp' ? assets.lampEnv : assets.dayEnv;
    if (instant) {
      const t = PRESETS[p];
      Object.assign(cur, { ...t, bg: t.bg.clone(), wall: t.wall.clone() });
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
      if (rig.mode === 'fold' || book.isMoving) return;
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
    if (e.pointerType === 'mouse' && rig.mode !== 'fold' && !book.isMoving && e.buttons === 0) {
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

  let propsT = 0;
  const setView = (mode: ViewMode, instant = false): void => {
    rig.setView(mode, instant);
    const fold = mode === 'fold';
    book.root.visible = !fold;
    zine.root.visible = fold;
    book.setInspect(mode === 'inspect');
    if (instant) {
      book.snapInspect(mode === 'inspect');
      propsT = fold ? 1 : 0;
      assets.setPropsOffset(propsT);
    }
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
    const reading = rig.mode === 'read' || rig.mode === 'fold' || rig.isFocus;
    readMix = lerpN(readMix, reading ? 1 : 0, 1 - Math.exp(-dt * 3));
    const tgt: LightParams = {
      ...base,
      spot: base.spot * (1 - 0.55 * readMix),
      fill: base.fill * (1 + 0.5 * readMix),
      env: base.env * (1 + 0.25 * readMix),
    };
    const k = 1 - Math.exp(-dt * 4);
    dustMat.opacity = 0.12 * (1 - readMix);
    const foldTarget = rig.mode === 'fold' ? 1 : 0;
    if (Math.abs(foldTarget - propsT) > 0.001) {
      propsT += (foldTarget - propsT) * Math.min(1, dt * 3);
      assets.setPropsOffset(propsT);
    }
    const open = 1 - Math.abs(book.book.position.x) / (PAGE_W / 2);
    bookShadow.visible = rig.mode !== 'fold';
    bookShadow.scale.set(PAGE_W * (1 + open) + 0.5, 3.5, 1);
    bookShadow.position.x = 0;
    (bookShadow.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - book.inspectLift);
    cur.spot = lerpN(cur.spot, tgt.spot, k);
    cur.sun = lerpN(cur.sun, tgt.sun, k);
    cur.fill = lerpN(cur.fill, tgt.fill, k);
    cur.rim = lerpN(cur.rim, tgt.rim, k);
    cur.env = lerpN(cur.env, tgt.env, k);
    cur.exposure = lerpN(cur.exposure, tgt.exposure, k);
    cur.bulb = lerpN(cur.bulb, tgt.bulb, k);
    cur.fogDensity = lerpN(cur.fogDensity, tgt.fogDensity, k);
    cur.bg.lerp(tgt.bg, k);
    cur.wall.lerp(tgt.wall, k);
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
    setFoldProgress: (p) => zine.setProgress(p),
    zine,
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
