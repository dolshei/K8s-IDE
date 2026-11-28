<script setup lang="ts">
import { ref } from 'vue';
import { useMonacoEditor } from './useMonacoEditor';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    readOnly?: boolean;
    minHeight?: string;
  }>(),
  {
    readOnly: false,
    minHeight: '200px',
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const containerRef = ref<HTMLElement | null>(null);

useMonacoEditor({
  containerRef,
  initialValue: props.modelValue,
  readOnly: props.readOnly,
  onChange: (v) => emit('update:modelValue', v),
});
</script>

<template>
  <div
    ref="containerRef"
    class="yaml-editor"
    :style="{ minHeight: props.minHeight }"
    role="textbox"
    aria-label="YAML editor"
    aria-multiline="true"
  />
</template>

<style scoped>
.yaml-editor {
  width: 100%;
  border: 1px solid var(--p-surface-border, #e0e0e0);
  border-radius: 4px;
  overflow: hidden;
}
</style>
