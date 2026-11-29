<script setup lang="ts">
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  columnSizingFeature,
  tableFeatures,
  useTable,
  type SortingState,
  type ColumnDef,
  type Updater,
} from '@tanstack/vue-table';
import { useVirtualizer } from '@tanstack/vue-virtual';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ResourceKindInfo, ResourceObject } from '../../api/resource';

// Parse cache: keyed by object identity; invalidated automatically when
// ResourceObject is replaced after a MODIFIED event (shallowRef semantics).
const parsedJsonCache = new WeakMap<ResourceObject, Record<string, unknown>>();

function getParsed(r: ResourceObject): Record<string, unknown> | null {
  const cached = parsedJsonCache.get(r);
  if (cached !== undefined) return cached;
  try {
    const v = JSON.parse(r.rawJson) as Record<string, unknown>;
    parsedJsonCache.set(r, v);
    return v;
  } catch {
    return null;
  }
}

// ── Props ────────────────────────────────────────────────────────────────────

const props = defineProps<{
  kind: ResourceKindInfo | null;
  rows: ResourceObject[];
  loading: boolean;
}>();

const emit = defineEmits<{
  rowClick: [row: ResourceObject];
}>();

// ── i18n ────────────────────────────────────────────────────────────────────

const { t } = useI18n();

// ── Feature configuration ────────────────────────────────────────────────────

const features = tableFeatures({
  rowSortingFeature,
  columnSizingFeature,
  sortedRowModel: createSortedRowModel(),
});

// ── Column definitions ───────────────────────────────────────────────────────

type Row = ResourceObject;
const columnHelper = createColumnHelper<typeof features, Row>();

/** Evaluate a simple dot-notation path against a parsed JSON object. */
function resolvePath(obj: unknown, path: string): string {
  if (typeof obj !== 'object' || obj === null) return '';
  const parts = path
    .replace(/^\./,'')
    .split('.')
    .filter(p => !p.startsWith('['));
  let cur: unknown = obj;
  for (const part of parts) {
    if (typeof cur === 'object' && cur !== null && part in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return '';
    }
  }
  return cur == null ? '' : String(cur);
}

