import './style.css';
import { FACE_NAMES, SPREAD_LABELS } from './data/fanzineContent';
import { renderAllFaces } from './textures/renderPageCanvas';
import { createScene, LightPreset, SceneApi } from './scene/createScene';
import type { ViewMode } from './scene/CameraRig';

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
};
window.__fanzineDebug = debug;

async function boot(): Promise<void> {
  const loaderFill = $('loader-fill');
  performance.mark('faces-start');
  const rendered = await renderAllFaces((n) => {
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
  };

  const hideHint = (): void => hint.classList.add('gone');

  const api = createScene(stage, rendered, {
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

  /* --------------------------------------------------------- keyboard */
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
      case '1':
        api.setView('desk');
        break;
      case '2':
        api.setView('read');
        break;
      case '3':
        api.setView('inspect');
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
  debug.ready = true;

  window.setTimeout(() => $('loader').classList.add('done'), 250);
}

boot().catch((err) => {
  console.error(err);
  const t = document.getElementById('loader-text');
  if (t) t.textContent = 'No se pudo iniciar el visor 3D. Revisa que tu navegador tenga WebGL activado.';
});
