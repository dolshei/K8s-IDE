<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue';
import { useNavigationStore } from './useNavigationStore';

export interface PaletteItem {
  id: string;
  label: string;
  sublabel?: string;
  category: string;
  action: () => void;
}

const props = defineProps<{
  items: PaletteItem[];
}>();

const emit = defineEmits<{
  close: [];
}>();

const navStore = useNavigationStore();
const query = ref('');
const activeIndex = ref(0);
const inputRef = ref<HTMLInputElement | null>(null);

const filtered = computed<PaletteItem[]>(() => {
  if (!query.value.trim()) return props.items.slice(0, 50);
  const lc = query.value.toLowerCase();
  return props.items
    .filter(
      (item) =>
        item.label.toLowerCase().includes(lc) ||
        (item.sublabel?.toLowerCase().includes(lc) ?? false) ||
        item.category.toLowerCase().includes(lc),
    )
    .slice(0, 50);
});

watch(filtered, () => {
  activeIndex.value = 0;
});

watch(
  () => navStore.paletteOpen,
  async (open) => {
    if (open) {
      query.value = '';
      activeIndex.value = 0;
      await nextTick();
      inputRef.value?.focus();
    }
  },
  { immediate: true },
);

function selectItem(item: PaletteItem) {
  item.action();
  close();
}

function close() {
  navStore.closePalette();
  emit('close');
}

function onKeydown(e: KeyboardEvent) {
  switch (e.key) {
    case 'ArrowDown':
      e.preventDefault();
      activeIndex.value = Math.min(activeIndex.value + 1, filtered.value.length - 1);
      scrollActiveIntoView();
      break;
    case 'ArrowUp':
      e.preventDefault();
      activeIndex.value = Math.max(activeIndex.value - 1, 0);
      scrollActiveIntoView();
      break;
    case 'Enter':
      e.preventDefault();
      if (filtered.value[activeIndex.value]) {
        selectItem(filtered.value[activeIndex.value]);
      }
      break;
    case 'Escape':
      close();
      break;
  }
}

function scrollActiveIntoView() {
  void nextTick(() => {
    const el = document.querySelector<HTMLElement>('.palette-item[aria-selected="true"]');
    el?.scrollIntoView({ block: 'nearest' });
  });
}

// Group items by category for display
const groups = computed<{ category: string; items: PaletteItem[] }[]>(() => {
  const map = new Map<string, PaletteItem[]>();
  for (const item of filtered.value) {
    if (!map.has(item.category)) map.set(item.category, []);
    map.get(item.category)!.push(item);
  }
  return Array.from(map.entries()).map(([category, items]) => ({ category, items }));
});

// Flat index for keyboard navigation
const flatItems = computed<PaletteItem[]>(() =>
  groups.value.flatMap((g) => g.items),
);
</script>

<template>
  <Teleport to="body">
    <div
      v-if="navStore.paletteOpen"
      class="palette-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      @mousedown.self="close"
    >
      <div
        class="palette-panel"
        @keydown="onKeydown"
      >
        <div class="palette-search">
          <span
            class="palette-icon"
            aria-hidden="true"
          >⌘</span>
          <input
            ref="inputRef"
            v-model="query"
            class="palette-input"
            type="text"
            placeholder="Search commands…"
            aria-label="Search commands"
            role="combobox"
            :aria-activedescendant="flatItems[activeIndex]?.id"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls="palette-listbox"
            autocomplete="off"
            spellcheck="false"
          >
          <kbd class="palette-esc-hint">Esc</kbd>
        </div>

        <div
          v-if="flatItems.length === 0"
          class="palette-empty"
        >
          No results
        </div>

        <div
          v-else
          id="palette-listbox"
          class="palette-results"
          role="listbox"
        >
          <template
            v-for="group in groups"
            :key="group.category"
          >
            <div class="palette-category">
              {{ group.category }}
            </div>
            <button
              v-for="item in group.items"
              :id="item.id"
              :key="item.id"
              class="palette-item"
              type="button"
              role="option"
              :aria-selected="flatItems[activeIndex]?.id === item.id"
              @click="selectItem(item)"
              @mouseenter="activeIndex = flatItems.indexOf(item)"
            >
              <span class="palette-item-label">{{ item.label }}</span>
              <span
                v-if="item.sublabel"
                class="palette-item-sub"
              >{{ item.sublabel }}</span>
            </button>
          </template>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.palette-backdrop {
  position: fixed;
  inset: 0;
  background: color-mix(in srgb, var(--color-text-primary) 40%, transparent);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 10vh;
  z-index: 999;
}

.palette-panel {
  width: 560px;
  max-height: 60vh;
  background: var(--color-bg-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md, 8px);
  box-shadow: 0 16px 48px color-mix(in srgb, var(--color-text-primary) 20%, transparent);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.palette-search {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border-subtle);
  flex-shrink: 0;
}

.palette-icon {
  font-size: 16px;
  color: var(--color-text-secondary);
  flex-shrink: 0;
}

.palette-input {
  flex: 1;
  border: none;
  background: transparent;
  font-size: var(--font-size-md);
  font-family: var(--font-family);
  color: var(--color-text-primary);
  outline: none;
}

.palette-input::placeholder {
  color: var(--color-text-disabled);
}

.palette-esc-hint {
  font-size: var(--font-size-xs);
  font-family: var(--font-mono);
  color: var(--color-text-disabled);
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: 1px var(--space-1);
  flex-shrink: 0;
}

.palette-empty {
  padding: var(--space-6);
  text-align: center;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

.palette-results {
  flex: 1;
  overflow-y: auto;
  padding: var(--space-1) 0;
}

.palette-category {
  padding: var(--space-2) var(--space-4) var(--space-1);
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text-disabled);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.palette-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: var(--space-2) var(--space-4);
  border: none;
  background: none;
  cursor: pointer;
  text-align: left;
  gap: var(--space-3);
}

.palette-item[aria-selected='true'] {
  background: color-mix(in srgb, var(--color-accent) 10%, transparent);
}

.palette-item:hover {
  background: var(--color-bg-hover);
}

.palette-item[aria-selected='true']:hover {
  background: color-mix(in srgb, var(--color-accent) 15%, transparent);
}

.palette-item-label {
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.palette-item-sub {
  font-size: var(--font-size-xs);
  font-family: var(--font-mono);
  color: var(--color-text-secondary);
  flex-shrink: 0;
}
</style>
