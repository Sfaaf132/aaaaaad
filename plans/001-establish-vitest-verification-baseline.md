# Plan 001: Establish Vitest verification baseline and characterization tests

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat fd01684..HEAD -- package.json tsconfig.json src/scene/FanzineBook.ts src/scene/FoldableZine.ts src/textures/zineIllustrations.ts`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: none
- **Category**: tests
- **Planned at**: commit `fd01684`, 2026-12-02

## Why this matters

This repository currently has zero automated tests and no test runner; `npm run build` (`tsc --noEmit && vite build`) only verifies compilation. Meanwhile, the highest-churn files in git history (`src/scene/FanzineBook.ts`, `src/scene/FoldableZine.ts`, `src/scene/createScene.ts`, and `src/textures/renderPageCanvas.ts`) contain non-trivial spring/drag physics, 3D rigid-fold geometry transforms, and Canvas text-wrapping/auto-fit algorithms. Adding a fast, deterministic Vitest suite with characterization tests creates a one-command verification gate (`npm test`) that protects subsequent bug fixes and refactors (Plans 002–005 and future modularization) from silent regressions.

## Current state

- `package.json` — defines `dev`, `build`, and `preview` scripts; uses Vite `^6.0.0` (resolved `6.4.6`), TypeScript `^5.7.0` (resolved `5.9.3`), and Three.js `^0.170.0` (`0.170.0`). No test script or test dependencies exist.
- `tsconfig.json` — TypeScript `strict: true`, `include: ["src"]`, `types: ["vite/client"]`, `noEmit: true`. Putting `*.test.ts` inside `src/` means `npx tsc --noEmit` automatically typechecks tests as long as tests explicitly import `{ describe, expect, it, vi }` from `'vitest'`.
- `src/scene/FanzineBook.ts` — 4-leaf bound booklet class (`LEAVES = 4`, `PAGE_W = 2.1`, `PAGE_H = 2.97`). Constructs pure Three.js `Group`/`Mesh`/`BufferGeometry` objects with zero WebGL context required, exposing `setSpread`, `topRightLeaf`, `topLeftLeaf`, `beginDrag`, `dragTo`, `endDrag`, `setInspect`, `snapInspect`, `update(dt)`, `isMoving`, `spreadIndex`, and `innerStaples.visible`.
- `src/scene/FoldableZine.ts` — 8-panel single-sheet origami-fold animation (`FOLD_STEPS`, `setProgress(p)`, `stepLabel()`, `value`). Pure Three.js scene graph, zero WebGL context required.
- `src/textures/zineIllustrations.ts` — pure text/PRNG utilities (`makeRng`, `wrapLines`, `measureWrapped`, `fitText`) operating on a `CanvasRenderingContext2D` interface (`Ctx`).

Current excerpts:

```json
// package.json:6-18
  "scripts": {
    "dev": "vite --host 127.0.0.1 --port 5193",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview --host 127.0.0.1 --port 5193"
  },
  "dependencies": {
    "three": "^0.170.0"
  },
  "devDependencies": {
    "@types/three": "^0.170.0",
    "typescript": "^5.7.0",
    "vite": "^6.0.0"
  }
```

```json
// tsconfig.json:1-16
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "strict": true,
    "noUnusedLocals": false,
    "skipLibCheck": true,
    "isolatedModules": true,
    "resolveJsonModule": true,
    "types": ["vite/client"],
    "noEmit": true
  },
  "include": ["src"]
}
```

```ts
// src/scene/FanzineBook.ts:341-347, 455-468
    const t0 = this.leaves[0].state.turn;
    const t3 = this.leaves[LEAVES - 1].state.turn;
    this.staples.rotation.z = -(Math.PI / 2) * (1 - t0) + (Math.PI / 2) * t3;
    const t1 = this.leaves[1].state.turn;
    const t2 = this.leaves[2].state.turn;
    this.innerStaples.visible = t1 > 0.72 && t2 < 0.28;
