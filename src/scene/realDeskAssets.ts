import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

const BASE = import.meta.env.BASE_URL;
const url = (p: string): string => `${BASE}assets3d/${p}`;

export interface PBRSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export interface SideProp {
  group: THREE.Group;
  base: THREE.Vector3;
  dir: number;
}

export interface RealAssets {
  lampEnv: THREE.Texture;
  dayEnv: THREE.Texture;
  wood: PBRSet;
  plaster: PBRSet;
  paperNormal: THREE.Texture;
  props: THREE.Group;
  spectacles: THREE.Group;
  cup: THREE.Group;
  clipboard: THREE.Group;
  sideProps: SideProp[];
  lampHead: THREE.Vector3;
  lampBulbMaterials: THREE.MeshStandardMaterial[];
  setPropsOffset(t: number): void;
}

let shadowTex: THREE.CanvasTexture | null = null;
function contactShadowTexture(): THREE.CanvasTexture {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  const g = x.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.7)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.38)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}

interface ModelOpts {
  name: string;
  scale: number;
  rotX?: number;
  hide?: string[];
  only?: string;
  drop?: string[];
  seatAtOriginY?: boolean;
  noShadow?: boolean;
  envIntensity?: number;
}

async function loadRealModel(loader: GLTFLoader, aniso: number, o: ModelOpts): Promise<THREE.Group> {
  const gltf = await loader.loadAsync(url(`models/${o.name}/${o.name}.gltf`));
  const model = gltf.scene;
  if (o.only) {
    const node = model.getObjectByName(o.only);
    if (!node) throw new Error(`Missing model node: ${o.only}`);
    model.attach(node);
    for (const child of [...model.children]) if (child !== node) child.removeFromParent();
  }
  for (const n of o.hide ?? []) {
    const node = model.getObjectByName(n);
    node?.removeFromParent();
  }
  model.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats as THREE.MeshStandardMaterial[]) {
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'] as const) {
        const t = mat[k];
        if (t) t.anisotropy = aniso;
      }
      mat.envMapIntensity = o.envIntensity ?? 1;
    }
  });
  model.scale.setScalar(o.scale);
  model.rotation.x = o.rotX ?? 0;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  if (o.seatAtOriginY) {
    const v = new THREE.Vector3();
    const acc = new THREE.Vector3();
    let n = 0;
    model.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      const pos = mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        if (v.y < -0.2) {
          acc.add(v);
          n++;
        }
      }
    });
    if (n) acc.divideScalar(n);
    model.position.x -= acc.x;
    model.position.z -= acc.z;
  } else {
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= box.min.y;
  }
  for (const n of o.drop ?? []) {
    const node = model.getObjectByName(n);
    if (!node) continue;
    model.updateMatrixWorld(true);
    const nb = new THREE.Box3().setFromObject(node);
    const parent = node.parent as THREE.Object3D;
    const from = new THREE.Vector3(0, 0, 0);
    const to = new THREE.Vector3(0, -nb.min.y, 0);
    parent.updateMatrixWorld(true);
    node.position.add(parent.worldToLocal(to).sub(parent.worldToLocal(from)));
  }
  const wrapper = new THREE.Group();
  wrapper.add(model);
  wrapper.updateMatrixWorld(true);
  const size = box.getSize(new THREE.Vector3());
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(size.x * 1.35 + 0.1, size.z * 1.35 + 0.1),
    new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false, opacity: 0.85 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.0015;
  shadow.renderOrder = 1;
  if (!o.noShadow) wrapper.add(shadow);
  return wrapper;
}

function pbr(loader: THREE.TextureLoader, dir: string, aniso: number, names: [string, string, string], repeat: [number, number]): PBRSet {
  const load = (f: string, srgb: boolean): THREE.Texture => {
    const t = loader.load(url(`textures/${dir}/${f}`));
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
    t.anisotropy = aniso;
    return t;
  };
  return { map: load(names[0], true), normalMap: load(names[1], false), roughnessMap: load(names[2], false) };
}

