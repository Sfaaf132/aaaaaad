# Plan 002: Fix boot font timeout bypass, unawaited PBR texture loads, and fragile relative paper paths

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat fd01684..HEAD -- src/textures/renderPageCanvas.ts src/scene/realDeskAssets.ts src/textures/imageLoader.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: `plans/001-establish-vitest-verification-baseline.md`
- **Category**: bug
- **Planned at**: commit `fd01684`, 2026-12-02

## Why this matters

Three closely related boot-loading defects currently hurt first-load reliability:
1. `renderAllFaces()` in `src/textures/renderPageCanvas.ts:662` calls `await document.fonts.ready` *after* `loadFonts()` already raced `document.fonts.ready` against a 6-second timeout (`:652-657`). If Google Fonts hangs on restricted or offline school Wi-Fi, the timeout is completely bypassed and boot stalls indefinitely on the loading screen.
2. `loadRealAssets()` in `src/scene/realDeskAssets.ts:138, 160-166` loads 18.3 MB of PBR textures (`wood_table_worn`, `painted_plaster_wall`, `Paper001_1K-JPG_NormalGL.jpg`) via fire-and-forget `tl.load(...)` without awaiting them in `Promise.all`, so `#loader` hides before the desk, wall, and paper normal map finish downloading/decoding (causing flat untextured pop-in and unlogged 404 failures).
3. `src/textures/imageLoader.ts:42-43, 57` resolves paper textures by prepending `${BASE}images/` to `'../assets3d/textures/paper/...'`, producing `./images/../assets3d/...` — fragile segment traversal that can 404 under non-trailing-slash paths and silently resolve blank images.

Fixing all three makes startup deterministic, resilient offline, and visually complete the moment `#loader` fades out.

## Current state

- `src/textures/renderPageCanvas.ts` — font loader (`loadFonts`, lines 639–658) and face rendering entry point (`renderAllFaces`, lines 660–670).
- `src/scene/realDeskAssets.ts` — loads HDRIs, PBR textures (`pbr`, lines 136–146; `loadRealAssets`, lines 148–178), and GLTF desk props.
- `src/textures/imageLoader.ts` — image manifest (`FILES`, lines 23–44) and `loadOne` / `loadAllImages` (lines 46–69).

Current excerpts:

```ts
// src/textures/renderPageCanvas.ts:639-670
export async function loadFonts(): Promise<void> {
  const specs = [
    `400 40px Anton`,
    `400 40px Newsreader`,
    `italic 400 40px Newsreader`,
    `600 40px Newsreader`,
    `italic 500 40px Newsreader`,
    `italic 600 40px Newsreader`,
    `500 24px 'IBM Plex Mono'`,
    `600 24px 'IBM Plex Mono'`,
    `500 40px Caveat`,
    `400 40px 'Special Elite'`,
  ];
  const timeout = new Promise<void>((r) => setTimeout(r, 6000));
  const loading = (async () => {
    await Promise.all(specs.map((s) => document.fonts.load(s, 'AÁáÑñ¿¡→0123«»').catch(() => [])));
    await document.fonts.ready;
  })();
  await Promise.race([loading, timeout]);
}

export async function renderAllFaces(onProgress?: (i: number) => void): Promise<{ faces: RenderedFace[]; imgs: Imgs }> {
  const [, imgs] = await Promise.all([loadFonts(), loadAllImages()]);
  await document.fonts.ready;
  const out: RenderedFace[] = [];
  for (let i = 0; i < FACES.length; i++) {
    out.push(renderFace(i, imgs));
    onProgress?.(i + 1);
    await new Promise((r) => setTimeout(r, 0));
  }
  return { faces: out, imgs };
}
```

```ts
// src/scene/realDeskAssets.ts:136-178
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
  const [lampEnv, dayEnv, lamp, cassette, notebook, magnifier] = await Promise.all([
    env('comfy_cafe_1k.hdr'),
    env('brown_photostudio_02_1k.hdr'),
    loadRealModel(gl, aniso, { name: 'desk_lamp_arm_01', scale: 4.35, seatAtOriginY: true, noShadow: true }),
    loadRealModel(gl, aniso, { name: 'portable_cassette_player', scale: 10.2, rotX: -Math.PI / 2, drop: ['portable_cassette_player_casette'] }),
    loadRealModel(gl, aniso, { name: 'binder_notebook', scale: 7.2, hide: ['binder_notebook_closed'] }),
    loadRealModel(gl, aniso, { name: 'magnifying_glass_01', scale: 5.8, rotX: -Math.PI / 2 }),
  ]);
  pmrem.dispose();
```

