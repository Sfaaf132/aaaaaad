# Plan 004: Replace synchronous full-res PNG `toDataURL` freeze with async Blob URLs and decode-safe printing

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat fd01684..HEAD -- src/main.ts`
> If `src/main.ts` changed (e.g., via Plan 003), compare lines 180–318 (`buildReader`, `buildSheet`, `openReader`, `btn-print`) against the "Current state" excerpts below before proceeding; on a mismatch in those blocks, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: `plans/001-establish-vitest-verification-baseline.md`
- **Category**: perf
- **Planned at**: commit `fd01684`, 2026-12-02

## Why this matters

The first time a user clicks **Modo Lectura / Imprimir**, `buildReader()` (`src/main.ts:198`) calls `canvas.toDataURL('image/png')` synchronously in a tight loop across all eight `1536×2172` canvases (~26.7 megapixels), freezing the main thread for seconds and pinning tens of megabytes of base64 strings in DOM attributes. Switching to **Hoja Plegable (1 Hoja)** repeats this synchronously on a `3072×2172` canvas (`src/main.ts:287`). In addition, clicking **Imprimir / Guardar PDF** (`src/main.ts:312-315`) waits a hardcoded `setTimeout(..., 60)` while the images have `decoding = 'async'` (`:197`), risking blank or half-decoded pages in the browser print preview on slower hardware.

Replacing synchronous `toDataURL` with off-thread `canvas.toBlob` + `URL.createObjectURL` (with proper `pagehide` revocation and idempotent promise guards) eliminates the UI freeze and guarantees every image is decoded before `window.print()` runs.

## Current state

- `src/main.ts:181-317` — owns `#reader` modal lazy DOM construction (`buildReader`, `buildSheet`), view mode toggling (`setMode`), modal visibility (`openReader`), and printing (`btn-print` click + `beforeprint`).

Current excerpts:

```ts
// src/main.ts:188-224
  const buildReader = (): void => {
    if (pagesBuilt) return;
    pagesBuilt = true;
    faces.forEach((canvas, i) => {
      const fig = document.createElement('figure');
      fig.className = 'reader-page';
      fig.id = `cara-${i + 1}`;
      const img = document.createElement('img');
      img.alt = `Cara ${i + 1}: ${FACE_NAMES[i]}`;
      img.decoding = 'async';
      img.src = canvas.toDataURL('image/png');
      const cap = document.createElement('figcaption');
      cap.textContent = `CARA ${String(i + 1).padStart(2, '0')} · ${FACE_NAMES[i].toUpperCase()}`;
      fig.append(img, cap);
      pagesHost.appendChild(fig);
      figures.push(fig);
      const tab = document.createElement('button');
      ...
    });
    ...
    tabs[0].classList.add('active');
  };
```

```ts
// src/main.ts:226-316
  const sheetHost = $('reader-sheet');
  const modeFaces = $('mode-faces');
  const modeSheet = $('mode-sheet');
  let sheetBuilt = false;
  const buildSheet = (): void => {
    if (sheetBuilt) return;
    sheetBuilt = true;
    ...
    const fig = document.createElement('figure');
    fig.className = 'reader-page reader-sheet';
    const img = document.createElement('img');
    img.alt = 'Hoja plegable de 8 caras (1 pliego)';
    img.src = cv.toDataURL('image/png');
    fig.append(img);
    sheetHost.appendChild(fig);
  };
  const setMode = (sheet: boolean): void => {
    if (sheet) buildSheet();
    sheetHost.hidden = !sheet;
    pagesHost.hidden = sheet;
    tabsHost.hidden = sheet;
    reader.dataset.mode = sheet ? 'sheet' : 'faces';
    modeSheet.classList.toggle('active', sheet);
    modeFaces.classList.toggle('active', !sheet);
  };
  ...
  const openReader = (open: boolean): void => {
    if (open) buildReader();
    reader.hidden = !open;
    if (open) pagesHost.scrollTop = 0;
    api.setPaused(open);
  };
  $('btn-reader').addEventListener('click', () => openReader(reader.hidden));
  $('btn-reader-close').addEventListener('click', () => openReader(false));
  $('btn-print').addEventListener('click', () => {
    buildReader();
    window.setTimeout(() => window.print(), 60);
  });
  window.addEventListener('beforeprint', buildReader);
```