function formatAge(ts: string | null | undefined): string {
  if (!ts) return '-';
  const ms = Date.now() - new Date(ts).getTime();
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

const columns = computed(() => {
  if (!props.kind) {
    return [
      columnHelper.accessor('name', {
        header: t('resource.colName'),
        size: 300,
      }),
      columnHelper.accessor('namespace', {
        header: t('resource.colNamespace'),
        size: 150,
        cell: info => info.getValue() ?? '-',
      }),
      columnHelper.accessor('creationTimestamp', {
        header: t('resource.colAge'),
        size: 90,
        cell: info => formatAge(info.getValue()),
      }),
    ];
  }

  const printerCols = props.kind.printerColumns.filter(c => c.priority === 0);
  if (printerCols.length === 0) {
    return [
      columnHelper.accessor('name', { header: t('resource.colName'), size: 300 }),
      columnHelper.accessor('namespace', {
        header: t('resource.colNamespace'),
        size: 150,
        cell: info => info.getValue() ?? '-',
      }),
      columnHelper.accessor('creationTimestamp', {
        header: t('resource.colAge'),
        size: 90,
        cell: info => formatAge(info.getValue()),
      }),
    ];
  }

  return printerCols.map(col =>
    columnHelper.display({
      id: col.name,
      header: col.name,
      size: col.name === 'Name' ? 300 : col.name === 'Age' ? 90 : 130,
      cell: ({ row }) => {
        const r = row.original;
        if (col.name === 'Age' || col.columnType === 'date') {
          return formatAge(r.creationTimestamp);
        }
        if (col.name === 'Name' || col.jsonPath === '.metadata.name') {
          return r.name;
        }
        const parsed = getParsed(r);
        return parsed ? resolvePath(parsed, col.jsonPath) || '-' : '-';
      },
    })
  );
});

// ── Table instance ───────────────────────────────────────────────────────────

const sorting = ref<SortingState>([]);
const sortingState = computed(() => ({ sorting: sorting.value }));
const data = computed(() => props.rows);

const table = useTable({
  features,
  get columns() { return columns.value as ColumnDef<typeof features, Row, unknown>[]; },
  data,
  state: sortingState,
  onSortingChange: (updater: Updater<SortingState>) => {
    sorting.value = typeof updater === 'function' ? updater(sorting.value) : updater;
  },
});

// ── Virtual scroll ───────────────────────────────────────────────────────────

const ROW_HEIGHT = 32;
const parentRef = ref<HTMLElement | null>(null);

const tableRows = computed(() => table.getRowModel().rows);

const rowVirtualizer = useVirtualizer(
  computed(() => ({
    count: tableRows.value.length,
    getScrollElement: () => parentRef.value,
    estimateSize: () => ROW_HEIGHT,
    overscan: 20,
  }))
);

const virtualItems = computed(() => rowVirtualizer.value.getVirtualItems());
const totalSize = computed(() => rowVirtualizer.value.getTotalSize());
</script>

<template>
  <div class="resource-table-wrapper">
    <!-- Header -->
    <div class="rt-header">
      <div
        v-for="header in table.getFlatHeaders()"
        :key="header.id"
        class="rt-th"
        :style="{ width: `${header.column.getSize()}px` }"
        :class="{ sortable: header.column.getCanSort() }"
        @click="header.column.getToggleSortingHandler()?.($event)"
      >
        {{ typeof header.column.columnDef.header === 'string' ? header.column.columnDef.header : '' }}
        <span
          v-if="header.column.getIsSorted() === 'asc'"
          class="sort-icon"
        >▲</span>
        <span
          v-else-if="header.column.getIsSorted() === 'desc'"
          class="sort-icon"
        >▼</span>
      </div>
    </div>

    <!-- Body (virtual scroll) -->
    <div
      ref="parentRef"
      class="rt-body"
    >
      <p
        v-if="loading"
        class="rt-status"
      >
        {{ t('resource.loading') }}
      </p>
      <p
        v-else-if="tableRows.length === 0"
        class="rt-status"
      >
        {{ t('resource.noRows') }}
      </p>
      <template v-else>
        <!-- Spacer that sizes the scroll area -->
        <div :style="{ height: `${totalSize}px`, position: 'relative' }">
          <div
            v-for="vrow in virtualItems"
            :key="vrow.index"
            class="rt-row"
            :style="{ transform: `translateY(${vrow.start}px)`, height: `${ROW_HEIGHT}px` }"
            tabindex="0"
            @click="emit('rowClick', tableRows[vrow.index]!.original)"
            @keydown.enter="emit('rowClick', tableRows[vrow.index]!.original)"
          >
            <div
              v-for="cell in tableRows[vrow.index]!.getAllCells()"
              :key="cell.id"
              class="rt-td"
              :style="{ width: `${cell.column.getSize()}px` }"
            >
              {{ cell.getValue() }}
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.resource-table-wrapper {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  font-family: var(--font-family);
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
}

.rt-header {
  display: flex;
  background: var(--color-bg-elevated);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
  user-select: none;
}

.rt-th {
  padding: 0 var(--space-3);
  height: 28px;
  display: flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  white-space: nowrap;
  overflow: hidden;
}

.rt-th.sortable {
  cursor: pointer;
}

.rt-th.sortable:hover {
  color: var(--color-text-primary);
}

.sort-icon {
  font-size: 9px;
  opacity: 0.7;
}

.rt-body {
  flex: 1;
  overflow-y: auto;
  overflow-x: auto;
}

.rt-status {
  padding: var(--space-6) var(--space-4);
  color: var(--color-text-secondary);
  text-align: center;
}

.rt-row {
  display: flex;
  align-items: center;
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  cursor: pointer;
  border-bottom: 1px solid var(--color-border-subtle);
  transition: background 80ms ease;
}

.rt-row:hover,
.rt-row:focus {
  background: var(--color-bg-hover);
  outline: none;
}

.rt-td {
  padding: 0 var(--space-3);
  height: 100%;
  display: flex;
  align-items: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex-shrink: 0;
}
</style>
