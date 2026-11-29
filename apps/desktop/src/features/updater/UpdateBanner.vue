<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { updaterApi } from '../../api';

const { t } = useI18n();

const show = ref(false);
const version = ref('');
const installing = ref(false);
const error = ref('');

onMounted(async () => {
  try {
    const info = await updaterApi.checkUpdate();
    if (info) {
      version.value = info.version;
      show.value = true;
    }
  } catch {
    // ignore — update check is non-critical
  }
});

function dismiss() {
  show.value = false;
}

async function install() {
  installing.value = true;
  error.value = '';
  try {
    await updaterApi.installUpdate();
    // app restarts; execution stops here on success
  } catch (e) {
    error.value = String(e);
    installing.value = false;
  }
}
</script>

<template>
  <div
    v-if="show"
    class="update-banner"
    role="status"
    :aria-label="t('update.ariaLabel')"
  >
    <span
      class="update-icon"
      aria-hidden="true"
    >↑</span>
    <span class="update-message">
      {{ error ? t('update.errorPrefix') + error : t('update.available', { version }) }}
    </span>
    <div class="update-actions">
      <button
        class="update-btn update-btn--primary"
        :disabled="installing"
        @click="install"
      >
        {{ installing ? t('update.installing') : t('update.installButton') }}
      </button>
      <button
        class="update-btn"
        :disabled="installing"
        @click="dismiss"
      >
        {{ t('update.dismissButton') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.update-banner {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-4);
  background: color-mix(in srgb, var(--color-accent) 12%, var(--color-bg-surface));
  border-bottom: 1px solid var(--color-accent);
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
}

.update-icon {
  color: var(--color-accent);
  font-size: 1rem;
}

.update-message {
  flex: 1;
}

.update-actions {
  display: flex;
  gap: var(--space-2);
}

.update-btn {
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition: background var(--transition-fast);
}

.update-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.update-btn:not(:disabled):hover {
  background: var(--color-bg-hover);
}

.update-btn--primary {
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: #fff;
}

.update-btn--primary:not(:disabled):hover {
  opacity: 0.9;
}
</style>