export async function loadRealAssets(renderer: THREE.WebGLRenderer): Promise<RealAssets> {
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const hdr = new RGBELoader();
  const env = async (f: string): Promise<THREE.Texture> => {
    const tex = await hdr.loadAsync(url(`hdris/${f}`));
    tex.mapping = THREE.EquirectangularReflectionMapping;
    const rt = pmrem.fromEquirectangular(tex);
    tex.dispose();
    return rt.texture;
  };
  const tl = new THREE.TextureLoader();
  const wood = pbr(tl, 'wood_table_worn', aniso, ['diff.jpg', 'nor_gl.jpg', 'rough.jpg'], [2.6, 1.7]);
  const plaster = pbr(tl, 'painted_plaster_wall', aniso, ['diff.jpg', 'nor_gl.jpg', 'rough.jpg'], [2.2, 1.2]);
  const paperNormal = tl.load(url('textures/paper/Paper001_1K-JPG_NormalGL.jpg'));
  paperNormal.colorSpace = THREE.NoColorSpace;
  paperNormal.wrapS = paperNormal.wrapT = THREE.RepeatWrapping;
  paperNormal.repeat.set(2.5, 3.5);
  paperNormal.anisotropy = aniso;

  const gl = new GLTFLoader();
  const [lampEnv, dayEnv, lamp, cassette, notebook, magnifier, spectacles, cup, clipboard] = await Promise.all([
    env('comfy_cafe_1k.hdr'),
    env('brown_photostudio_02_1k.hdr'),
    loadRealModel(gl, aniso, { name: 'desk_lamp_arm_01', scale: 4.35, seatAtOriginY: true, noShadow: true }),
    loadRealModel(gl, aniso, { name: 'portable_cassette_player', scale: 10.2, rotX: -Math.PI / 2, drop: ['portable_cassette_player_casette'] }),
    loadRealModel(gl, aniso, { name: 'binder_notebook', scale: 7.2, hide: ['binder_notebook_closed'] }),
    loadRealModel(gl, aniso, { name: 'magnifying_glass_01', scale: 5.8, rotX: -Math.PI / 2 }),
    loadRealModel(gl, aniso, { name: 'round_spectacles', scale: 5.6, noShadow: true }),
    loadRealModel(gl, aniso, { name: 'tea_set_01', only: 'tea_set_01_cup_small_01', scale: 7, noShadow: true }),
    loadRealModel(gl, aniso, { name: 'clipboard', scale: 4.1, noShadow: true }),
  ]);
  pmrem.dispose();

  const props = new THREE.Group();
  const sideProps: SideProp[] = [];
  const put = (g: THREE.Group, x: number, z: number, ry: number): void => {
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    props.add(g);
    sideProps.push({ group: g, base: g.position.clone(), dir: x < 0 ? -1 : 1 });
  };
  lamp.position.set(-2.55, 0, -3.25);
  lamp.rotation.y = Math.PI + 0.52;
  props.add(lamp);
  put(cassette, 3.58, -0.8, -0.38);
  put(notebook, -3.95, 0.3, 0.24);
  put(magnifier, 4.15, 1.15, -0.92);
  spectacles.position.set(-2.08, 0, 2.55);
  spectacles.rotation.y = -0.48;
  cup.position.set(1.38, 0, -2.46);
  cup.rotation.y = -0.55;
  clipboard.position.set(3.42, 0, 0.42);
  clipboard.rotation.y = -0.32;

  const lampBulbMaterials: THREE.MeshStandardMaterial[] = [];
  const lampHead = new THREE.Vector3(-3.1, 4.9, -1.1);
  lamp.updateMatrixWorld(true);
  lamp.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats as THREE.MeshStandardMaterial[]) {
      if (mat.name.endsWith('_light')) {
        lampBulbMaterials.push(mat);
        mat.emissive = new THREE.Color(0xffd08a);
        const c = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
        lampHead.copy(c).add(new THREE.Vector3(0, -0.05, 0));
      }
    }
  });

  return {
    lampEnv,
    dayEnv,
    wood,
    plaster,
    paperNormal,
    props,
    spectacles,
    cup,
    clipboard,
    sideProps,
    lampHead,
    lampBulbMaterials,
    setPropsOffset: (t: number) => {
      for (const p of sideProps) p.group.position.set(p.base.x + p.dir * 2.6 * t, p.base.y, p.base.z - 0.4 * t);
    },
  };
}
