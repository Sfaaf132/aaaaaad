# Plan 005: Fix stale click-turn timer, fold-slider arrow hijack, modal/help accessibility, and AudioContext suspension

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat fd01684..HEAD -- src/scene/createScene.ts src/main.ts src/audio/paperSound.ts`
> If `src/scene/createScene.ts` or `src/main.ts` changed (e.g., via Plans 003–004), verify the excerpts below still match the live interaction/keydown/reader/audio blocks before proceeding; on a mismatch in those blocks, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: `plans/001-establish-vitest-verification-baseline.md`
- **Category**: bug
- **Planned at**: commit `fd01684`, 2026-12-02

## Why this matters

Five small but user-visible interaction defects exist across pointer input, keyboard navigation, accessibility, and audio:
1. In `src/scene/createScene.ts:441-468`, single-clicking a page edge schedules a 230 ms `clickTimer` to call `goTo(...)`, but starting/finishing a drag or switching to `'fold'` view never cancels that timer — fast click-then-drag produces an unwanted extra page turn, and switching to `'fold'` while holding a press can leave `rig.controls.enabled = false`.
2. In `src/main.ts:319-358`, the global `keydown` handler maps `ArrowLeft`/`ArrowRight` directly to `api.prev()`/`api.next()` without checking whether `e.target` is an interactive form control (`#fold-range` `<input type="range">` at `index.html:81`) or whether the current view is `'fold'`, causing keyboard adjustment of the folding slider to silently flip the hidden 3D book and play page sounds.
3. Pressing `Escape` (`src/main.ts:321-325`) hides `#help` without resetting `#btn-help`'s `aria-expanded="false"`.
4. `#reader` declares `role="dialog" aria-modal="true"` (`index.html:85`), yet `openReader()` (`src/main.ts:304-309`) never moves focus into the dialog on open or restores focus to the trigger button on close.
5. `PaperSound.setEnabled(false)` (`src/audio/paperSound.ts:28-34`) leaves `AudioContext` running indefinitely instead of suspending it.

## Current state

- `src/scene/createScene.ts:329-493` — navigation (`goTo`), pointer drag/click state machine (`press`, `lastClick`, `clickTimer`, `pointerdown`, `pointermove`, `release`), and view switching (`setView`).
- `src/main.ts:167-178, 304-358` — `#help` popover toggle, `openReader`, and global `window` `keydown` shortcuts.
- `src/audio/paperSound.ts:1-66` — synthesized paper-rustle Web Audio controller.
- `index.html:45-56, 79-85` — `#btn-help`, `#help`, `#fold-range` (`<input type="range">`), `#reader` (`role="dialog" aria-modal="true"`), `#btn-reader-close`.

Current excerpts:

```ts
// src/scene/createScene.ts:329-336, 390-400, 431-469, 480-493
  const goTo = (n: number, animate = true): void => {
    const target = Math.max(0, Math.min(4, n));
    if (animate && target === book.spreadIndex) return;
    if (animate) sound.rustle(1);
    book.setSpread(target, animate);
    rig.setSpread(target);
    cb.onSpreadChange?.(target);
  };
...
      if (press && !press.dragging && moved > 7) {
        const lx = pointerLocalX(e);
        if (lx !== null && Math.abs(e.clientX - press.x) > Math.abs(e.clientY - press.y) * 0.6) {
          press.dragging = true;
          ...
          book.beginDrag(press.leaf);
          sound.rustle(0.8);
          press.lastT = performance.now();
        }
      }
...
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
...
  const setView = (mode: ViewMode, instant = false): void => {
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
```

