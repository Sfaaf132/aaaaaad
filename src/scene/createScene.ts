import * as THREE from 'three';
import { PaperSound } from '../audio/paperSound';
import type { RenderedFace } from '../textures/renderPageCanvas';
import { CameraRig, ViewMode } from './CameraRig';
import { DeskInteraction } from './DeskInteraction';
import { FanzineBook, PAGE_W } from './FanzineBook';
import { FoldableZine } from './FoldableZine';
import { createFaceMaterials } from './faceMaterials';
import { PostProcessing, createPostProcessing } from './postProcessing';
import { RealAssets, loadRealAssets } from './realDeskAssets';
import { BLOTTER, buildStudyEnvironment } from './studyEnvironment';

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
  useDeskProp(): boolean;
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
  cone: number;
}

const PRESETS: Record<LightPreset, LightParams> = {
  lamp: { spot: 68, sun: 0, fill: 0.16, rim: 0.42, env: 0.28, exposure: 1.02, bulb: 1, bg: new THREE.Color(0x161210), fogDensity: 0.015, wall: new THREE.Color(0x5d5044), cone: 1 },
  day: { spot: 6, sun: 2.7, fill: 0.35, rim: 0.25, env: 0.88, exposure: 1.05, bulb: 0.1, bg: new THREE.Color(0x8d8478), fogDensity: 0.006, wall: new THREE.Color(0xd4cbc0), cone: 0 },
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
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  renderer.domElement.classList.add('scene-canvas');

  const assets: RealAssets = await loadRealAssets(renderer);

  const scene = new THREE.Scene();
  scene.background = PRESETS.lamp.bg.clone();
  scene.environment = assets.lampEnv;
  scene.environmentIntensity = PRESETS.lamp.env;
  scene.fog = new THREE.FogExp2(0x161210, PRESETS.lamp.fogDensity);

  const camera = new THREE.PerspectiveCamera(34, host.clientWidth / host.clientHeight, 0.1, 80);
  camera.position.set(2.3, 4.2, 4.7);

  /* ------------------------------------------------------- real room */
  const study = await buildStudyEnvironment(assets.wood, assets.plaster, renderer.capabilities.getMaxAnisotropy());
  scene.add(study.root);
  const bounce = new THREE.PointLight(0xffa95a, 22, 0, 2);
  bounce.position.set(-3.0, 3.2, -4.3);
  scene.add(bounce);

  scene.add(assets.props);

  /* ---------------------------------------------------------- lights */
  const aim = new THREE.Vector3(0.05, 0, 0.15);
  const spot = new THREE.SpotLight(0xffd699, PRESETS.lamp.spot, 0, 0.72, 0.96, 1.7);
  spot.position.copy(assets.lampHead);
  spot.target.position.copy(aim);
  spot.castShadow = true;
  spot.shadow.mapSize.set(2048, 2048);
  spot.shadow.camera.near = 0.8;
  spot.shadow.camera.far = 13;
  spot.shadow.bias = -0.00018;
  spot.shadow.normalBias = 0.012;
  spot.shadow.radius = 3.5;
  scene.add(spot, spot.target);

  const fill = new THREE.DirectionalLight(0xdfe6ee, PRESETS.lamp.fill);
  fill.position.set(6, 4, 3.5);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0x8db4e8, PRESETS.lamp.rim);
  rim.position.set(4.5, 3.2, -3.5);
  scene.add(rim);
  const sun = new THREE.DirectionalLight(0xfff3dd, 0);
  sun.position.set(-5, 7, 2.5);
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

  const coneLen = assets.lampHead.distanceTo(aim);
  const coneMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uAlpha: { value: 0.055 }, uColor: { value: new THREE.Color(0xffcf88) } },
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying float vT;
      void main() {
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = normalize(-mv.xyz);
        vT = position.y / 3.6 + 0.5;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uAlpha; uniform vec3 uColor;
      varying vec3 vN; varying vec3 vV; varying float vT;
      void main() {
        float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float fade = smoothstep(0.0, 0.35, vT) * (0.45 + 0.55 * vT);
        gl_FragColor = vec4(uColor, uAlpha * f * fade);
      }`,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.6, 32, 1, true), coneMat);
  cone.scale.set(1.35, coneLen / 3.6, 1.35);
  cone.position.copy(assets.lampHead).add(aim).multiplyScalar(0.5);
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), assets.lampHead.clone().sub(aim).normalize());
  cone.renderOrder = 5;
  scene.add(cone);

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
  zine.root.position.y += BLOTTER.h;
  zine.root.visible = false;
  scene.add(zine.root);

  const bookShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: roundedShadowTexture(), transparent: true, depthWrite: false, opacity: 0.8 }),
  );
  bookShadow.rotation.x = -Math.PI / 2;
  bookShadow.position.y = BLOTTER.h + 0.0018;
  scene.add(bookShadow);

  const rig = new CameraRig(camera, renderer.domElement);
  const sound = new PaperSound();
  const desk = new DeskInteraction(sound);
  desk.register(assets.spectacles, 'metal', { lift: 0.72, tilt: [0.48, 0, 0], towardCamera: 0.45 });
  desk.register(assets.cup, 'ceramic', { lift: 0.63, tilt: [0.26, 0, -0.56] });
  desk.register(assets.clipboard, 'wood', { lift: 0.77, tilt: [0.88, 0, 0] });
  if (study.books) desk.register(study.books, 'paper', { lift: 0.14, tilt: [0, 0.22, 0], slide: [0.55, 0] });
  for (const photo of study.photos) desk.register(photo, 'paper', { lift: 0.53, tilt: [Math.PI, 0, 0] });
  scene.add(desk.root);

  /* ------------------------------------------------------- light state */
  let preset: LightPreset = 'lamp';
  const cur: LightParams = { ...PRESETS.lamp, bg: PRESETS.lamp.bg.clone(), wall: PRESETS.lamp.wall.clone() };
  const post: PostProcessing = createPostProcessing(renderer, scene, camera, host.clientWidth, host.clientHeight);
  const applyLight = (p: LightParams): void => {
    spot.intensity = p.spot;
    sun.intensity = p.sun;
    fill.intensity = p.fill;
    rim.intensity = p.rim;
    scene.environmentIntensity = p.env;
    renderer.toneMappingExposure = p.exposure;
    (scene.background as THREE.Color).copy(p.bg);
    study.wallMat.color.copy(p.wall);
    const dayT = Math.min(1, Math.max(0, (0.015 - p.fogDensity) / 0.007));
    bounce.intensity = 30 * (1 - dayT) + 4 * dayT;
    book.setTranslucency(1 - 0.7 * dayT);
    const fog = scene.fog as THREE.FogExp2;
    fog.color.copy(p.bg);
    fog.density = p.fogDensity;
    for (const m of assets.lampBulbMaterials) if (m.name.endsWith('_light')) m.emissiveIntensity = 4.0 * p.bulb;
    coneMat.uniforms.uAlpha.value = 0.055 * p.cone;
    cone.visible = p.cone > 0.01;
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
    distance: number;
  }
  const pickBook = (): Hit | null => {
    if (!book.root.visible) return null;
    const hits = ray.intersectObjects(book.meshes, false);
    if (!hits.length) return null;
    const h = hits[0];
    return { leaf: h.object.userData.leaf as number, local: book.book.worldToLocal(h.point.clone()), distance: h.distance };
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
      if (!e.isPrimary || e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || press || desk.grabbing) return;
      setNdc(e);
      const hit = pickBook();
      if (desk.grab(e, ray, hit?.distance ?? Infinity)) {
        rig.controls.enabled = false;
        book.setHover(-1, 0);
        dom.style.cursor = 'grabbing';
        dom.setPointerCapture(e.pointerId);
        return;
      }
      if (!hit || book.isMoving) return;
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
    if (desk.grabbing) {
      setNdc(e);
      desk.move(e, ray.ray);
      return;
    }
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
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      setNdc(e);
      const hit = pickBook();
      if (desk.hover(ray, hit?.distance ?? Infinity)) {
        dom.style.cursor = 'grab';
        book.setHover(-1, 0);
        return;
      }
      dom.style.cursor = 'default';
      if (rig.mode === 'fold' || book.isMoving) return;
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
    if (desk.release(e.pointerId, e.type !== 'pointerup')) {
      rig.controls.enabled = true;
      if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId);
      setNdc(e);
      const hover = e.type === 'pointerup' && e.pointerType === 'mouse' && desk.hover(ray, pickBook()?.distance ?? Infinity);
      if (!hover) desk.hover();
      dom.style.cursor = hover ? 'grab' : 'default';
      return;
    }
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
  dom.addEventListener('lostpointercapture', (e) => {
    if (desk.grabbing) release(e);
  });
  dom.addEventListener('pointerleave', () => {
    if (desk.grabbing) return;
    desk.hover();
    book.setHover(-1, 0);
    dom.style.cursor = 'default';
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && rig.isFocus) {
      rig.exitFocus();
      cb.onViewChange?.(rig.mode);
    }
  });

  let propsT = 0;
  const setView = (mode: ViewMode, instant = false): void => {
    const pointer = desk.cancel();
    if (pointer !== undefined) {
      rig.controls.enabled = true;
      if (dom.hasPointerCapture(pointer)) dom.releasePointerCapture(pointer);
      dom.style.cursor = 'default';
    }
    const showDeskProps = mode !== 'fold';
    desk.show(showDeskProps);
    if (!showDeskProps) dom.style.cursor = 'default';
    rig.setView(mode, instant);
    const fold = mode === 'fold';
    book.root.visible = !fold;
    zine.root.visible = fold;
    book.setInspect(mode === 'inspect');
    if (instant) {
      book.snapInspect(mode === 'inspect');
      propsT = fold ? 1 : mode === 'read' || mode.startsWith('focus') ? 0.1 : 0;
      assets.setPropsOffset(propsT);
    }
    cb.onViewChange?.(rig.mode);
  };

  const onResize = (): void => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    renderer.setSize(w, h);
    post.setSize(w, h);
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
    const lampMode = preset === 'lamp';
    const tgt: LightParams = {
      ...base,
      spot: lampMode ? lerpN(base.spot, 48, readMix) : base.spot,
      fill: lampMode ? lerpN(base.fill, 0.48, readMix) : base.fill,
      env: lampMode ? lerpN(base.env, 0.56, readMix) : base.env,
      cone: base.cone * (1 - readMix),
    };
    const k = 1 - Math.exp(-dt * 4);
    dustMat.opacity = 0.12 * (1 - readMix);
    const foldTarget = rig.mode === 'fold' ? 1 : reading ? 0.1 : 0;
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
    cur.cone = lerpN(cur.cone, tgt.cone, k);
    cur.fogDensity = lerpN(cur.fogDensity, tgt.fogDensity, k);
    cur.bg.lerp(tgt.bg, k);
    cur.wall.lerp(tgt.wall, k);
    applyLight(cur);
    post.setParams({ vignette: lerpN(0.28, 0.05, readMix), grain: lerpN(0.011, 0.004, readMix), bloom: lerpN(0.2, 0.03, readMix) });
    book.update(dt);
    rig.update(dt);
    desk.update(dt, camera);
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
    post.render(1 / 60);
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
    useDeskProp: () => desk.useHovered(),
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
