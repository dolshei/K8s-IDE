<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useSettingsStore } from '../../stores/settings';
import type { UpdateChannel } from '../../stores/settings';

const { t } = useI18n();
const store = useSettingsStore();

const options: { value: UpdateChannel; labelKey: string }[] = [
  { value: 'stable', labelKey: 'settings.channelStable' },
  { value: 'beta', labelKey: 'settings.channelBeta' },
];
</script>

<template>
  <div class="setting-row">
    <label class="setting-label">{{ t('settings.updateChannel') }}</label>
    <div
      class="segmented"
      role="radiogroup"
      :aria-label="t('settings.updateChannel')"
    >
      <button
        v-for="opt in options"
        :key="opt.value"
        class="seg-btn"
        :class="{ active: store.updateChannel === opt.value }"
        role="radio"
        :aria-checked="store.updateChannel === opt.value"
        @click="store.setUpdateChannel(opt.value)"
      >
        {{ t(opt.labelKey) }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3) 0;
  border-bottom: 1px solid var(--color-border-subtle);
}

.setting-label {
  font-size: var(--font-size-base);
  color: var(--color-text-primary);
}

.segmented {
  display: flex;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.seg-btn {
  padding: var(--space-1) var(--space-3);
  font-size: var(--font-size-sm);
  background: transparent;
  border: none;
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast);
}

.seg-btn:not(:last-child) {
  border-right: 1px solid var(--color-border);
}

.seg-btn:hover {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.seg-btn.active {
  background: var(--color-accent);
  color: #fff;
}
</style>
