import * as THREE from 'three';
import type { RenderedFace } from '../textures/renderPageCanvas';

/** One printed-face material per Cara, shared by the bound book and the single-sheet fold. */
export function createFaceMaterials(faces: RenderedFace[], renderer: THREE.WebGLRenderer, paperNormal: THREE.Texture): THREE.MeshPhysicalMaterial[] {
  const aniso = renderer.capabilities.getMaxAnisotropy();
  return faces.map((face) => {
    const map = new THREE.CanvasTexture(face.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = aniso;
    map.generateMipmaps = true;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    const rough = new THREE.CanvasTexture(face.roughness);
    rough.colorSpace = THREE.NoColorSpace;
    rough.anisotropy = aniso;
    return new THREE.MeshPhysicalMaterial({
      map,
      normalMap: paperNormal,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughnessMap: rough,
      roughness: 1,
      metalness: 0.02,
      side: THREE.FrontSide,
      envMapIntensity: 0.6,
      emissive: new THREE.Color(0x2d1a0b),
      emissiveIntensity: 0,
      sheen: 0.25,
      sheenRoughness: 0.9,
      sheenColor: new THREE.Color(0xfff1dc),
      clearcoat: 0,
    });
  });
}

export function createBlankMaterial(paperNormal: THREE.Texture): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0xe9e1d1,
    normalMap: paperNormal,
    normalScale: new THREE.Vector2(0.62, 0.62),
    roughness: 0.94,
    metalness: 0.02,
    envMapIntensity: 0.5,
    sheen: 0.3,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0xfff1dc),
  });
}
