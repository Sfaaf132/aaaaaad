import type { ViewMode } from '../scene/CameraRig';

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: unknown; isContentEditable?: unknown };
  if (el.isContentEditable === true) return true;
  if (typeof el.tagName !== 'string') return false;
  const tag = el.tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function shouldIgnoreGlobalShortcut(target: EventTarget | null, key: string, viewMode: ViewMode): boolean {
  if (key === 'Escape') return false;
  if (isEditableTarget(target)) return true;
  if (viewMode === 'fold' && (key === 'ArrowLeft' || key === 'ArrowRight')) return true;
  return false;
}
