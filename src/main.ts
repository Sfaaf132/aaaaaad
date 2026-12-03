import './style.css';
import { FACE_NAMES, SPREAD_LABELS } from './data/fanzineContent';
import { renderAllFaces } from './textures/renderPageCanvas';
import { createScene, LightPreset, SceneApi } from './scene/createScene';
import type { ViewMode } from './scene/CameraRig';
import { shouldIgnoreGlobalShortcut } from './ui/keyboardGuards';

declare global {
  interface Window {
    __fanzineDebug?: {
      ready: boolean;
      setSpread(n: number): void;
      setView(mode: string): void;
      setLeafProgress(leafIndex: number, progress: number): void;
      openReadingModal(open: boolean): void;
      setLight(preset: string): void;
      setCameraPose(pos: [number, number, number], target: [number, number, number]): void;
      setFoldProgress(p: number): void;
      scene?: SceneApi;
    };
  }
}

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Falta #${id}`);
  return el as T;
};

const debug: NonNullable<Window['__fanzineDebug']> = {
  ready: false,
  setSpread: () => undefined,
  setView: () => undefined,
  setLeafProgress: () => undefined,
  openReadingModal: () => undefined,
  setLight: () => undefined,
  setCameraPose: () => undefined,
  setFoldProgress: () => undefined,
};
window.__fanzineDebug = debug;

