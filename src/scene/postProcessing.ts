import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const FilmicLensShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVignette: { value: 0.28 },
    uGrain: { value: 0.011 },
    uContrast: { value: 0.08 },
    uWarmth: { value: 0.5 },
    uTime: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uContrast;
    uniform float uWarmth;
    uniform float uTime;
    varying vec2 vUv;
    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = tex.rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float pivot = 0.18;
      vec3 curved = pivot * pow(max(c, vec3(1e-4)) / pivot, vec3(1.0 + uContrast));
      c = mix(c, curved, smoothstep(0.0, 0.5, l + 0.2));
      vec3 warm = vec3(1.0 + 0.05 * uWarmth, 1.0, 1.0 - 0.07 * uWarmth);
      vec3 cool = vec3(0.98, 1.0, 1.03);
      c *= mix(cool, warm, smoothstep(0.02, 0.6, l));
      vec2 q = vUv - 0.5;
      float v = smoothstep(0.85, 0.15, length(q * vec2(1.0, 0.9)) * 1.25);
      c *= mix(1.0 - uVignette, 1.0, v);
      float g = hash(vUv * 1400.0 + fract(uTime) * 91.7) - 0.5;
      c += g * uGrain * (0.35 + l);
      gl_FragColor = vec4(c, tex.a);
    }
  `,
};

export interface PostParams {
  bloom?: number;
  vignette?: number;
  grain?: number;
}

export interface PostProcessing {
  composer: EffectComposer;
  setSize(w: number, h: number): void;
  setParams(p: PostParams): void;
  render(dt: number): void;
}

export function createPostProcessing(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number): PostProcessing {
  const pr = renderer.getPixelRatio();
  const target = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.24, 0.55, 1.15);
  composer.addPass(bloom);
  const lens = new ShaderPass(FilmicLensShader);
  composer.addPass(lens);
  composer.addPass(new OutputPass());
  let time = 0;
  return {
    composer,
    setSize: (nw, nh) => {
      composer.setSize(nw, nh);
    },
    setParams: (p) => {
      if (p.bloom !== undefined) bloom.strength = p.bloom;
      if (p.vignette !== undefined) lens.uniforms.uVignette.value = p.vignette;
      if (p.grain !== undefined) lens.uniforms.uGrain.value = p.grain;
    },
    render: (dt) => {
      time += dt;
      lens.uniforms.uTime.value = time;
      composer.render(dt);
    },
  };
}
