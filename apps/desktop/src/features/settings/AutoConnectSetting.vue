<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useSettingsStore } from '../../stores/settings';

const { t } = useI18n();
const store = useSettingsStore();
</script>

<template>
  <div class="setting-row">
    <div class="setting-text">
      <label
        class="setting-label"
        for="setting-auto-connect"
      >{{ t('settings.autoConnect') }}</label>
      <p class="setting-hint">
        {{ t('settings.autoConnectHint') }}
      </p>
    </div>
    <input
      id="setting-auto-connect"
      class="setting-toggle"
      type="checkbox"
      role="switch"
      :checked="store.autoConnect"
      @change="store.setAutoConnect(($event.target as HTMLInputElement).checked)"
    >
  </div>
</template>

<style scoped>
.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  padding: var(--space-3) 0;
  border-bottom: 1px solid var(--color-border-subtle);
}

.setting-label {
  font-size: var(--font-size-base);
  color: var(--color-text-primary);
}

.setting-hint {
  margin-top: var(--space-1);
  font-size: var(--font-size-xs);
  line-height: 1.5;
  color: var(--color-text-secondary);
}

.setting-toggle {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  accent-color: var(--color-accent);
  cursor: pointer;
}
</style>
