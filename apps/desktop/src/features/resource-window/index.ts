import { windowApi } from '../../api';
import type { ResourceRef } from '../../api/resource';
import { buildResourceWindowUrl, resourceWindowLabel, resourceWindowTitle } from './params';

export * from './params';

/** Opens one resource in its own window, or focuses the window already showing it. */
export function openResourceWindow(ref: ResourceRef): Promise<void> {
  return windowApi.openWindow({
    label: resourceWindowLabel(ref),
    url: buildResourceWindowUrl(ref),
    title: resourceWindowTitle(ref),
    width: 760,
    height: 820,
    minWidth: 420,
    minHeight: 400,
  });
}
