import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clampWidth, readStoredWidth, useResizableWidth } from '../useResizableWidth';

const KEY = 'test:width';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => Array.from(data.keys())[i] ?? null,
    removeItem: (k) => { data.delete(k); },
    setItem: (k, v) => { data.set(k, String(v)); },
  };
}

/** Minimal stand-in for the handle element: records listeners and pointer capture. */
class FakeHandle {
  listeners = new Map<string, (e: PointerEvent) => void>();
  captured: number | null = null;
  addEventListener(type: string, fn: (e: PointerEvent) => void) { this.listeners.set(type, fn); }
  removeEventListener(type: string) { this.listeners.delete(type); }
  setPointerCapture(id: number) { this.captured = id; }
  hasPointerCapture(id: number) { return this.captured === id; }
  releasePointerCapture() { this.captured = null; }
  fire(type: string, clientX: number) {
    this.listeners.get(type)?.({ clientX, pointerId: 1 } as PointerEvent);
  }
}

function pointerDown(handle: FakeHandle, clientX: number, button = 0): PointerEvent {
  return {
    button,
    clientX,
    pointerId: 1,
    currentTarget: handle,
    preventDefault: vi.fn(),
  } as unknown as PointerEvent;
}

function key(k: string): KeyboardEvent {
  return { key: k, preventDefault: vi.fn() } as unknown as KeyboardEvent;
}

const base = { storageKey: KEY, defaultWidth: 420, minWidth: 300, maxWidth: 1600 };

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('clampWidth', () => {
  it('keeps the width inside the bounds and rounds it', () => {
    expect(clampWidth(100, 300, 1600)).toBe(300);
    expect(clampWidth(2000, 300, 1600)).toBe(1600);
    expect(clampWidth(512.6, 300, 1600)).toBe(513);
  });

  it('falls back to min for a max below min or a non-number', () => {
    expect(clampWidth(500, 300, 200)).toBe(300);
    expect(clampWidth(Number.NaN, 300, 1600)).toBe(300);
  });
});

describe('readStoredWidth', () => {
  it('ignores missing, invalid and non-positive values', () => {
    expect(readStoredWidth(KEY)).toBeNull();
    localStorage.setItem(KEY, 'abc');
    expect(readStoredWidth(KEY)).toBeNull();
    localStorage.setItem(KEY, '-5');
    expect(readStoredWidth(KEY)).toBeNull();
    localStorage.setItem(KEY, '640');
    expect(readStoredWidth(KEY)).toBe(640);
    expect(readStoredWidth(undefined)).toBeNull();
  });
});

describe('useResizableWidth', () => {
  it('starts at the default width, or the remembered one clamped', () => {
    expect(useResizableWidth(base).width.value).toBe(420);
    localStorage.setItem(KEY, '700');
    expect(useResizableWidth(base).width.value).toBe(700);
    localStorage.setItem(KEY, '9999');
    expect(useResizableWidth(base).width.value).toBe(1600);
  });

  it('widens when the left edge is dragged left and remembers it on release', () => {
    const r = useResizableWidth(base);
    const handle = new FakeHandle();
    r.onPointerDown(pointerDown(handle, 1000));
    expect(r.dragging.value).toBe(true);
    expect(handle.captured).toBe(1);

    handle.fire('pointermove', 900);
    expect(r.width.value).toBe(520);
    expect(localStorage.getItem(KEY)).toBeNull();

    handle.fire('pointermove', 1100);
    expect(r.width.value).toBe(320);

    handle.fire('pointerup', 1100);
    expect(r.dragging.value).toBe(false);
    expect(handle.captured).toBeNull();
    expect(handle.listeners.size).toBe(0);
    expect(localStorage.getItem(KEY)).toBe('320');
  });

  it('stops a drag at the measured bound so the table stays visible', () => {
    const r = useResizableWidth({ ...base, measureMaxWidth: () => 500 });
    const handle = new FakeHandle();
    r.onPointerDown(pointerDown(handle, 1000));
    handle.fire('pointermove', 0);
    expect(r.width.value).toBe(500);
    handle.fire('pointercancel', 0);
    expect(localStorage.getItem(KEY)).toBe('500');
  });

  it('ignores buttons other than the primary one', () => {
    const r = useResizableWidth(base);
    r.onPointerDown(pointerDown(new FakeHandle(), 1000, 2));
    expect(r.dragging.value).toBe(false);
  });

  it('moves the edge with the arrow keys and remembers it', () => {
    const r = useResizableWidth({ ...base, keyStep: 20 });
    const left = key('ArrowLeft');
    r.onKeydown(left);
    expect(r.width.value).toBe(440);
    expect(left.preventDefault).toHaveBeenCalled();
    r.onKeydown(key('ArrowRight'));
    r.onKeydown(key('ArrowRight'));
    expect(r.width.value).toBe(400);
    expect(localStorage.getItem(KEY)).toBe('400');
  });

  it('jumps to the bounds with Home and End', () => {
    const r = useResizableWidth({ ...base, measureMaxWidth: () => 900 });
    r.onKeydown(key('End'));
    expect(r.width.value).toBe(900);
    r.onKeydown(key('Home'));
    expect(r.width.value).toBe(300);
  });

  it('leaves other keys alone', () => {
    const r = useResizableWidth(base);
    const tab = key('Tab');
    r.onKeydown(tab);
    expect(r.width.value).toBe(420);
    expect(tab.preventDefault).not.toHaveBeenCalled();
  });

  it('resets to the default and forgets the remembered width', () => {
    localStorage.setItem(KEY, '800');
    const r = useResizableWidth(base);
    r.onKeydown(key('Enter'));
    expect(r.width.value).toBe(420);
    expect(localStorage.getItem(KEY)).toBeNull();
    r.onKeydown(key('ArrowLeft'));
    r.reset();
    expect(r.width.value).toBe(420);
  });
});
