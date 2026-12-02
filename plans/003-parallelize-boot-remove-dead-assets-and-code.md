# Plan 003: Parallelize boot waterfall, remove ~7 MB of dead assets and dead code, and enable `noUnusedLocals`

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat fd01684..HEAD -- src/main.ts src/scene/createScene.ts src/scene/FanzineBook.ts src/textures/imageLoader.ts src/textures/renderPageCanvas.ts src/textures/zineIllustrations.ts src/style.css tsconfig.json`
> Note: Plan 002 modifies `src/textures/imageLoader.ts`, `src/textures/renderPageCanvas.ts`, and `src/scene/realDeskAssets.ts` — verify Plan 002 is `DONE` and read the live lines around those edits before applying Steps 2–4. Any unexpected drift outside Plan 002 is a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: `plans/002-fix-boot-font-timeout-and-pbr-texture-races.md`
- **Category**: perf
- **Planned at**: commit `fd01684`, 2026-12-02

## Why this matters

Startup currently serializes two independent heavy workloads: `src/main.ts:44` awaits `renderAllFaces()` (font load + 20 image fetches + 8 synchronous `1536×2172` canvas renders) completely before calling `createScene()` at `:127`, which only then starts downloading ~30 MB of GLTF models, HDRIs, and 2K textures. Overlapping them runs network downloads concurrently with CPU canvas rendering.

At the same time, `public/` ships **~7.0 MB of unreferenced assets** (`clipboard/`, `medical_tape/`, `Paper005_*`, unused paper normal/roughness maps, and `maus-cover-vol2.jpg` which is fetched on every page load without ever being drawn), and `tsconfig.json` has `"noUnusedLocals": false`, allowing dead imports, unused helper functions, and ~100 lines of overridden CSS to accumulate silently.

## Current state

- `src/main.ts:41-50, 127-138` — awaits `renderAllFaces(...)` before calling `createScene(stage, rendered, ...)`.
- `src/scene/createScene.ts:85-98, 229-236` — creates `THREE.WebGLRenderer`, awaits `loadRealAssets(renderer)`, builds the room, and only uses `rendered` starting at line 230 (`createFaceMaterials(rendered, renderer, assets.paperNormal)`).
- `public/` unreferenced files (verified 0 references across `src/`):
  - `public/assets3d/models/clipboard/` (1.7 MB)
  - `public/assets3d/models/medical_tape/` (1.5 MB)
  - `public/assets3d/textures/paper/Paper005_1K-JPG_Color.jpg` (936 KB)
  - `public/assets3d/textures/paper/Paper005_1K-JPG_NormalGL.jpg` (1.0 MB)
  - `public/assets3d/textures/paper/Paper005_1K-JPG_Roughness.jpg` (303 KB)
  - `public/assets3d/textures/paper/Paper001_1K-JPG_Roughness.jpg` (427 KB)
  - `public/assets3d/textures/paper/Paper006_1K-JPG_NormalGL.jpg` (415 KB)
  - `public/assets3d/textures/paper/Paper006_1K-JPG_Roughness.jpg` (598 KB)
  - `public/images/maus-cover-vol2.jpg` (73 KB; listed in `imageLoader.ts:3, 25`, never used in `renderPageCanvas.ts`).
- Dead TypeScript symbols & CSS:
  - `src/textures/zineIllustrations.ts:8` (`export const PAPER = '#ECE3D2';`) and `:102-119` (`export function stampBox(...)`) — 0 usages.
  - `src/textures/renderPageCanvas.ts:30` (unused `stampBox` import), `:33` (`export { drawWrappedText };` unused re-export), `:485, 487` (`const a = drawArchivalPlate(...); ... void a;`), `:672` (`void FONT_TYPE;` — `FONT_TYPE` is already used at line 254).
  - `src/scene/FanzineBook.ts:407-417` (`next()` and `prev()` — `createScene.ts:582-583` uses `goTo(book.spreadIndex ± 1)` directly).
  - `src/style.css:52-54` (`.loader { position: absolute; }` — element uses `#loader` with no `.loader` class) and `:615-695` (`/* gallery glass HUD */` overrides background/border/box-shadow/color rules already written at `:109-380` and `:516-558`).
  - `tsconfig.json:8` (`"noUnusedLocals": false`).

Current excerpts:

```ts
// src/main.ts:41-50, 127-136
async function boot(): Promise<void> {
  const loaderFill = $('loader-fill');
  performance.mark('faces-start');
  const { faces: rendered } = await renderAllFaces((n) => {
    loaderFill.style.width = `${Math.round((n / 8) * 100)}%`;
  });

  performance.mark('faces-done');
  const faces = rendered.map((f) => f.canvas);
  ...
  const api = await createScene(stage, rendered, {
    onSpreadChange: (n) => {
      syncSpread(n);
      hideHint();
    },
    onViewChange: syncView,
    onFirstInteraction: hideHint,
  });
```

