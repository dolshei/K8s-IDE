<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

const { t } = useI18n();

const panel = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
let returnFocusTo: HTMLElement | null = null;

const KUBECONFIG_PATH = '~/.kube/config';
const AIRGAP_GUIDE = 'docs/guides/airgap-kubeconfig-guide.html';

/** Platform CLIs that write a kubeconfig entry. Commands are not translated. */
const platformCommands = [
  { label: 'Amazon EKS', cmd: 'aws eks update-kubeconfig --name <cluster>' },
  { label: 'Google GKE', cmd: 'gcloud container clusters get-credentials <cluster>' },
  { label: 'Azure AKS', cmd: 'az aks get-credentials -g <resource-group> -n <cluster>' },
] as const;

watch(
  () => props.open,
  async (open) => {
    if (open) {
      returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      await nextTick();
      closeButton.value?.focus();
    } else if (returnFocusTo) {
      returnFocusTo.focus();
      returnFocusTo = null;
    }
  },
);

/** Keeps Tab focus inside the dialog while it is open. */
function trapFocus(e: KeyboardEvent) {
  const root = panel.value;
  if (!root) return;
  const focusables = Array.from(
    root.querySelectorAll<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])'),
  );
  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="guide-backdrop"
      @mousedown.self="emit('close')"
    >
      <div
        ref="panel"
        class="guide-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cluster-guide-title"
        @keydown.esc.stop="emit('close')"
        @keydown.tab="trapFocus"
      >
        <header class="guide-header">
          <h2
            id="cluster-guide-title"
            class="guide-title"
          >
            {{ t('clusterGuide.helpTitle') }}
          </h2>
          <button
            ref="closeButton"
            class="guide-close"
            type="button"
            :aria-label="t('clusterGuide.close')"
            @click="emit('close')"
          >
            ×
          </button>
        </header>

        <div class="guide-body">
          <section class="guide-section">
            <h3>{{ t('clusterGuide.autoTitle') }}</h3>
            <i18n-t
              keypath="clusterGuide.autoBody"
              tag="p"
              scope="global"
            >
              <template #env>
                <code>KUBECONFIG</code>
              </template>
              <template #path>
                <code>{{ KUBECONFIG_PATH }}</code>
              </template>
            </i18n-t>
            <i18n-t
              keypath="clusterGuide.autoMac"
              tag="p"
              scope="global"
              class="guide-note"
            >
              <template #env>
                <code>KUBECONFIG</code>
              </template>
              <template #path>
                <code>{{ KUBECONFIG_PATH }}</code>
              </template>
            </i18n-t>
          </section>

          <section class="guide-section">
            <h3>{{ t('clusterGuide.manualTitle') }}</h3>
            <ol class="guide-steps">
              <li>{{ t('clusterGuide.manualStep1') }}</li>
              <i18n-t
                keypath="clusterGuide.manualStep2"
                tag="li"
                scope="global"
              >
                <template #home>
                  <code>~/.kube/prod.yaml</code>
                </template>
                <template #env>
                  <code>$HOME</code>, <code>%USERPROFILE%</code>
                </template>
              </i18n-t>
              <li>{{ t('clusterGuide.manualStep3') }}</li>
              <li>{{ t('clusterGuide.manualStep4') }}</li>
            </ol>
          </section>

          <section class="guide-section">
            <h3>{{ t('clusterGuide.noConfigTitle') }}</h3>
            <p>{{ t('clusterGuide.noConfigBody') }}</p>
            <ul class="guide-commands">
              <li
                v-for="item in platformCommands"
                :key="item.label"
              >
                <span class="guide-cmd-label">{{ item.label }}</span>
                <code class="guide-cmd">{{ item.cmd }}</code>
              </li>
            </ul>
            <i18n-t
              keypath="clusterGuide.noConfigLocal"
              tag="p"
              scope="global"
              class="guide-note"
            >
              <template #path>
                <code>{{ KUBECONFIG_PATH }}</code>
              </template>
            </i18n-t>
          </section>

          <section class="guide-section">
            <h3>{{ t('clusterGuide.troubleTitle') }}</h3>
            <ul class="guide-list">
              <i18n-t
                keypath="clusterGuide.troubleServer"
                tag="li"
                scope="global"
              >
                <template #cmd>
                  <code>kubectl cluster-info</code>
                </template>
              </i18n-t>
              <i18n-t
                keypath="clusterGuide.troubleProxy"
                tag="li"
                scope="global"
              >
                <template #proxyUrl>
                  <code>proxy-url</code>
                </template>
                <template #httpsProxy>
                  <code>HTTPS_PROXY</code>
                </template>
                <template #noProxy>
                  <code>NO_PROXY</code>
                </template>
              </i18n-t>
              <i18n-t
                keypath="clusterGuide.troubleExec"
                tag="li"
                scope="global"
              >
                <template #command>
                  <code>command</code>
                </template>
              </i18n-t>
            </ul>
          </section>

          <section class="guide-section">
            <h3>{{ t('clusterGuide.airgapTitle') }}</h3>
            <i18n-t
              keypath="clusterGuide.airgapBody"
              tag="p"
              scope="global"
            >
              <template #doc>
                <code>{{ AIRGAP_GUIDE }}</code>
              </template>
            </i18n-t>
          </section>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.guide-backdrop {
  position: fixed;
  inset: 0;
  background: color-mix(in srgb, var(--color-text-primary) 40%, transparent);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 998;
  padding: var(--space-6);
}

.guide-panel {
  width: 560px;
  max-width: 100%;
  max-height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--color-bg-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: 0 16px 48px color-mix(in srgb, var(--color-text-primary) 20%, transparent);
}

.guide-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-4);
  border-bottom: 1px solid var(--color-border-subtle);
  flex-shrink: 0;
}

.guide-title {
  font-size: var(--font-size-md);
  font-weight: 600;
  color: var(--color-text-primary);
}

.guide-close {
  width: 24px;
  height: 24px;
  border: none;
  background: none;
  color: var(--color-text-secondary);
  font-size: var(--font-size-lg);
  line-height: 1;
  cursor: pointer;
  border-radius: var(--radius-sm);
}

.guide-close:hover,
.guide-close:focus-visible {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.guide-body {
  overflow-y: auto;
  padding: var(--space-2) var(--space-4) var(--space-4);
}

.guide-section {
  padding-top: var(--space-3);
}

.guide-section h3 {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  margin-bottom: var(--space-2);
}

.guide-section p,
.guide-section li {
  font-size: var(--font-size-sm);
  line-height: 1.6;
  color: var(--color-text-secondary);
}

.guide-section p + p {
  margin-top: var(--space-1);
}

.guide-section .guide-note {
  font-size: var(--font-size-xs);
}

.guide-steps,
.guide-list {
  padding-left: var(--space-5);
}

.guide-commands {
  list-style: none;
  margin: var(--space-2) 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.guide-commands li {
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
}

.guide-cmd-label {
  flex-shrink: 0;
  width: 88px;
}

code {
  font-family: var(--font-mono);
  font-size: var(--font-size-xs);
  color: var(--color-text-primary);
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  padding: 0 var(--space-1);
}

.guide-cmd {
  overflow-wrap: anywhere;
}
</style>
