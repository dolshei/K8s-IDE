<script setup lang="ts">
import { onMounted, computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useActiveClusterId } from '../composables/useActiveClusterId';
import { useResourceStore } from '../stores/resources';
import ResourceTable from '../components/resource/ResourceTable.vue';
import ResourceDetailPanel from '../components/resource/ResourceDetailPanel.vue';
import {
  NamespaceFilter,
  SearchBar,
  useNavigationStore,
  useResourceFilter,
} from '../features/navigation';
import type { ResourceObject, ResourceRef } from '../api/resource';
import { kindsForCategory, type ResourceCategory } from '../features/resources/categories';

const props = defineProps<{
  /** Limits the kind selector to one sidebar category. */
  category?: ResourceCategory;
}>();

const { t } = useI18n();
const resourceStore = useResourceStore();
const navStore = useNavigationStore();

const clusterId = useActiveClusterId();

const availableNamespaces = computed<string[]>(() => {
  const nsSet = new Set<string>();
  for (const row of resourceStore.rows) {
    if (row.namespace) nsSet.add(row.namespace);
  }
  return Array.from(nsSet).sort();
});

const selectedNamespaces = computed(() => navStore.selectedNamespacesByCluster[clusterId.value] ?? []);

const filteredRows = useResourceFilter(
  computed(() => resourceStore.rows),
  selectedNamespaces,
  computed(() => navStore.parsedSearch),
);

const visibleKinds = computed(() => kindsForCategory(resourceStore.kinds, props.category));

const title = computed(() =>
  props.category ? t(`nav.${props.category}`) : t('resource.title'),
);

/** Keeps the selected kind inside the current category. */
async function ensureKindInCategory() {
  if (!props.category) return;
  const current = resourceStore.selectedKind;
  if (current && visibleKinds.value.some((k) => k.kind === current.kind)) return;
  resourceStore.selectResource(null);
  await resourceStore.selectKind(visibleKinds.value[0] ?? null);
}

onMounted(async () => {
  await resourceStore.loadKinds(clusterId.value);
  await ensureKindInCategory();
});

watch(
  () => props.category,
  () => {
    void ensureKindInCategory();
  },
);

const selectedResourceRef = computed<ResourceRef | null>(() => {
  const res = resourceStore.selectedResource;
  const kind = resourceStore.selectedKind;
  if (!res || !kind) return null;
  return {
    clusterId: clusterId.value,
    group: kind.group,
    version: kind.version,
    kind: kind.kind,
    namespace: res.namespace ?? null,
    name: res.name,
  };
});

function handleRowClick(row: ResourceObject) {
  resourceStore.selectResource(row);
}
</script>

<template>
  <div class="resources-view">
    <div class="resources-toolbar">
      <h2 class="resources-title">
        {{ title }}
      </h2>
      <select
        class="kind-select"
        :value="resourceStore.selectedKind?.kind ?? ''"
        :aria-label="t('resource.selectKind')"
        @change="(e) => {
          const val = (e.target as HTMLSelectElement).value;
          const kind = visibleKinds.find(k => k.kind === val) ?? null;
          resourceStore.selectKind(kind);
        }"
      >
        <option value="">
          {{ t('resource.selectKind') }}
        </option>
        <option
          v-for="k in visibleKinds"
          :key="`${k.group}/${k.kind}`"
          :value="k.kind"
        >
          {{ k.kind }}
        </option>
      </select>
      <NamespaceFilter
        :cluster-id="clusterId"
        :available-namespaces="availableNamespaces"
      />
      <SearchBar />
    </div>

    <div class="resources-content">
      <div class="resources-table-area">
        <ResourceTable
          :kind="resourceStore.selectedKind"
          :rows="filteredRows"
          :loading="resourceStore.loadState === 'loading'"
          @row-click="handleRowClick"
        />
      </div>
      <ResourceDetailPanel
        v-if="resourceStore.selectedResource && selectedResourceRef"
        :resource="resourceStore.selectedResource"
        :resource-ref="selectedResourceRef"
        @close="resourceStore.selectResource(null)"
        @deleted="resourceStore.selectResource(null)"
      />
    </div>
  </div>
</template>

<style scoped>
.resources-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.resources-toolbar {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.resources-title {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  margin: 0;
}

.kind-select {
  font-size: var(--font-size-sm);
  font-family: var(--font-family);
  color: var(--color-text-primary);
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: var(--space-1) var(--space-3);
  height: 28px;
  cursor: pointer;
  outline: none;
}

.kind-select:focus {
  border-color: var(--color-accent);
}

.resources-content {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.resources-table-area {
  flex: 1;
  overflow: hidden;
  min-width: 0;
}
</style>