```ts
// src/main.ts:167-178, 304-311, 319-358
  const helpBtn = $<HTMLButtonElement>('btn-help');
  const help = $('help');
  helpBtn.addEventListener('click', () => {
    help.hidden = !help.hidden;
    helpBtn.setAttribute('aria-expanded', String(!help.hidden));
  });
  document.addEventListener('pointerdown', (e) => {
    if (!help.hidden && !help.contains(e.target as Node) && e.target !== helpBtn) {
      help.hidden = true;
      helpBtn.setAttribute('aria-expanded', 'false');
    }
  });
...
  const openReader = (open: boolean): void => {
    if (open) buildReader();
    reader.hidden = !open;
    if (open) pagesHost.scrollTop = 0;
    api.setPaused(open);
  };
...
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') {
      if (!reader.hidden) openReader(false);
      help.hidden = true;
      return;
    }
    if (!reader.hidden) return;
    switch (e.key) {
      case 'ArrowRight':
        api.next();
        break;
      case 'ArrowLeft':
        api.prev();
        break;
      ...
    }
    hideHint();
  });
```

```ts
// src/audio/paperSound.ts:28-34
  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) {
      this.ensure();
      this.rustle(0.6);
    }
  }
```

Repo conventions:
- Strict TypeScript (`strict: true`), 2-space indent, explicit return types on exported functions.
- Pure helper modules under `src/ui/` keep DOM/state rules trivially unit-testable under Vitest + `happy-dom` without instantiating Three.js `WebGLRenderer`.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Typecheck | `npx tsc --noEmit` | exit 0 |
| Targeted tests | `npx vitest run src/ui/keyboardGuards.test.ts src/audio/paperSound.test.ts` | exit 0, all pass |
| Full test suite | `npm test` | exit 0, all pass |
| Build | `npm run build` | exit 0 |

## Scope

**In scope** (the only files you should modify or create):
- `src/scene/createScene.ts`
- `src/main.ts`
- `src/audio/paperSound.ts`
- `src/ui/keyboardGuards.ts` (create)
- `src/ui/keyboardGuards.test.ts` (create)
- `src/audio/paperSound.test.ts` (create)
- `plans/README.md` (status row update only)

**Out of scope** (do NOT touch, even though they look related):
- `src/textures/*` or `public/*`.
- `src/scene/CameraRig.ts`, `src/scene/FanzineBook.ts`, `src/scene/FoldableZine.ts`, `src/scene/postProcessing.ts`.
- `index.html` or `src/style.css` (do not alter markup or styles in this plan).
- WebGL context-loss handling or `SceneApi.dispose()` — separate plan.

## Git workflow

- Branch: `advisor/005-fix-input-keyboard-a11y-and-audio-bugs`
- Commit logically (one commit for `createScene.ts`, one for `keyboardGuards.ts` + `main.ts`, one for `paperSound.ts` — or one consolidated commit).
- Do NOT push or open a PR unless instructed.

## Steps

### Step 1: Cancel stale `clickTimer` and cleanly abort active press on view changes in `src/scene/createScene.ts`

In `src/scene/createScene.ts`:
1. Right after `let clickTimer: number | undefined;` (line 351), add:
   ```ts
   const cancelPendingClick = (): void => {
     if (clickTimer !== undefined) {
       window.clearTimeout(clickTimer);
       clickTimer = undefined;
     }
   };
   ```
2. Call `cancelPendingClick();` at the start of `goTo(...)` (line 329).
3. Inside `pointermove` when initiating a drag (`press.dragging = true;` at line 392), call `cancelPendingClick(); lastClick.t = 0;`.
4. Inside `release` (`:441-446`) when `p.dragging` is true, call `cancelPendingClick(); lastClick.t = 0;` before `book.endDrag(p.leaf);`.
5. Inside the `clickTimer` callback (`:464-467`), set `clickTimer = undefined;` and guard against fold/moving state:
   ```ts
   cancelPendingClick();
   clickTimer = window.setTimeout(() => {
     clickTimer = undefined;
     if (rig.mode === 'fold' || book.isMoving) return;
     if (side > 0) goTo(book.spreadIndex + 1);
     else goTo(book.spreadIndex - 1);
   }, 230);
   ```