```ts
// src/textures/imageLoader.ts:23-59
const FILES: Record<ImageId, string> = {
  'maus-cover-complete': 'maus-cover-complete.jpg',
  ...
  'colegio-antuquenu': 'colegio-antuquenu.png',
  'paper-cotton': '../assets3d/textures/paper/Paper001_1K-JPG_Color.jpg',
  'paper-kraft': '../assets3d/textures/paper/Paper006_1K-JPG_Color.jpg',
};

function loadOne(file: string): Promise<HTMLImageElement> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => {
      console.warn('[fanzine] no se pudo cargar la imagen', file);
      const blank = new Image();
      resolve(blank);
    };
    img.src = `${import.meta.env.BASE_URL}images/${file}`;
  });
}
```

Repo conventions:
- URL resolution relative to Vite's base follows `src/scene/realDeskAssets.ts:5-6`: `const BASE = import.meta.env.BASE_URL;` and template interpolation `${BASE}<path-without-leading-slash>`.
- Tests use Vitest (`import { describe, expect, it, vi } from 'vitest'`) following Plan 001's suites (`src/textures/zineIllustrations.test.ts`). DOM-dependent unit tests add `// @vitest-environment happy-dom` on line 1.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Typecheck | `npx tsc --noEmit` | exit 0, no output |
| Run targeted tests | `npx vitest run src/textures/imageLoader.test.ts src/textures/renderPageCanvas.test.ts` | exit 0, all pass |
| Run full test suite | `npm test` | exit 0, all pass |
| Build | `npm run build` | exit 0 |

## Scope

**In scope** (the only files you should modify or create):
- `src/textures/renderPageCanvas.ts`
- `src/scene/realDeskAssets.ts`
- `src/textures/imageLoader.ts`
- `src/textures/imageLoader.test.ts` (create)
- `src/textures/renderPageCanvas.test.ts` (create)
- `plans/README.md` (status row update only)

**Out of scope** (do NOT touch, even though they look related):
- Deleting unused assets or removing `'maus-cover-vol2'` from `imageLoader.ts` — handled separately in Plan 003.
- Parallelizing `renderAllFaces` with `createScene` in `src/main.ts` — handled in Plan 003.
- Lazy-loading `dayEnv` or compressing textures — separate performance plan.
- Self-hosting Google Fonts or editing `index.html`.
- Any changes to the 8 page layouts (`face1`..`face8`) inside `renderPageCanvas.ts`.

## Git workflow

- Branch: `advisor/002-fix-boot-font-timeout-and-pbr-texture-races`
- Keep commits small and descriptive (matching repo style).
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Fix `loadFonts()` timeout cleanup and remove bypassed `await document.fonts.ready`

In `src/textures/renderPageCanvas.ts`:
1. Add an optional `timeoutMs = 6000` parameter to `loadFonts(timeoutMs = 6000): Promise<void>` so tests can pass a small value (or use fake timers cleanly) while production keeps the 6000 ms default.
2. Clear the timeout handle in `finally` after `Promise.race([loading, timeout])` so no dangling timer stays alive once fonts load:

```ts
export async function loadFonts(timeoutMs = 6000): Promise<void> {
  const specs = [
    `400 40px Anton`,
    `400 40px Newsreader`,
    `italic 400 40px Newsreader`,
    `600 40px Newsreader`,
    `italic 500 40px Newsreader`,
    `italic 600 40px Newsreader`,
    `500 24px 'IBM Plex Mono'`,
    `600 24px 'IBM Plex Mono'`,
    `500 40px Caveat`,
    `400 40px 'Special Elite'`,
  ];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((r) => {
    timer = setTimeout(r, timeoutMs);
  });
  const loading = (async () => {
    await Promise.all(specs.map((s) => document.fonts.load(s, 'AÁáÑñ¿¡→0123«»').catch(() => [])));
    await document.fonts.ready;
  })();
  try {
    await Promise.race([loading, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
```

3. In `renderAllFaces` (`src/textures/renderPageCanvas.ts:660-663`), **delete** the unguarded `await document.fonts.ready;` line immediately following `await Promise.all([loadFonts(), loadAllImages()]);`.

