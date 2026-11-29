import { defineStore } from 'pinia';
import { ref } from 'vue';
import { helmApi } from '../api';
import type { HelmRelease, HelmInstallParams, HelmUpgradeParams } from '../api/helm';

export type HelmLoadState = 'idle' | 'loading' | 'ready' | 'error';

export const useHelmStore = defineStore('helm', () => {
  const releases = ref<HelmRelease[]>([]);
  const loadState = ref<HelmLoadState>('idle');
  const errorMessage = ref<string | null>(null);
  const activeClusterId = ref<string | null>(null);
  const activeNamespace = ref<string | null>(null);

  async function load(clusterId: string, namespace: string | null) {
    activeClusterId.value = clusterId;
    activeNamespace.value = namespace;
    loadState.value = 'loading';
    errorMessage.value = null;
    try {
      releases.value = await helmApi.helmList(clusterId, namespace);
      loadState.value = 'ready';
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : String(err);
      loadState.value = 'error';
    }
  }

  async function install(params: HelmInstallParams): Promise<HelmRelease> {
    const release = await helmApi.helmInstall(params);
    await load(params.clusterId, activeNamespace.value);
    return release;
  }

  async function uninstall(namespace: string, releaseName: string): Promise<void> {
    if (!activeClusterId.value) throw new Error('no active cluster');
    await helmApi.helmUninstall(activeClusterId.value, namespace, releaseName);
    releases.value = releases.value.filter(
      (r) => !(r.namespace === namespace && r.name === releaseName),
    );
  }

  async function upgrade(params: HelmUpgradeParams): Promise<HelmRelease> {
    const release = await helmApi.helmUpgrade(params);
    const idx = releases.value.findIndex(
      (r) => r.namespace === release.namespace && r.name === release.name,
    );
    if (idx >= 0) {
      releases.value[idx] = release;
    } else {
      releases.value.push(release);
    }
    return release;
  }

  function clear() {
    releases.value = [];
    loadState.value = 'idle';
    errorMessage.value = null;
    activeClusterId.value = null;
    activeNamespace.value = null;
  }

  return {
    releases,
    loadState,
    errorMessage,
    activeClusterId,
    activeNamespace,
    load,
    install,
    uninstall,
    upgrade,
    clear,
  };
});
