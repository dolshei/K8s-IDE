<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PortForwardParams } from '../../api/portforward';

const emit = defineEmits<{
  submit: [params: PortForwardParams];
  cancel: [];
}>();

defineProps<{
  clusterId: string;
}>();

const { t } = useI18n();

const targetType = ref<'pod' | 'service'>('pod');
const namespace = ref('default');
const name = ref('');
const localPort = ref<number>(8080);
const remotePort = ref<number>(8080);
const error = ref<string | null>(null);

function handleSubmit() {
  error.value = null;
  if (!name.value.trim()) {
    error.value = t('portforward.errorNameRequired');
    return;
  }
  if (!namespace.value.trim()) {
    error.value = t('portforward.errorNamespaceRequired');
    return;
  }
  if (localPort.value < 1 || localPort.value > 65535) {
    error.value = t('portforward.errorInvalidPort');
    return;
  }
  if (remotePort.value < 1 || remotePort.value > 65535) {
    error.value = t('portforward.errorInvalidPort');
    return;
  }
  emit('submit', {
    clusterId: '',
    target: { type: targetType.value, namespace: namespace.value.trim(), name: name.value.trim() },
    localPort: localPort.value,
    remotePort: remotePort.value,
  });
}
</script>

<template>
  <div
    class="dialog-backdrop"
    role="dialog"
    :aria-label="t('portforward.addTitle')"
    aria-modal="true"
    @click.self="emit('cancel')"
  >
    <div class="dialog-box">
      <h2 class="dialog-title">{{ t('portforward.addTitle') }}</h2>

      <div class="form-group">
        <label class="form-label">{{ t('portforward.labelTargetType') }}</label>
        <div class="radio-group">
          <label class="radio-label">
            <input
              v-model="targetType"
              type="radio"
              value="pod"
            />
            Pod
          </label>
          <label class="radio-label">
            <input
              v-model="targetType"
              type="radio"
              value="service"
            />
            Service
          </label>
        </div>
      </div>

      <div class="form-group">
        <label
          class="form-label"
          for="pf-namespace"
        >{{ t('portforward.labelNamespace') }}</label>
        <input
          id="pf-namespace"
          v-model="namespace"
          class="form-input"
          type="text"
          :placeholder="t('portforward.placeholderNamespace')"
        />
      </div>

      <div class="form-group">
        <label
          class="form-label"
          for="pf-name"
        >{{ t('portforward.labelName') }}</label>
        <input
          id="pf-name"
          v-model="name"
          class="form-input"
          type="text"
          :placeholder="t('portforward.placeholderName')"
        />
      </div>

      <div class="form-row">
        <div class="form-group">
          <label
            class="form-label"
            for="pf-local"
          >{{ t('portforward.labelLocalPort') }}</label>
          <input
            id="pf-local"
            v-model.number="localPort"
            class="form-input"
            type="number"
            min="1"
            max="65535"
          />
        </div>
        <div class="form-group">
          <label
            class="form-label"
            for="pf-remote"
          >{{ t('portforward.labelRemotePort') }}</label>
          <input
            id="pf-remote"
            v-model.number="remotePort"
            class="form-input"
            type="number"
            min="1"
            max="65535"
          />
        </div>
      </div>

      <div
        v-if="error"
        class="form-error"
        role="alert"
      >
        {{ error }}
      </div>

      <div class="dialog-actions">
        <button
          class="btn-secondary"
          @click="emit('cancel')"
        >
          {{ t('portforward.cancel') }}
        </button>
        <button
          class="btn-primary"
          @click="handleSubmit"
        >
          {{ t('portforward.start') }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dialog-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}

.dialog-box {
  background: var(--color-bg-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: var(--space-6);
  width: 420px;
  max-width: calc(100vw - 2 * var(--space-4));
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.dialog-title {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  margin: 0;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  flex: 1;
}

.form-row {
  display: flex;
  gap: var(--space-3);
}

.form-label {
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.form-input {
  font-size: var(--font-size-sm);
  font-family: var(--font-family);
  color: var(--color-text-primary);
  background: var(--color-bg-base);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: var(--space-2) var(--space-3);
  outline: none;
  width: 100%;
}

.form-input:focus {
  border-color: var(--color-accent);
}

.radio-group {
  display: flex;
  gap: var(--space-4);
}

.radio-label {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
  cursor: pointer;
}

.form-error {
  font-size: var(--font-size-sm);
  color: var(--color-error, #ef4444);
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.btn-primary {
  font-size: var(--font-size-sm);
  font-family: var(--font-family);
  color: #fff;
  background: var(--color-accent);
  border: none;
  border-radius: var(--radius-sm);
  padding: var(--space-2) var(--space-4);
  cursor: pointer;
  transition: background 80ms ease;
}

.btn-primary:hover {
  background: var(--color-accent-hover);
}

.btn-secondary {
  font-size: var(--font-size-sm);
  font-family: var(--font-family);
  color: var(--color-text-secondary);
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: var(--space-2) var(--space-4);
  cursor: pointer;
  transition: background 80ms ease;
}

.btn-secondary:hover {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}
</style>