...
  endDrag(leaf: number): void {
    const st = this.leaves[leaf].state;
    st.dragging = false;
    const v = st.vel;
    const go = v > 0.9 ? 1 : v < -0.9 ? 0 : st.turn > 0.5 ? 1 : 0;
    st.target = go;
    st.delay = 0;
    this.spread = go === 1 ? leaf + 1 : leaf;
    this.leaves.forEach((L, i) => {
      if (i !== leaf) {
        L.state.target = i < this.spread ? 1 : 0;
      }
    });
  }
```

```ts
// src/scene/FoldableZine.ts:8-13, 102-105
export const FOLD_STEPS = [
  { until: 0.06, label: 'Hoja abierta · 8 caras en 1 pliego' },
  { until: 0.34, label: '1. Doblez horizontal a la mitad' },
  { until: 0.7201, label: '2. Apertura en cruz (corte central)' },
  { until: 1.01, label: '3. Fanzine cerrado' },
];
...
  stepLabel(): string {
    for (const s of FOLD_STEPS) if (this.progress < s.until) return s.label;
    return FOLD_STEPS[FOLD_STEPS.length - 1].label;
  }
```

```ts
// src/textures/zineIllustrations.ts:30-44, 87-100
export function wrapLines(ctx: Ctx, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width <= maxW || !line) line = test;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}
```

Repo conventions:
- TypeScript strict mode (`strict: true`), ESM imports with extensionless `.ts` paths (e.g. `import { FanzineBook } from './FanzineBook';` — see `src/scene/createScene.ts:4-9`).
- 2-space indentation, single quotes, trailing semicolons, explicit return types on exported functions.
- Always import test APIs explicitly (`import { describe, expect, it, vi } from 'vitest';`) rather than relying on Vitest globals so `npx tsc --noEmit` works without editing `tsconfig.json`.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Typecheck | `npx tsc --noEmit` | exit 0, no output |
| Install dev deps | `npm install -D vitest@4.1.12 happy-dom@21.0.4` | exit 0, lockfile updated cleanly |
| Run tests (after Step 2) | `npm test` | exit 0, all test files pass |
| Production build | `npm run build` | exit 0, `dist/` built cleanly |

## Scope

**In scope** (the only files you should create or modify):
- `package.json`
- `package-lock.json`
- `vitest.config.ts` (create)
- `src/scene/FanzineBook.test.ts` (create)
- `src/scene/FoldableZine.test.ts` (create)
- `src/textures/zineIllustrations.test.ts` (create)
- `plans/README.md` (status row update only)

**Out of scope** (do NOT touch, even though they look related):
- Any existing production source file under `src/` (`FanzineBook.ts`, `FoldableZine.ts`, `zineIllustrations.ts`, `createScene.ts`, `main.ts`, etc.) — this plan adds characterization tests for current behavior only; do NOT change production logic.
- `vite.config.ts` — keep Vite build config isolated from test config by using `vitest.config.ts`.
- `tsconfig.json` — keep compiler settings untouched; import from `'vitest'` explicitly in test files.
- Installing Playwright or browser automation dependencies — that is a separate effort.

## Git workflow

- Branch: `advisor/001-establish-vitest-verification-baseline`
- Commit style in this repo is concise Spanish or clear imperative single-line commits (examples from `git log`: `Post-procesado fílmico, chiaroscuro, libro físico con cantos reales y rediseño editorial full-bleed`, `Crear fanzine interactivo 3D sobre Maus: El sobreviviente`). One commit per logical step or one clean commit for the plan is fine.
- Do NOT push or open a PR unless explicitly instructed.

## Steps

### Step 1: Install pinned Vitest and happy-dom devDependencies and add `npm test` scripts

Run `npm install -D vitest@4.1.12 happy-dom@21.0.4` (both versions are compatible with Vite 6.4.6 and Node 26 and were published >40 days before planning). Then add `"test": "vitest run"` and `"test:watch": "vitest"` to `package.json`'s `"scripts"` object:

```json
  "scripts": {
    "dev": "vite --host 127.0.0.1 --port 5193",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview --host 127.0.0.1 --port 5193",
    "test": "vitest run",
    "test:watch": "vitest"
  },