Repo conventions:
- Strict TypeScript (`strict: true`), 2-space indent, explicit return types on exported functions.
- Tests use Vitest (`import { describe, expect, it, vi } from 'vitest'`) with `// @vitest-environment happy-dom` for DOM APIs.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Typecheck | `npx tsc --noEmit` | exit 0 |
| Targeted tests | `npx vitest run src/ui/canvasExport.test.ts` | exit 0, all pass |
| Full test suite | `npm test` | exit 0, all pass |
| Build | `npm run build` | exit 0 |

## Scope

**In scope** (the only files you should modify or create):
- `src/ui/canvasExport.ts` (create)
- `src/ui/canvasExport.test.ts` (create)
- `src/main.ts`
- `plans/README.md` (status row update only)

**Out of scope** (do NOT touch, even though they look related):
- `src/style.css` print rules (`@media print`, `@page sheet`) — do not alter CSS print sizing.
- `src/main.ts` keyboard shortcuts, `helpBtn`, or `openReader` focus management — handled in Plan 005.
- `src/main.ts` boot sequence (`renderAllFaces` / `createScene`) — handled in Plan 003.
- Adding a direct "Download PNG" button — tracked separately as a direction option.

## Git workflow

- Branch: `advisor/004-async-reader-image-export-and-safe-print`
- One commit for the new helper + tests, one commit for wiring `src/main.ts` (or a single clean commit).
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Create `src/ui/canvasExport.ts`

Create `src/ui/canvasExport.ts` containing three small, focused, unit-testable utilities:

```ts
export function canvasToObjectUrl(canvas: HTMLCanvasElement, type = 'image/png'): Promise<string> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(URL.createObjectURL(blob));
          return;
        }
        resolve(canvas.toDataURL(type));
      }, type);
      return;
    }
    resolve(canvas.toDataURL(type));
  });
}

export async function waitForImageReady(img: HTMLImageElement): Promise<void> {
  if (typeof img.decode === 'function') {
    try {
      await img.decode();
      return;
    } catch {
      // Fall through to complete check so a decode rejection never deadlocks printing.
    }
  }
  if (img.complete) return;
  await new Promise<void>((resolve) => {
    const done = (): void => {
      img.removeEventListener('load', done);
      img.removeEventListener('error', done);
      resolve();
    };
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  });
}

export function revokeObjectUrls(urls: string[]): void {
  for (const u of urls) {
    if (u.startsWith('blob:')) URL.revokeObjectURL(u);
  }
  urls.length = 0;
}
```

**Verify**: `npx tsc --noEmit` → exits 0.

### Step 2: Update `buildReader`, `buildSheet`, and `#btn-print` in `src/main.ts`

In `src/main.ts`:
1. Import `{ canvasToObjectUrl, revokeObjectUrls, waitForImageReady } from './ui/canvasExport';`.
2. Track allocated object URLs in `const objectUrls: string[] = [];` and register `window.addEventListener('pagehide', () => revokeObjectUrls(objectUrls));`.
3. Change `buildReader` to return a memoized `Promise<HTMLImageElement[]>` (using `let readerPromise: Promise<HTMLImageElement[]> | null = null;` instead of `let pagesBuilt = false;`):
   - Synchronously create the `<figure>`, `<img>`, `<figcaption>`, and `<button class="reader-tab">` elements and append them to `pagesHost`/`tabsHost` immediately so the reader layout and tabs appear instantaneously without blocking the UI thread.
   - Start async `canvasToObjectUrl(canvas, 'image/png')` for each face (assigning `img.src = url` and pushing `url` into `objectUrls` as each blob resolves) and return `Promise.all(...)` resolving to the `HTMLImageElement[]`.
4. Change `buildSheet` to return a memoized `Promise<HTMLImageElement[]>` (using `let sheetPromise: Promise<HTMLImageElement[]> | null = null;` instead of `let sheetBuilt = false;`):
   - Create the imposed 4×2 canvas and append `<figure><img ...></figure>` immediately.
   - Populate `img.src` via `await canvasToObjectUrl(cv, 'image/png')`, push into `objectUrls`, and return `[img]`.