**Verify**: `npx tsc --noEmit` → exits 0.

### Step 2: Await PBR texture loading in `src/scene/realDeskAssets.ts`

In `src/scene/realDeskAssets.ts`:
1. Convert `pbr(...)` to `async function pbr(...): Promise<PBRSet>`, loading all 3 channels via `loader.loadAsync(...)` inside `Promise.all(...)`:

```ts
async function loadTexture(
  loader: THREE.TextureLoader,
  path: string,
  aniso: number,
  srgb: boolean,
  repeat: [number, number],
): Promise<THREE.Texture> {
  const t = await loader.loadAsync(url(path));
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  return t;
}

async function pbr(
  loader: THREE.TextureLoader,
  dir: string,
  aniso: number,
  names: [string, string, string],
  repeat: [number, number],
): Promise<PBRSet> {
  const [map, normalMap, roughnessMap] = await Promise.all([
    loadTexture(loader, `textures/${dir}/${names[0]}`, aniso, true, repeat),
    loadTexture(loader, `textures/${dir}/${names[1]}`, aniso, false, repeat),
    loadTexture(loader, `textures/${dir}/${names[2]}`, aniso, false, repeat),
  ]);
  return { map, normalMap, roughnessMap };
}
```

2. In `loadRealAssets`, move `wood`, `plaster`, and `paperNormal` into the existing `Promise.all([...])` alongside `lampEnv`, `dayEnv`, and the 4 GLTF models so all textures and models download in parallel and `loadRealAssets` resolves only after every PBR texture is ready:

```ts
  const tl = new THREE.TextureLoader();
  const gl = new GLTFLoader();
  const [lampEnv, dayEnv, wood, plaster, paperNormal, lamp, cassette, notebook, magnifier] = await Promise.all([
    env('comfy_cafe_1k.hdr'),
    env('brown_photostudio_02_1k.hdr'),
    pbr(tl, 'wood_table_worn', aniso, ['diff.jpg', 'nor_gl.jpg', 'rough.jpg'], [2.6, 1.7]),
    pbr(tl, 'painted_plaster_wall', aniso, ['diff.jpg', 'nor_gl.jpg', 'rough.jpg'], [2.2, 1.2]),
    loadTexture(tl, 'textures/paper/Paper001_1K-JPG_NormalGL.jpg', aniso, false, [2.5, 3.5]),
    loadRealModel(gl, aniso, { name: 'desk_lamp_arm_01', scale: 4.35, seatAtOriginY: true, noShadow: true }),
    loadRealModel(gl, aniso, { name: 'portable_cassette_player', scale: 10.2, rotX: -Math.PI / 2, drop: ['portable_cassette_player_casette'] }),
    loadRealModel(gl, aniso, { name: 'binder_notebook', scale: 7.2, hide: ['binder_notebook_closed'] }),
    loadRealModel(gl, aniso, { name: 'magnifying_glass_01', scale: 5.8, rotX: -Math.PI / 2 }),
  ]);
```

3. Keep `pmrem.dispose();` immediately after `Promise.all` (unchanged).

**Verify**: `npx tsc --noEmit` → exits 0.

### Step 3: Remove `../` path traversal in `src/textures/imageLoader.ts`

In `src/textures/imageLoader.ts`:
1. Export a pure helper `export function resolveImageUrl(id: ImageId, base = import.meta.env.BASE_URL): string` and change `FILES` entries to explicit base-relative paths (e.g. `'images/maus-cover-complete.jpg'` for image assets and `'assets3d/textures/paper/Paper001_1K-JPG_Color.jpg'` / `'assets3d/textures/paper/Paper006_1K-JPG_Color.jpg'` for paper textures), removing `'../'` completely:

```ts
const FILES: Record<ImageId, string> = {
  'maus-cover-complete': 'images/maus-cover-complete.jpg',
  'maus-cover-vol2': 'images/maus-cover-vol2.jpg',
  // ... all other entries prefixed with 'images/' ...
  'colegio-antuquenu': 'images/colegio-antuquenu.png',
  'paper-cotton': 'assets3d/textures/paper/Paper001_1K-JPG_Color.jpg',
  'paper-kraft': 'assets3d/textures/paper/Paper006_1K-JPG_Color.jpg',
};

export const IMAGE_IDS = Object.keys(FILES) as ImageId[];

export function resolveImageUrl(id: ImageId, base = import.meta.env.BASE_URL): string {
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${FILES[id]}`;
}
```

2. Update `loadOne(id: ImageId)` to set `img.src = resolveImageUrl(id);` and log `FILES[id]` on `onerror`.

**Verify**: `npx tsc --noEmit && grep -rn "\.\./assets3d" src/` → `tsc` exits 0 and `grep` returns no matches.

### Step 4: Write unit tests for font timeout behavior and image URL resolution

1. Create `src/textures/renderPageCanvas.test.ts` (with `// @vitest-environment happy-dom`):
   - Mock `document.fonts` with a `load` method returning a never-resolving Promise and a `ready` getter returning a never-resolving Promise.
   - Using `vi.useFakeTimers()`, call `const p = loadFonts(6000);`, advance timers by `6000` ms via `await vi.advanceTimersByTimeAsync(6000)`, and assert `p` resolves cleanly without hanging.
   - Also test the happy path: when `document.fonts.load` and `document.fonts.ready` resolve immediately, `loadFonts(6000)` resolves without waiting for timers and clears its timer (`vi.getTimerCount() === 0`).
   - Restore real timers in `afterEach`.
2. Create `src/textures/imageLoader.test.ts` (node environment):
   - Iterate over all `IMAGE_IDS`: assert `resolveImageUrl(id, './')` starts with `'./images/'` or `'./assets3d/'` and NEVER contains `'..'`.
   - Assert `resolveImageUrl('paper-cotton', '/subpath')` produces `'/subpath/assets3d/textures/paper/Paper001_1K-JPG_Color.jpg'` (handles missing trailing slash on `base`).
   - Assert every resolved relative file path exists on disk under `public/` using Node `fs.existsSync`!

**Verify**: `npm test && npx tsc --noEmit && npm run build` → all tests pass, `tsc` exits 0, `vite build` exits 0.

## Test plan

- `src/textures/renderPageCanvas.test.ts`:
  - `loadFonts()` resolves at timeout when `document.fonts.ready` stalls indefinitely;
  - `loadFonts()` resolves immediately and leaves 0 pending timers when fonts load normally.
- `src/textures/imageLoader.test.ts`:
  - every `ImageId` resolves without `..` traversal segments;
  - trailing-slash normalization works for both `'./'` and `'/app'`;
  - every manifest path maps to an existing file in `public/`.
- Verification: `npm test` → exits 0 with all existing and new tests passing.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `npx tsc --noEmit` exits 0
- [ ] `npm test` exits 0, including `src/textures/imageLoader.test.ts` and `src/textures/renderPageCanvas.test.ts`
- [ ] `npm run build` exits 0
- [ ] `grep -rn "\.\./assets3d" src/` returns 0 matches
- [ ] `grep -rn "tl\.load(" src/scene/realDeskAssets.ts` and `grep -rn "loader\.load(" src/scene/realDeskAssets.ts` return 0 matches
- [ ] `grep -c "document\.fonts\.ready" src/textures/renderPageCanvas.ts` returns `1` (only inside `loadFonts`, none in `renderAllFaces`)
- [ ] No files outside the in-scope list are modified (`git status --short`)
- [ ] `plans/README.md` status row updated to `DONE`

## STOP conditions

Stop and report back (do not improvise) if:

- `git diff --stat fd01684..HEAD` shows changes in `renderPageCanvas.ts`, `realDeskAssets.ts`, or `imageLoader.ts` that contradict the excerpts above.
- `npm test` does not yet exist (Plan 001 has not been completed).
- `document.fonts` cannot be stubbed cleanly in `happy-dom` (try `Object.defineProperty(document, 'fonts', { configurable: true, value: ... })`; if that fails twice, STOP and report).
- Any file listed in `imageLoader.ts` is missing from `public/` on disk.

## Maintenance notes

- Plan 003 builds directly on `src/textures/imageLoader.ts` (deleting `'maus-cover-vol2'`) and `src/scene/realDeskAssets.ts` (parallelizing `loadRealAssets` with `renderAllFaces`). Keep the `resolveImageUrl` and `IMAGE_IDS` exports clean so Plan 003 can reuse them.
- Note that awaiting 18.3 MB of PBR textures makes `#loader` accurately reflect real readiness instead of dismissing early; Plan 003 (parallelizing boot) and a later texture-compression plan will significantly shorten how long `#loader` stays visible.