```

**Verify**: `npx vitest --version && npx tsc --noEmit` → prints `vitest/4.1.12 ...` and exits 0 with no TypeScript errors.

### Step 2: Create `vitest.config.ts`

Create `vitest.config.ts` at the repo root so Vitest runs in `node` environment by default (fast for pure Three.js/math tests) while allowing DOM tests in future plans to opt in via `// @vitest-environment happy-dom`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
```

**Verify**: `npx tsc --noEmit` → exits 0.

### Step 3: Add characterization tests for `src/textures/zineIllustrations.ts`

Create `src/textures/zineIllustrations.test.ts` with a lightweight stub `CanvasRenderingContext2D` (where `measureText(s)` returns `{ width: s.length * fontSizePx * 0.6 }` parsed from `ctx.font` so `fitText` scaling actually reflects font size changes!). Cover:
1. `makeRng(seed)`: produces identical deterministic sequences for the same seed, differs for distinct seeds, and all 1,000 samples fall within `[0, 1)`.
2. `wrapLines(ctx, text, maxW)`:
   - collapses repeated spaces/newlines and wraps into expected line breaks;
   - never loops infinitely or drops a single word wider than `maxW` (places it on its own line);
   - returns `[]` for empty or whitespace-only input.
3. `measureWrapped(ctx, text, maxW, lineH)`: equals `wrapLines(...).length * lineH`.
4. `fitText(ctx, text, x, y, w, h, opts)`:
   - keeps `maxSize` when text already fits inside `h`;
   - shrinks font size step-by-step until `measureWrapped(...) <= h` (down to `minSize`);
   - records drawn lines via spy on `fillText` and returns `endY <= y + h + 0.5`.
5. `drawWrappedText` with `maxY`: stops drawing lines once `cy + lineH > maxY + 0.5` and emits `console.warn` (mock `vi.spyOn(console, 'warn').mockImplementation(() => {})` and assert it was called).

**Verify**: `npx vitest run src/textures/zineIllustrations.test.ts` → exits 0 with all tests passing.

### Step 4: Add characterization tests for `src/scene/FanzineBook.ts`

Create `src/scene/FanzineBook.test.ts`. Build a helper `makeMaterials()` returning `Array.from({ length: 8 }, () => new THREE.MeshStandardMaterial())` (no WebGL context needed). Cover:
1. Initial state (`spreadIndex === 0`): `topRightLeaf()` is `0`, `topLeftLeaf()` is `-1`, `meshes.length === 8` (`4 leaves × 2 sides`), `innerStaples.visible === false`.
2. `setSpread(n, false)` across all valid spreads `0..4` and out-of-bounds clamping (`-3 -> 0`, `99 -> 4`):
   - `spreadIndex`, `topRightLeaf()`, `topLeftLeaf()` match expected indices (`-1` when none available);
   - `innerStaples.visible` is `true` ONLY at `spread === 2` (center spread Caras 4–5) and `false` at `0, 1, 3, 4`.
3. `setSpread(2, true)` + stepping `update(0.016)` up to 200 frames:
   - immediately after `setSpread(2, true)`, `isMoving` is `true`;
   - after stepping `update(0.016)`, `isMoving` settles to `false`, leaves `0` and `1` converge to `turnOf(i) === 1`, leaves `2` and `3` stay at `0`, and `onSettle` callback fires once.
4. Drag commit & velocity threshold rules (`beginDrag`, `dragTo`, `endDrag`):
   - slow drag past `0.5` (`turn = 0.6`, `vel ≈ 0`) commits to `spreadIndex === 1`;
   - slow drag under `0.5` (`turn = 0.35`, `vel ≈ 0`) snaps back to `spreadIndex === 0`;
   - fast forward flick before midpoint (`turn = 0.25`, `dt = 0.016` from `0.0 -> 0.25` so `vel > 0.9`) commits to `spreadIndex === 1`;
   - fast backward flick from `turn = 0.8 -> 0.6` (`vel < -0.9`) snaps back to `spreadIndex === 0`.
5. `snapInspect(true)` / `snapInspect(false)` updates `inspectLift` (`1` vs `0`) and `root.position.y` (`0.85` vs `0`).
6. `setLeafProgress(0, 0.5)` sets `turnOf(0) === 0.5` and keeps all vertex coordinates in `frontGeo`/`backGeo` finite (`Number.isFinite`).

**Verify**: `npx vitest run src/scene/FanzineBook.test.ts` → exits 0 with all tests passing.

### Step 5: Add characterization tests for `src/scene/FoldableZine.ts`

Create `src/scene/FoldableZine.test.ts`. Instantiate `new FoldableZine(makeMaterials(), new THREE.Texture())`. Cover:
1. `setProgress` clamps negative values to `0` and values `> 1` to `1` (`zine.value`).
2. `stepLabel()` matches each stage in `FOLD_STEPS` across representative progress points (`0`, `0.05`, `0.15`, `0.5`, `0.8`, `1.0`).
3. Geometry stability across all fold phases (`0, 0.17, 0.34, 0.53, 0.72, 0.85, 0.95, 1.0`): all 8 panel child groups inside `zine.root` have finite `position` (`x, y, z`) and unit-length finite `quaternion` (`Math.abs(q.length() - 1) < 1e-4`), and no NaN values appear.
4. Cut line visibility: the `THREE.Line` child (`cutLine`) is `visible === true` at `progress = 0` and `visible === false` at `progress >= 0.34`.

**Verify**: `npm test && npx tsc --noEmit && npm run build` → all 3 test files pass, `tsc --noEmit` exits 0, `npm run build` exits 0.

## Test plan

- `src/textures/zineIllustrations.test.ts` — PRNG determinism, `wrapLines` edge cases, `measureWrapped`, `fitText` shrinking, `drawWrappedText` clipping warning.
- `src/scene/FanzineBook.test.ts` — spread clamping, leaf index queries, inner-staple visibility, spring convergence, drag velocity/midpoint commit rules, inspect lift, finite vertex deformation.
- `src/scene/FoldableZine.test.ts` — progress clamping, `FOLD_STEPS` labels, finite transforms across all 3 origami phases, cut-line fade-out.
- Verification: `npm test` → exits 0 with all 3 suites and ≥15 assertions passing.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `npm test` exits 0 and runs all 3 new test files (`FanzineBook.test.ts`, `FoldableZine.test.ts`, `zineIllustrations.test.ts`)
- [ ] `npx tsc --noEmit` exits 0 with 0 errors
- [ ] `npm run build` exits 0
- [ ] `git status --short` shows NO modifications to existing source files under `src/` (only `package.json`, `package-lock.json`, `vitest.config.ts`, the 3 new `*.test.ts` files, and `plans/README.md`)
- [ ] `plans/README.md` status row for Plan 001 updated to `DONE`

## STOP conditions

Stop and report back (do not improvise) if:

- `git diff --stat fd01684..HEAD` shows changes to any in-scope file whose behavior no longer matches the excerpts above.
- `npm install -D vitest@4.1.12 happy-dom@21.0.4` fails due to registry/network unavailability or peer-dependency errors against Vite `6.4.6`.
- Instantiating `FanzineBook` or `FoldableZine` under Vitest `node` environment throws a missing-DOM error (e.g. `document is not defined`) — check why before changing `environment`.
- Any characterization test fails against the unmodified codebase after verifying the test stub itself is accurate (that indicates a mismatch between this plan's assertions and actual runtime behavior — report it rather than altering production code).

## Maintenance notes

- Plans 002, 003, 004, and 005 all depend on `npm test` (and `happy-dom` via per-file `// @vitest-environment happy-dom`) established here.
- Reviewers should check that `vitest.config.ts` stays minimal and does not duplicate `vite.config.ts` build settings.
- Browser/WebGL visual regression testing (Playwright) is explicitly deferred out of this plan so unit/characterization tests remain sub-second with zero browser binary requirement.