5. Update `setMode(sheet)`: call `if (sheet) void buildSheet();`.
6. Update `openReader(open)`: call `if (open) void buildReader();` (preserving exact synchronous `reader.hidden` toggle and `api.setPaused(open)`).
7. Update `$('btn-print')` click listener to an async handler that disables `#btn-print` briefly while preparing, awaits the active mode's builder (`reader.dataset.mode === 'sheet' ? buildSheet() : buildReader()`), awaits `Promise.all(imgs.map(waitForImageReady))`, re-enables `#btn-print` in `finally`, and calls `window.print()` — removing `window.setTimeout(() => window.print(), 60);`.
8. Keep `window.addEventListener('beforeprint', () => { void buildReader(); });` for keyboard `Cmd+P` / `Ctrl+P` invocation (when the reader was not previously opened, browsers fire `beforeprint` synchronously; if already opened, the blob URLs are already decoded).

**Verify**: `npx tsc --noEmit && grep -rn "toDataURL" src/main.ts` → `tsc` exits 0 and `grep` returns 0 matches in `src/main.ts`.

### Step 3: Write unit tests in `src/ui/canvasExport.test.ts`

Create `src/ui/canvasExport.test.ts` (with `// @vitest-environment happy-dom`). Cover:
1. `canvasToObjectUrl` happy path: mock `canvas.toBlob` invoking callback with `new Blob(['png'], { type: 'image/png' })` and spy on `URL.createObjectURL` -> returns `'blob:...'` URL and NEVER calls `canvas.toDataURL`.
2. `canvasToObjectUrl` null-blob fallback: when `canvas.toBlob` passes `null`, falls back to `canvas.toDataURL('image/png')`.
3. `canvasToObjectUrl` missing-`toBlob` fallback: when `toBlob` is undefined, falls back to `canvas.toDataURL`.
4. `waitForImageReady`:
   - calls and awaits `img.decode()` when available;
   - resolves cleanly (does not throw/hang) when `img.decode()` rejects and `img.complete === true`;
   - falls back to `'load'` / `'error'` event when `img.decode` is unavailable and `img.complete === false`.
5. `revokeObjectUrls`: calls `URL.revokeObjectURL` ONLY for `'blob:'` URLs, ignores `'data:'` URLs, and empties the array.

**Verify**: `npm test && npx tsc --noEmit && npm run build` → all tests pass, `tsc` exits 0, `vite build` exits 0.

## Test plan

- `src/ui/canvasExport.test.ts` — 5 unit tests covering `toBlob` async path, null/missing fallbacks, `img.decode()` happy + rejection paths, `load`/`error` event fallback, and `blob:` revocation filtering.
- All Plan 001 suites continue passing.
- Verification: `npm test` → exits 0 with all suites passing.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `npx tsc --noEmit` exits 0
- [ ] `npm test` exits 0, including `src/ui/canvasExport.test.ts`
- [ ] `npm run build` exits 0
- [ ] `grep -rn "toDataURL" src/main.ts` returns 0 matches
- [ ] `grep -rn "window\.print" src/main.ts` has no `setTimeout(..., 60)` wrapper around it
- [ ] `git status --short` shows only in-scope files modified
- [ ] `plans/README.md` status row updated to `DONE`

## STOP conditions

Stop and report back (do not improvise) if:

- `buildReader` or `buildSheet` in `src/main.ts` has drifted from the excerpts above.
- `npm test` does not exist yet (Plan 001 not completed).
- `URL.createObjectURL` / `URL.revokeObjectURL` behaves unexpectedly in `happy-dom` and cannot be spied cleanly after two attempts — stop and report.

## Maintenance notes

- If a future feature allows re-rendering the 8 fanzine faces dynamically at runtime, remember to reset `readerPromise = null` / `sheetPromise = null`, clear `#reader-pages` / `#reader-sheet`, and call `revokeObjectUrls(objectUrls)` so old blob URLs are not leaked.
- Note that `Cmd+P` / `Ctrl+P` while `#reader` has never been opened triggers a synchronous browser `beforeprint` event; browsers cannot await promises inside `beforeprint`. The primary print path (**Modo Lectura / Imprimir → Imprimir / Guardar PDF**) is now 100% decode-safe.