```ts
// src/scene/createScene.ts:85-98, 229-236
export async function createScene(host: HTMLElement, rendered: RenderedFace[], cb: SceneCallbacks = {}): Promise<SceneApi> {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  ...
  host.appendChild(renderer.domElement);
  renderer.domElement.classList.add('scene-canvas');

  const assets: RealAssets = await loadRealAssets(renderer);
  ...
  /* ------------------------------------------------- book + 1-sheet */
  const faceMats = createFaceMaterials(rendered, renderer, assets.paperNormal);
```

```ts
// src/textures/renderPageCanvas.ts:483-488, 672
  const lw = 640;
  const rw = 520;
  const a = drawArchivalPlate(S, 'maus-timeflies-mask', L.x0, 420, lw, 0, { grade: 'comic-ink', margin: 0, fig: 'FIG. 08 · Art con máscara de ratón en su mesa · Maus II', captionColor: '#cbbfa6' });
  drawArchivalPlate(S, 'maus-hellplanet-grief', L.x1 - rw, 420, rw, 0, { grade: 'comic-ink', margin: 0, fig: 'FIG. 09 · Prisionero en el planeta infierno · 1968', captionColor: '#cbbfa6' });
  void a;
...
void FONT_TYPE;
```

```ts
// src/scene/FanzineBook.ts:407-417
  next(): boolean {
    if (this.spread >= LEAVES) return false;
    this.setSpread(this.spread + 1);
    return true;
  }

  prev(): boolean {
    if (this.spread <= 0) return false;
    this.setSpread(this.spread - 1);
    return true;
  }
```

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Typecheck | `npx tsc --noEmit` | exit 0, no unused-local errors |
| Run tests | `npm test` | exit 0, all pass |
| Build | `npm run build` | exit 0 |
| Measure `public/` size | `du -sh public` | drops from ~40M to ~33M |

## Scope

**In scope** (the only files/directories you should modify, create, or delete):
- `src/main.ts`
- `src/scene/createScene.ts`
- `src/scene/FanzineBook.ts`
- `src/textures/imageLoader.ts`
- `src/textures/renderPageCanvas.ts`
- `src/textures/zineIllustrations.ts`
- `src/style.css`
- `tsconfig.json`
- Delete dead assets under `public/`:
  - `public/assets3d/models/clipboard/`
  - `public/assets3d/models/medical_tape/`
  - `public/assets3d/textures/paper/Paper005_1K-JPG_Color.jpg`
  - `public/assets3d/textures/paper/Paper005_1K-JPG_NormalGL.jpg`
  - `public/assets3d/textures/paper/Paper005_1K-JPG_Roughness.jpg`
  - `public/assets3d/textures/paper/Paper001_1K-JPG_Roughness.jpg`
  - `public/assets3d/textures/paper/Paper006_1K-JPG_NormalGL.jpg`
  - `public/assets3d/textures/paper/Paper006_1K-JPG_Roughness.jpg`
  - `public/images/maus-cover-vol2.jpg`
- `src/textures/assetIntegrity.test.ts` (create)
- `plans/README.md` (status row update only)

**Out of scope** (do NOT touch, even though they look related):
- Any of the actively used models (`desk_lamp_arm_01`, `portable_cassette_player`, `binder_notebook`, `magnifying_glass_01`), HDRIs (`comfy_cafe_1k.hdr`, `brown_photostudio_02_1k.hdr`), or used textures (`wood_table_worn`, `painted_plaster_wall`, `Paper001_1K-JPG_Color.jpg`, `Paper001_1K-JPG_NormalGL.jpg`, `Paper006_1K-JPG_Color.jpg`).
- Changing visual styling of the HUD — CSS cleanup must preserve the exact final computed styles currently produced by `src/style.css:615-695`.
- Removing `consoleErrors` or `onSettle` or gating `window.__fanzineDebug` — deferred to a separate debug/security cleanup plan.
- Changing `buildReader`/`buildSheet` PNG encoding — handled in Plan 004.

## Git workflow

- Branch: `advisor/003-parallelize-boot-remove-dead-assets-and-code`
- Commit logically (e.g., Step 1 boot parallelization, Step 2 dead asset removal, Step 3 dead code & CSS + `noUnusedLocals`).
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Parallelize `renderAllFaces()` and `loadRealAssets()` at boot