async function boot(): Promise<void> {
  const loaderFill = $('loader-fill');
  performance.mark('faces-start');
  const { faces: rendered } = await renderAllFaces((n) => {
    loaderFill.style.width = `${Math.round((n / 8) * 100)}%`;
  });

  performance.mark('faces-done');
  const faces = rendered.map((f) => f.canvas);
  const stage = $('stage');
  const hint = $('hint');
  const dotsHost = $('dots');
  const label = $('spread-label');
  const prevBtn = $<HTMLButtonElement>('btn-prev');
  const nextBtn = $<HTMLButtonElement>('btn-next');
  const segs = Array.from(document.querySelectorAll<HTMLButtonElement>('.seg-btn'));

  const dots: HTMLButtonElement[] = SPREAD_LABELS.map((text, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dot';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-label', text);
    b.title = text;
    b.addEventListener('click', () => api.goTo(i));
    dotsHost.appendChild(b);
    return b;
  });

  const syncSpread = (n: number): void => {
    label.textContent = SPREAD_LABELS[n];
    dots.forEach((d, i) => {
      d.classList.toggle('active', i === n);
      d.setAttribute('aria-selected', String(i === n));
    });
    prevBtn.disabled = n === 0;
    nextBtn.disabled = n === SPREAD_LABELS.length - 1;
  };

  const syncView = (mode: ViewMode): void => {
    const key = mode === 'focus-left' || mode === 'focus-right' ? 'read' : mode;
    segs.forEach((s) => s.classList.toggle('active', s.dataset.view === key));
    foldPill.hidden = mode !== 'fold';
    if (mode !== 'fold') stopFold();
  };

  const hideHint = (): void => hint.classList.add('gone');
  const foldPill = $('fold-pill');
  const foldRange = $<HTMLInputElement>('fold-range');
  const foldLabel = $('fold-label');
  const foldPlay = $<HTMLButtonElement>('fold-play');
  let foldTimer = 0;
  const setFold = (p: number): void => {
    api.setFoldProgress(p);
    foldRange.value = String(Math.round(p * 100));
    foldLabel.textContent = api.zine.stepLabel();
  };
  const stopFold = (): void => {
    window.cancelAnimationFrame(foldTimer);
    foldTimer = 0;
    foldPlay.textContent = 'Animar';
  };
  const playFold = (): void => {
    if (foldTimer) return stopFold();
    foldPlay.textContent = 'Pausar';
    let from = api.zine.value >= 0.995 ? 0 : api.zine.value;
    let t0 = performance.now();
    const tick = (now: number): void => {
      from += (now - t0) / 11000;
      t0 = now;
      if (from >= 1) {
        setFold(1);
        stopFold();
        return;
      }
      setFold(from);
      foldTimer = window.requestAnimationFrame(tick);
    };
    foldTimer = window.requestAnimationFrame(tick);
  };
  foldRange.addEventListener('input', () => {
    stopFold();
    setFold(Number(foldRange.value) / 100);
  });
  foldPlay.addEventListener('click', playFold);

  const api = await createScene(stage, rendered, {
    onSpreadChange: (n) => {
      syncSpread(n);
      hideHint();
    },
    onViewChange: syncView,
    onFirstInteraction: hideHint,
  });
  performance.mark('scene-done');
  syncSpread(0);
  syncView('desk');
  window.setTimeout(hideHint, 14000);

  prevBtn.addEventListener('click', () => api.prev());
  nextBtn.addEventListener('click', () => api.next());
  segs.forEach((s) =>
    s.addEventListener('click', () => {
      api.setView(s.dataset.view as ViewMode);
      hideHint();
    }),
  );

  /* ------------------------------------------------------------ tools */
  const lightBtn = $<HTMLButtonElement>('btn-light');
  const lightLabel = $('light-label');
  const setLight = (p: LightPreset, instant = false): void => {
    api.setLight(p, instant);
    lightLabel.textContent = p === 'lamp' ? 'Lámpara' : 'Luz día';
    lightBtn.setAttribute('aria-pressed', String(p === 'day'));
  };
  const toggleLight = (): void => setLight(api.lightPreset() === 'lamp' ? 'day' : 'lamp');
  lightBtn.addEventListener('click', toggleLight);

  const soundBtn = $<HTMLButtonElement>('btn-sound');
  soundBtn.setAttribute('aria-pressed', String(api.sound.enabled));
  soundBtn.addEventListener('click', () => {
    api.sound.setEnabled(!api.sound.enabled);
    soundBtn.setAttribute('aria-pressed', String(api.sound.enabled));
  });

  const helpBtn = $<HTMLButtonElement>('btn-help');
  const help = $('help');
  const setHelpOpen = (open: boolean): void => {
    help.hidden = !open;
    helpBtn.setAttribute('aria-expanded', String(open));
  };
  helpBtn.addEventListener('click', () => setHelpOpen(help.hidden));
  document.addEventListener('pointerdown', (e) => {
    if (!help.hidden && !help.contains(e.target as Node) && e.target !== helpBtn) setHelpOpen(false);
  });

  /* ----------------------------------------------------------- reader */
  const reader = $('reader');
  const pagesHost = $('reader-pages');
  const tabsHost = $('reader-tabs');
  let pagesBuilt = false;
  const figures: HTMLElement[] = [];
  const tabs: HTMLButtonElement[] = [];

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
      tab.type = 'button';
      tab.className = 'reader-tab';
      tab.textContent = `Cara ${i + 1}`;
      tab.title = FACE_NAMES[i];
      tab.addEventListener('click', () => {
        fig.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      tabsHost.appendChild(tab);
      tabs.push(tab);
    });
    pagesHost.addEventListener('scroll', () => {
      const top = pagesHost.getBoundingClientRect().top + 30;
      let active = 0;
      figures.forEach((f, i) => {
        if (f.getBoundingClientRect().top <= top + 200) active = i;
      });
      tabs.forEach((t, i) => t.classList.toggle('active', i === active));
    });
    tabs[0].classList.add('active');
  };

  const sheetHost = $('reader-sheet');
  const modeFaces = $('mode-faces');
  const modeSheet = $('mode-sheet');
  let sheetBuilt = false;
  const buildSheet = (): void => {
    if (sheetBuilt) return;
    sheetBuilt = true;
    const pw = 768;
    const ph = 1086;
    const cv = document.createElement('canvas');
    cv.width = pw * 4;
    cv.height = ph * 2;
    const c = cv.getContext('2d') as CanvasRenderingContext2D;
    c.fillStyle = '#f4efe3';
    c.fillRect(0, 0, cv.width, cv.height);
    const top = [7, 6, 5, 4];
    const bottom = [8, 1, 2, 3];
    top.forEach((n, col) => {
      c.save();
      c.translate(col * pw + pw / 2, ph / 2);
      c.rotate(Math.PI);
      c.drawImage(faces[n - 1], -pw / 2, -ph / 2, pw, ph);
      c.restore();
    });
    bottom.forEach((n, col) => c.drawImage(faces[n - 1], col * pw, ph, pw, ph));
    c.strokeStyle = 'rgba(40,34,28,0.45)';
    c.lineWidth = 2;
    c.setLineDash([14, 10]);
    for (let i = 1; i < 4; i++) {
      c.beginPath();
      c.moveTo(i * pw, 0);
      c.lineTo(i * pw, cv.height);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(0, ph);
    c.lineTo(pw, ph);
    c.moveTo(3 * pw, ph);
    c.lineTo(4 * pw, ph);
    c.stroke();
    c.strokeStyle = '#c23a2d';
    c.lineWidth = 5;
    c.setLineDash([22, 14]);
    c.beginPath();
    c.moveTo(pw, ph);
    c.lineTo(3 * pw, ph);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = '#c23a2d';
    c.font = "600 34px 'IBM Plex Mono', monospace";
    c.textAlign = 'center';
    c.textBaseline = 'bottom';
    c.fillStyle = 'rgba(244,239,227,0.95)';
    c.fillRect(cv.width / 2 - 190, ph - 24, 380, 48);
    c.fillStyle = '#c23a2d';
    c.textBaseline = 'middle';
    c.fillText('✂ CORTAR SOLO AQUÍ', cv.width / 2, ph);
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
  modeFaces.addEventListener('click', () => setMode(false));
  modeSheet.addEventListener('click', () => setMode(true));
  reader.dataset.mode = 'faces';

  const readerBtn = $<HTMLButtonElement>('btn-reader');
  const readerCloseBtn = $<HTMLButtonElement>('btn-reader-close');
  let lastFocusBeforeReader: HTMLElement | null = null;
  const openReader = (open: boolean): void => {
    if (open) {
      if (reader.hidden) {
        const active = document.activeElement;
        lastFocusBeforeReader = active instanceof HTMLElement && active !== document.body ? active : null;
      }
      buildReader();
    }
    const wasOpen = !reader.hidden;
    reader.hidden = !open;
    if (open) {
      pagesHost.scrollTop = 0;
      readerCloseBtn.focus();
    } else if (wasOpen) {
      const returnTarget = lastFocusBeforeReader?.isConnected ? lastFocusBeforeReader : readerBtn;
      lastFocusBeforeReader = null;
      returnTarget.focus();
    }
    api.setPaused(open);
  };
  readerBtn.addEventListener('click', () => openReader(reader.hidden));
  readerCloseBtn.addEventListener('click', () => openReader(false));
  $('btn-print').addEventListener('click', () => {
    buildReader();
    window.setTimeout(() => window.print(), 60);
  });
  window.addEventListener('beforeprint', buildReader);

  /* --------------------------------------------------------- keyboard */
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') {
      if (!reader.hidden) openReader(false);
      setHelpOpen(false);
      return;
    }
    if (!reader.hidden) return;
    if (shouldIgnoreGlobalShortcut(e.target, e.key, api.rig.mode)) return;
    switch (e.key) {
      case 'ArrowRight':
        api.next();
        break;
      case 'ArrowLeft':
        api.prev();
        break;
      case '1':
        api.setView('desk');
        break;
      case '2':
        api.setView('read');
        break;
      case '3':
        api.setView('inspect');
        break;
      case '4':
        api.setView('fold');
        break;
      case 'l':
      case 'L':
        toggleLight();
        break;
      case 'r':
      case 'R':
        openReader(true);
        break;
      default:
        return;
    }
    hideHint();
  });

  /* ------------------------------------------------------------ debug */
  debug.scene = api;
  debug.setSpread = (n) => {
    api.goTo(n, false);
  };
  debug.setView = (mode) => {
    api.setView(mode as ViewMode, true);
  };
  debug.setLeafProgress = (i, p) => api.setLeafProgress(i, p);
  debug.openReadingModal = (open) => openReader(open);
  debug.setLight = (p) => setLight(p as LightPreset, true);
  debug.setCameraPose = (pos, target) => api.setCameraPose(pos, target);
  debug.setFoldProgress = (p) => setFold(p);
  debug.ready = true;
  (debug as unknown as { setReaderMode: (s: boolean) => void }).setReaderMode = setMode;

  window.setTimeout(() => $('loader').classList.add('done'), 250);
}

boot().catch((err) => {
  console.error(err);
  const t = document.getElementById('loader-text');
  if (t) t.textContent = 'No se pudo iniciar el visor 3D. Revisa que tu navegador tenga WebGL activado.';
});
