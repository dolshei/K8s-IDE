import { computed, type Ref } from 'vue';
import type { ResourceObject } from '../../api/resource';
import type { ParsedSearch } from './useNavigationStore';

/** Returns a filtered subset of rows based on namespace + search criteria. */
export function useResourceFilter(
  rows: Ref<ResourceObject[]>,
  selectedNamespaces: Ref<string[]>,
  parsedSearch: Ref<ParsedSearch>,
) {
  return computed<ResourceObject[]>(() => {
    let result = rows.value;

    // Namespace filter — empty selection = all namespaces
    if (selectedNamespaces.value.length > 0) {
      const nsSet = new Set(selectedNamespaces.value);
      result = result.filter((r) => nsSet.has(r.namespace ?? ''));
    }

    const { nameFilter, labelSelectors } = parsedSearch.value;

    // Name filter
    if (nameFilter) {
      const lc = nameFilter.toLowerCase();
      result = result.filter((r) => r.name.toLowerCase().includes(lc));
    }

    // Label selector filter
    const labelEntries = Object.entries(labelSelectors);
    if (labelEntries.length > 0) {
      result = result.filter((r) => {
        try {
          const obj = JSON.parse(r.rawJson) as {
            metadata?: { labels?: Record<string, string> };
          };
          const labels = obj.metadata?.labels ?? {};
          return labelEntries.every(([k, v]) => labels[k] === v);
        } catch {
          return false;
        }
      });
    }

    return result;
  });
}
