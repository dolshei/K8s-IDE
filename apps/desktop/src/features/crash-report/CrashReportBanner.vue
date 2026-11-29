<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { crashApi } from '../../api';

const { t } = useI18n();

const show = ref(false);
const report = ref<{ startedAt: string; version: string; os: string } | null>(null);
const issueUrl = 'https://github.com/dolshei/K8s-IDE/issues/new?template=bug_report.md&labels=crash';

onMounted(async () => {
  try {
    const r = await crashApi.checkCrashReport();
    if (r) {
      report.value = r;
      show.value = true;
    }
  } catch {
    // ignore — crash reporting is non-critical
  }
});

async function dismiss() {
  show.value = false;
  try {
    await crashApi.clearCrashReport();
  } catch {
    // ignore
  }
}

async function reportIssue() {
  window.open(issueUrl, '_blank');
  await dismiss();
}
</script>

<template>
  <div
    v-if="show"
    class="crash-banner"
    role="alert"
    :aria-label="t('crashReport.ariaLabel')"
  >
    <span class="crash-icon" aria-hidden="true">⚠</span>
    <span class="crash-message">{{ t('crashReport.message') }}</span>
    <div class="crash-actions">
      <button
        class="crash-btn crash-btn--primary"
        @click="reportIssue"
      >
        {{ t('crashReport.reportButton') }}
      </button>
      <button
        class="crash-btn"
        @click="dismiss"
      >
        {{ t('crashReport.dismissButton') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.crash-banner {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-4);
  background: color-mix(in srgb, var(--color-warning) 15%, var(--color-bg-surface));
  border-bottom: 1px solid var(--color-warning);
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
}

.crash-icon {
  color: var(--color-warning);
  font-size: 1rem;
}

.crash-message {
  flex: 1;
}

.crash-actions {
  display: flex;
  gap: var(--space-2);
}

.crash-btn {
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition: background var(--transition-fast);
}

.crash-btn:hover {
  background: var(--color-bg-hover);
}

.crash-btn--primary {
  background: var(--color-warning);
  border-color: var(--color-warning);
  color: #fff;
}

.crash-btn--primary:hover {
  opacity: 0.9;
}
</style>