1. Update `createScene`'s signature in `src/scene/createScene.ts:85` so it accepts either an already-resolved `RenderedFace[]` or a `Promise<RenderedFace[]>`:

```ts
export async function createScene(
  host: HTMLElement,
  renderedInput: RenderedFace[] | Promise<RenderedFace[]>,
  cb: SceneCallbacks = {},
): Promise<SceneApi> {
```

2. Right after creating `renderer` and appending `renderer.domElement`, await both asset loading and face rendering concurrently:

```ts
  const [assets, rendered] = await Promise.all([
    loadRealAssets(renderer),
    Promise.resolve(renderedInput),
  ]);
```

3. In `src/main.ts:41-135`:
   - Start `renderAllFaces(...)` **without** `await`ing it before `createScene`:
     ```ts
     const facesPromise = renderAllFaces((n) => {
       loaderFill.style.width = `${Math.round((n / 8) * 100)}%`;
     }).then(({ faces: rendered }) => {
       performance.mark('faces-done');
       return rendered;
     });
     ```
   - Pass `facesPromise` directly into `createScene(stage, facesPromise, { ... })` so `loadRealAssets(renderer)` starts immediately while `renderAllFaces` is running!
   - Await `const [rendered, api] = await Promise.all([facesPromise, createScene(stage, facesPromise, { ... })]);` (note: `syncSpread`, `syncView`, `hideHint`, `foldPill`, `stopFold` must be defined before calling `createScene`, exactly as they are today at lines 50–126; only move `const faces = rendered.map((f) => f.canvas);` to right after `Promise.all` resolves!).
   - Verify `faces` is only read inside `buildReader` and `buildSheet` (lines 191, 247, 250), which are defined after `api` is initialized — so defining `const faces = rendered.map((f) => f.canvas);` right after `Promise.all` preserves exact closure semantics.

**Verify**: `npx tsc --noEmit && npm test` → exits 0.

### Step 2: Remove ~7.0 MB of dead `public/` assets and `'maus-cover-vol2'`

1. Confirm with `grep -rn` that none of the 9 dead asset paths/names appear anywhere in `src/` (except `'maus-cover-vol2'` in `src/textures/imageLoader.ts`).
2. Delete the dead directories and files listed in Scope using `git rm -r` (or standard file deletion):
   - `public/assets3d/models/clipboard`
   - `public/assets3d/models/medical_tape`
   - `public/assets3d/textures/paper/Paper005_1K-JPG_Color.jpg`
   - `public/assets3d/textures/paper/Paper005_1K-JPG_NormalGL.jpg`
   - `public/assets3d/textures/paper/Paper005_1K-JPG_Roughness.jpg`
   - `public/assets3d/textures/paper/Paper001_1K-JPG_Roughness.jpg`
   - `public/assets3d/textures/paper/Paper006_1K-JPG_NormalGL.jpg`
   - `public/assets3d/textures/paper/Paper006_1K-JPG_Roughness.jpg`
   - `public/images/maus-cover-vol2.jpg`
3. In `src/textures/imageLoader.ts`, remove `'maus-cover-vol2'` from `type ImageId` and from `FILES`.

