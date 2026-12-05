import { getCurrentScope, onScopeDispose, ref, type Ref } from 'vue';

export interface ResizableWidthOptions {
  /** localStorage key that remembers the width. Omit to not remember it. */
  storageKey?: string;
  defaultWidth: number;
  minWidth: number;
  maxWidth: number;
  /** Extra upper bound measured when a drag starts, e.g. from the parent's width. */
  measureMaxWidth?: () => number | null;
  /** Pixels one arrow key press moves the edge. */
  keyStep?: number;
}

/** Keeps a width inside [min, max]; a max below min yields min. */
export function clampWidth(width: number, min: number, max: number): number {
  if (!Number.isFinite(width)) return min;
  return Math.round(Math.max(min, Math.min(width, Math.max(min, max))));
}

/** Reads a remembered width, or null when nothing usable is stored. */
export function readStoredWidth(key: string | undefined): number | null {
  if (!key) return null;
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (raw === null || raw === undefined) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function writeStoredWidth(key: string | undefined, width: number | null) {
  if (!key) return;
  try {
    if (width === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, String(width));
  } catch {
    // Storage can be unavailable (private mode, tests); remembering is optional.
  }
}

/**
 * Width of a panel docked on the right whose left edge is a drag handle.
 * Dragging the edge left widens the panel. Arrow keys move the edge too, so
 * the handle works without a mouse. The width is remembered when a drag or key
 * press ends, and reset to the default on double click or Enter.
 */
export function useResizableWidth(options: ResizableWidthOptions) {
  const step = options.keyStep ?? 16;

  function upperBound(): number {
    const measured = options.measureMaxWidth?.() ?? null;
    return measured === null ? options.maxWidth : Math.min(options.maxWidth, measured);
  }

  const initial = readStoredWidth(options.storageKey) ?? options.defaultWidth;
  const width: Ref<number> = ref(clampWidth(initial, options.minWidth, options.maxWidth));
  const dragging = ref(false);

  let startX = 0;
  let startWidth = 0;
  let dragMax = options.maxWidth;
  let target: HTMLElement | null = null;
  let pointerId: number | null = null;

  function setWidth(next: number, max = upperBound()) {
    width.value = clampWidth(next, options.minWidth, max);
  }

  function onPointerMove(e: PointerEvent) {
    if (!dragging.value) return;
    setWidth(startWidth + (startX - e.clientX), dragMax);
  }

  function endDrag() {
    if (!dragging.value) return;
    dragging.value = false;
    if (target) {
      target.removeEventListener('pointermove', onPointerMove);
      target.removeEventListener('pointerup', endDrag);
      target.removeEventListener('pointercancel', endDrag);
      if (pointerId !== null && target.hasPointerCapture?.(pointerId)) {
        target.releasePointerCapture(pointerId);
      }
    }
    target = null;
    pointerId = null;
    writeStoredWidth(options.storageKey, width.value);
  }

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    startX = e.clientX;
    startWidth = width.value;
    dragMax = upperBound();
    dragging.value = true;
    target = e.currentTarget as HTMLElement | null;
    pointerId = e.pointerId;
    if (target) {
      target.setPointerCapture?.(e.pointerId);
      target.addEventListener('pointermove', onPointerMove);
      target.addEventListener('pointerup', endDrag);
      target.addEventListener('pointercancel', endDrag);
    }
  }

  function reset() {
    setWidth(options.defaultWidth);
    writeStoredWidth(options.storageKey, null);
  }

  function onKeydown(e: KeyboardEvent) {
    let next: number | null = null;
    switch (e.key) {
      case 'ArrowLeft':
        next = width.value + step;
        break;
      case 'ArrowRight':
        next = width.value - step;
        break;
      case 'Home':
        next = options.minWidth;
        break;
      case 'End':
        next = upperBound();
        break;
      case 'Enter':
        e.preventDefault();
        reset();
        return;
      default:
        return;
    }
    e.preventDefault();
    setWidth(next);
    writeStoredWidth(options.storageKey, width.value);
  }

  if (getCurrentScope()) onScopeDispose(endDrag);

  return { width, dragging, onPointerDown, onKeydown, reset };
}
