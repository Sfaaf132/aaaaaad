import * as THREE from 'three';
import type { RenderedFace } from '../textures/renderPageCanvas';

/** One printed-face material per Cara, shared by the bound book and the single-sheet fold. */
export function createFaceMaterials(faces: RenderedFace[], renderer: THREE.WebGLRenderer, paperNormal: THREE.Texture): THREE.MeshStandardMaterial[] {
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
    return new THREE.MeshStandardMaterial({
      map,
      normalMap: paperNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: rough,
      roughness: 1,
      metalness: 0.02,
      side: THREE.FrontSide,
      envMapIntensity: 0.6,
      emissive: new THREE.Color(0x2d1a0b),
      emissiveIntensity: 0,
    });
  });
}

export function createBlankMaterial(paperNormal: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xe9e1d1,
    normalMap: paperNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.94,
    metalness: 0.02,
    envMapIntensity: 0.5,
  });
}
