import { onMounted, onUnmounted } from 'vue';
import { useNavigationStore } from './useNavigationStore';

/**
 * Registers the global Cmd/Ctrl+K hotkey to open the command palette,
 * and "?" to toggle the keyboard help panel.
 * Mount this composable once at the app root.
 */
export function useCommandPaletteHotkey() {
  const navStore = useNavigationStore();

  function onKeydown(e: KeyboardEvent) {
    // Ignore events from input elements (except the palette itself)
    const target = e.target as HTMLElement;
    const inInput =
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) &&
      !target.closest('.palette-panel');

    // Cmd/Ctrl + K → open palette
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      navStore.openPalette();
      return;
    }

    // "?" outside inputs → toggle help
    if (e.key === '?' && !inInput && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      navStore.toggleHelp();
    }
  }

  onMounted(() => {
    window.addEventListener('keydown', onKeydown);
  });

  onUnmounted(() => {
    window.removeEventListener('keydown', onKeydown);
  });
}