6. Inside `setView` (`:481-493`):
   - Always call `cancelPendingClick();`.
   - If `press` is non-null when switching to `'fold'` (or any mode where `press` shouldn't persist), cleanly abort it:
     ```ts
     if (press && mode === 'fold') {
       const p = press;
       press = null;
       rig.controls.enabled = true;
       try {
         dom.releasePointerCapture(p.id);
       } catch {
         /* noop */
       }
       if (p.dragging) {
         book.endDrag(p.leaf);
         rig.setSpread(book.spreadIndex);
         cb.onSpreadChange?.(book.spreadIndex);
       }
     }
     ```

**Verify**: `npx tsc --noEmit && npm test` → exits 0.

### Step 2: Create `src/ui/keyboardGuards.ts` and wire keyboard/help/modal fixes in `src/main.ts`

1. Create `src/ui/keyboardGuards.ts`:

```ts
import type { ViewMode } from '../scene/CameraRig';

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: unknown; isContentEditable?: unknown };
  if (el.isContentEditable === true) return true;
  if (typeof el.tagName !== 'string') return false;
  const tag = el.tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function shouldIgnoreGlobalShortcut(
  target: EventTarget | null,
  key: string,
  viewMode: ViewMode,
): boolean {
  if (key === 'Escape') return false;
  if (isEditableTarget(target)) return true;
  if (viewMode === 'fold' && (key === 'ArrowLeft' || key === 'ArrowRight')) return true;
  return false;
}
```

2. In `src/main.ts`:
   - Import `{ shouldIgnoreGlobalShortcut } from './ui/keyboardGuards';`.
   - Replace the three separate `help.hidden = ...` mutations (`helpBtn` click at `:169-172`, outside `pointerdown` at `:173-178`, and `Escape` at `:323`) with a single helper:
     ```ts
     const setHelpOpen = (open: boolean): void => {
       help.hidden = !open;
       helpBtn.setAttribute('aria-expanded', String(open));
     };
     ```
     and call `setHelpOpen(help.hidden)` on click, `setHelpOpen(false)` on outside pointerdown, and `setHelpOpen(false)` on `Escape`.
   - In `openReader(open)` (`:304-309`), add focus handoff and restoration:
     ```ts
     const readerBtn = $<HTMLButtonElement>('btn-reader');
     const readerCloseBtn = $<HTMLButtonElement>('btn-reader-close');
     let lastFocusBeforeReader: HTMLElement | null = null;

     const openReader = (open: boolean): void => {
       if (open) {
         if (reader.hidden) {
           lastFocusBeforeReader = document.activeElement instanceof HTMLElement ? document.activeElement : null;
         }
         void buildReader();
       }
       reader.hidden = !open;
       if (open) {
         pagesHost.scrollTop = 0;
         readerCloseBtn.focus();
       } else {
         const returnTarget = lastFocusBeforeReader && lastFocusBeforeReader.isConnected ? lastFocusBeforeReader : readerBtn;
         lastFocusBeforeReader = null;
         returnTarget.focus();
       }
       api.setPaused(open);
     };
     ```
     (Reuse `readerBtn` and `readerCloseBtn` on lines 310–311 instead of calling `$('btn-reader')` / `$('btn-reader-close')` twice.)
   - In the `window.addEventListener('keydown', ...)` handler (`:319-358`):
     - Keep `if (e.metaKey || e.ctrlKey || e.altKey) return;`.
     - Keep `Escape` handling (`if (!reader.hidden) openReader(false); setHelpOpen(false); return;`).
     - Keep `if (!reader.hidden) return;`.
     - Add immediately before `switch (e.key)`:
       ```ts
       if (shouldIgnoreGlobalShortcut(e.target, e.key, api.rig.mode)) return;
       ```

**Verify**: `npx tsc --noEmit` → exits 0.

### Step 3: Suspend `AudioContext` when sound is disabled in `src/audio/paperSound.ts`

In `src/audio/paperSound.ts:28-34`, update `setEnabled(on: boolean)`:

```ts
  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) {
      this.ensure();
      this.rustle(0.6);
    } else if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend();
    }
  }
```

**Verify**: `npx tsc --noEmit` → exits 0.

### Step 4: Add unit tests for keyboard guards and `PaperSound`

1. Create `src/ui/keyboardGuards.test.ts` (with `// @vitest-environment happy-dom`):
   - `shouldIgnoreGlobalShortcut` returns `true` for `ArrowLeft`/`ArrowRight`/`'1'`/`'r'` when target is `<input type="range">`, `<textarea>`, `<select>`, or a `<div contenteditable="true">` (with `isContentEditable` mocked/set).
   - `shouldIgnoreGlobalShortcut` returns `false` for `'Escape'` even when target is an `<input>`.
   - `shouldIgnoreGlobalShortcut` returns `true` for `'ArrowLeft'` and `'ArrowRight'` when `viewMode === 'fold'` and target is `document.body`.
   - `shouldIgnoreGlobalShortcut` returns `false` for `'1'`..`'4'`, `'l'`, `'r'` in `'fold'` mode (on `document.body`) and returns `false` for `'ArrowLeft'`/`'ArrowRight'` in `'desk'`, `'read'`, `'inspect'` modes.
2. Create `src/audio/paperSound.test.ts` (with `// @vitest-environment happy-dom`):
   - Stub `window.AudioContext` with a fake class tracking `state` (`'running'` / `'suspended'`), `suspend: vi.fn()`, `resume: vi.fn()`, `sampleRate: 44100`, `currentTime: 0`, `destination: {}`, `createBuffer`, `createBufferSource`, `createBiquadFilter`, `createGain`.
   - Test that `sound.rustle()` does NOT instantiate `AudioContext` when `enabled === false`.
   - Test that `sound.setEnabled(true)` instantiates `AudioContext` and plays a rustle.
   - Test that `sound.setEnabled(false)` calls `ctx.suspend()` when `ctx.state === 'running'`.
   - Test that calling `sound.setEnabled(true)` again when `ctx.state === 'suspended'` calls `ctx.resume()`.
   - Restore global `AudioContext` in `afterEach`.

**Verify**: `npm test && npx tsc --noEmit && npm run build` → all tests pass, `tsc` exits 0, `vite build` exits 0.

## Test plan

- `src/ui/keyboardGuards.test.ts` — editable-element blocking, `Escape` pass-through, `fold`-mode arrow-key blocking, non-fold arrow-key pass-through.
- `src/audio/paperSound.test.ts` — lazy AudioContext creation, `suspend()` on disable, `resume()` on re-enable, no-op `rustle()` when disabled.
- All previous test suites continue passing.
- Verification: `npm test` → exits 0 with all suites passing.

## Done criteria

Machine-checkable. ALL must hold:

- [ ] `npx tsc --noEmit` exits 0
- [ ] `npm test` exits 0, including `src/ui/keyboardGuards.test.ts` and `src/audio/paperSound.test.ts`
- [ ] `npm run build` exits 0
- [ ] `grep -rn "help\.hidden =" src/main.ts` returns exactly 1 match (inside `setHelpOpen`)
- [ ] `grep -rn "cancelPendingClick" src/scene/createScene.ts` returns ≥5 matches (definition + `goTo`, drag start, drag release, `setView`, click scheduling)
- [ ] `grep -rn "ctx\.suspend" src/audio/paperSound.ts` returns 1 match
- [ ] No files outside the in-scope list are modified (`git status --short`)
- [ ] `plans/README.md` status row updated to `DONE`

## STOP conditions

Stop and report back (do not improvise) if:

- `src/scene/createScene.ts` pointer handling or `src/main.ts` keydown/reader code drifted from the excerpts above.
- `npm test` does not exist yet (Plan 001 not completed).
- Any test fails twice after a reasonable fix attempt.

## Maintenance notes

- If future plans extract `createScene`'s pointer state machine into its own module (`src/scene/input.ts`), preserve `cancelPendingClick()` across drag start, drag release, `goTo`, and view switches so the click-vs-drag race cannot regress.
- `openReader` now moves focus to `#btn-reader-close` and restores it on close; full keyboard Tab-trapping inside `#reader` is intentionally kept simple here and can be expanded if a dedicated accessibility pass is prioritized later.