**Verify**: `du -sh public && npx tsc --noEmit && npm test` → `public/` drops to ~33M (from 40M), `tsc` exits 0, `npm test` passes (including Plan 002's `imageLoader.test.ts`).

### Step 3: Remove dead code and enable `"noUnusedLocals": true`

1. `src/textures/zineIllustrations.ts`: delete `export const PAPER = '#ECE3D2';` (line 8) and `export function stampBox(...)` (lines 102–119).
2. `src/textures/renderPageCanvas.ts`:
   - remove `stampBox` from the import block (line 30);
   - remove `export { drawWrappedText };` (line 33);
   - in `face5` (lines 485–487), change `const a = drawArchivalPlate(...);` to a plain statement `drawArchivalPlate(...);` and delete `void a;`;
   - delete `void FONT_TYPE;` at line 672.
3. `src/scene/FanzineBook.ts`: delete unused `next()` and `prev()` methods (lines 407–417). (Double-check `FanzineBook.test.ts` does not call `book.next()`/`book.prev()` — Plan 001 tests `setSpread`, not `next`/`prev`.)
4. `tsconfig.json`: change `"noUnusedLocals": false` to `"noUnusedLocals": true`.
5. Run `npx tsc --noEmit`. If any additional genuine unused local variable surfaces in an in-scope file, clean it up; if it surfaces in an out-of-scope file, treat as a STOP condition and report!

**Verify**: `npx tsc --noEmit && npm test` → exits 0 with 0 unused-local errors.

### Step 4: Clean dead/duplicated HUD rules in `src/style.css`

1. Delete the unused `.loader { position: absolute; }` block at `src/style.css:52-54`.
2. Fold the overriding values from `/* gallery glass HUD */` (`src/style.css:615-695`) cleanly into their canonical selector blocks (`.badge`, `.tool`, `.tool:hover`, `.tool[aria-pressed='true']`, `.help`, `.hint`, `.dock`, `.dock-btn`, `.dock-btn:hover:not(:disabled)`, `.dock-btn:disabled`, `.dot.active`, `.spread-label`, `.seg`, `.seg-btn`, `.seg-btn.active`, `.fold-pill`, `.fold-label`, `.fold-btn`) and delete the redundant second block at `:615-695`. Preserve EVERY final property value (e.g., `background: rgba(14, 13, 12, 0.72)`, `backdrop-filter: blur(20px) saturate(140%)`, `border: 1px solid rgba(255, 248, 238, 0.13)`, `box-shadow: 0 12px 36px rgba(0, 0, 0, 0.45)`, `color: #f2ece2`, `.badge` `border-left: 3px solid #b8261e; border-radius: 10px;`, `.tool[aria-pressed='true']` `background: #f2ece2; color: #141210; border-color: #f2ece2;`, `.fold-btn` `background: #b8261e; border-color: transparent;`, `.dock-btn:disabled` `opacity: 0.42;`, `.seg-btn.active` `background: #f2ece2; color: #141210;`).
   - Watch carefully: `.badge` previously had `background: linear-gradient(...)` at line 119 which was overridden by `background: rgba(14, 13, 12, 0.72)` at line 623 — keep the final overridden value (`rgba(14, 13, 12, 0.72)`), NOT the dead gradient!
   - Also keep `@media (max-width: 900px)` and `@media print` intact.

**Verify**: `npm run build` → exits 0 with CSS bundle smaller and 0 warnings.

### Step 5: Add asset integrity test

Create `src/textures/assetIntegrity.test.ts` (node environment) that checks:
1. Every directory under `public/assets3d/models/` is referenced in `src/scene/realDeskAssets.ts` (so dead GLTF models cannot creep back in silently).
2. Every file under `public/images/` is referenced in `src/textures/imageLoader.ts` (so unreferenced images cannot silently accumulate).
3. `public/assets3d/textures/paper/` only contains files referenced in `src/textures/imageLoader.ts` or `src/scene/realDeskAssets.ts`.

**Verify**: `npm test && npx tsc --noEmit && npm run build` → all pass, exit 0.

## Test plan

- `src/textures/assetIntegrity.test.ts`: enforces 1:1 correspondence between `public/images/`, `public/assets3d/models/`, `public/assets3d/textures/paper/` and their source manifests.
- All existing suites from Plans 001 and 002 continue passing unchanged.
- Verification: `npm test` → exits 0 with all suites passing.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `npx tsc --noEmit` exits 0 with `"noUnusedLocals": true` in `tsconfig.json`
- [ ] `npm test` exits 0, including `src/textures/assetIntegrity.test.ts`
- [ ] `npm run build` exits 0
- [ ] `ls public/assets3d/models` lists ONLY `binder_notebook`, `desk_lamp_arm_01`, `magnifying_glass_01`, `portable_cassette_player`
- [ ] `grep -rn "maus-cover-vol2\|stampBox\|void FONT_TYPE" src/` returns 0 matches
- [ ] `grep -rn "gallery glass HUD" src/style.css` returns 0 matches
- [ ] `du -sk public` is at least 6,500 KB smaller than baseline (~40,960 KB → ≤34,000 KB)
- [ ] `plans/README.md` status row updated to `DONE`

## STOP conditions

Stop and report back (do not improvise) if:

- Plan 002 has not been executed yet (`src/textures/imageLoader.ts` still has `'../assets3d/...'` or `realDeskAssets.ts` still uses `tl.load`).
- Enabling `"noUnusedLocals": true` triggers errors in files outside this plan's in-scope list.
- Any deleted file in `public/` turns out to be referenced in `src/` or `index.html`.
- `npm run build` fails after CSS consolidation.

## Maintenance notes

- `src/textures/assetIntegrity.test.ts` will fail immediately if a future contributor drops an unused image/model/paper texture into `public/` without wiring it up — update the corresponding loader or remove the unused asset before merging.
- Remember that `src/main.ts` now passes `facesPromise` into `createScene`: do not add code before `Promise.all([facesPromise, createScene(...)])` that reads `rendered` synchronously.
- Further payload reduction (compressing the remaining 17 MB of 2K wood/plaster JPEGs and lazy-loading `dayEnv`) is deliberately deferred so this plan stays low-risk with zero visual-quality tradeoffs.
