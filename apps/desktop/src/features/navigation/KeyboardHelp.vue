<script setup lang="ts">
import { useNavigationStore } from './useNavigationStore';

const navStore = useNavigationStore();

const shortcuts = [
  { keys: ['⌘', 'K'], label: 'Open command palette' },
  { keys: ['↑', '↓'], label: 'Navigate items' },
  { keys: ['Enter'], label: 'Select / confirm' },
  { keys: ['Esc'], label: 'Close palette / panel' },
  { keys: ['?'], label: 'Toggle keyboard shortcuts' },
  { keys: ['Tab'], label: 'Move focus forward' },
  { keys: ['⇧', 'Tab'], label: 'Move focus backward' },
];
</script>

<template>
  <Teleport to="body">
    <div
      v-if="navStore.helpOpen"
      class="help-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      @keydown.esc="navStore.closeHelp()"
      @mousedown.self="navStore.closeHelp()"
    >
      <div
        class="help-panel"
        tabindex="-1"
      >
        <div class="help-header">
          <h2 class="help-title">
            Keyboard Shortcuts
          </h2>
          <button
            class="help-close"
            type="button"
            aria-label="Close keyboard shortcuts"
            @click="navStore.closeHelp()"
          >
            ×
          </button>
        </div>

        <table
          class="help-table"
          role="table"
        >
          <thead class="visually-hidden">
            <tr>
              <th>Keys</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(item, i) in shortcuts"
              :key="i"
              class="help-row"
            >
              <td class="help-keys">
                <span
                  v-for="(key, j) in item.keys"
                  :key="j"
                >
                  <kbd class="kbd">{{ key }}</kbd>
                  <span
                    v-if="j < item.keys.length - 1"
                    class="kbd-sep"
                  >+</span>
                </span>
              </td>
              <td class="help-label">
                {{ item.label }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.help-backdrop {
  position: fixed;
  inset: 0;
  background: color-mix(in srgb, var(--color-text-primary) 40%, transparent);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 998;
}

.help-panel {
  width: 400px;
  background: var(--color-bg-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md, 8px);
  box-shadow: 0 16px 48px color-mix(in srgb, var(--color-text-primary) 20%, transparent);
  outline: none;
}

.help-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-4);
  border-bottom: 1px solid var(--color-border-subtle);
}

.help-title {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  margin: 0;
}

.help-close {
  width: 24px;
  height: 24px;
  border: none;
  background: none;
  color: var(--color-text-secondary);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  border-radius: var(--radius-sm);
  display: flex;
  align-items: center;
  justify-content: center;
}

.help-close:hover {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.help-table {
  width: 100%;
  border-collapse: collapse;
  padding: var(--space-2) 0;
}

.help-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-2) var(--space-4);
}

.help-row:hover {
  background: var(--color-bg-hover);
}

.help-keys {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 var(--space-1);
  font-size: var(--font-size-xs);
  font-family: var(--font-mono);
  color: var(--color-text-primary);
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  line-height: 1;
}

.kbd-sep {
  font-size: var(--font-size-xs);
  color: var(--color-text-disabled);
  margin: 0 1px;
}

.help-label {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  text-align: right;
  flex: 1;
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  clip: rect(0, 0, 0, 0);
  overflow: hidden;
  white-space: nowrap;
}
</style>
