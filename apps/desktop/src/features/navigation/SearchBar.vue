<script setup lang="ts">
import { ref, watch } from 'vue';
import { useNavigationStore } from './useNavigationStore';

const navStore = useNavigationStore();
const inputRef = ref<HTMLInputElement | null>(null);

// Local mirror so we can debounce if needed; for now direct binding
const localValue = ref(navStore.searchQuery);

watch(localValue, (val) => {
  navStore.setSearchQuery(val);
});

function clear() {
  localValue.value = '';
  navStore.setSearchQuery('');
  inputRef.value?.focus();
}

/** Called by parent (or global hotkey) to focus this input */
function focus() {
  inputRef.value?.focus();
}

defineExpose({ focus });
</script>

<template>
  <div class="search-bar">
    <span
      class="search-icon"
      aria-hidden="true"
    >🔍</span>
    <input
      ref="inputRef"
      v-model="localValue"
      class="search-input"
      type="search"
      :placeholder="'Search… (name, app=web)'"
      :aria-label="'Search resources'"
      autocomplete="off"
      spellcheck="false"
    >
    <button
      v-if="localValue"
      class="search-clear"
      type="button"
      aria-label="Clear search"
      @click="clear"
    >
      ×
    </button>
  </div>
</template>

<style scoped>
.search-bar {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  max-width: 320px;
  height: 28px;
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: 0 var(--space-2);
  gap: var(--space-2);
}

.search-bar:focus-within {
  border-color: var(--color-accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-accent) 25%, transparent);
}

.search-icon {
  font-size: 11px;
  flex-shrink: 0;
}

.search-input {
  flex: 1;
  border: none;
  background: transparent;
  font-size: var(--font-size-sm);
  font-family: var(--font-family);
  color: var(--color-text-primary);
  outline: none;
  /* remove native search decorations */
  -webkit-appearance: none;
}

.search-input::placeholder {
  color: var(--color-text-disabled);
}

/* hide native clear button */
.search-input::-webkit-search-cancel-button {
  display: none;
}

.search-clear {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  border: none;
  background: none;
  color: var(--color-text-secondary);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
}

.search-clear:hover {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}
</style>
