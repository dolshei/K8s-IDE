<script setup lang="ts">
import { onMounted, onUnmounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterView, RouterLink, useRouter } from 'vue-router';
import {
  useCommandPaletteHotkey,
  CommandPalette,
  KeyboardHelp,
} from './features/navigation';
import TerminalPanel from './features/terminal/TerminalPanel.vue';
import { CrashReportBanner } from './features/crash-report';
import { UpdateBanner } from './features/updater';
import ClusterGate from './features/clusters/ClusterGate.vue';
import ActiveClusterIndicator from './features/clusters/ActiveClusterIndicator.vue';
import type { PaletteItem } from './features/navigation';
import { parseResourceWindowParams } from './features/resource-window';
import ResourceWindowView from './features/resource-window/ResourceWindowView.vue';

const { t } = useI18n();

import { useSettingsStore } from './stores/settings';
import { useClusterStore } from './stores/cluster';
import { clusterApi } from './api';
import type { ClusterStatusChanged } from './api/cluster';
import type { Event } from '@tauri-apps/api/event';

const navItems = [
  { to: '/clusters', label: 'nav.clusters', icon: '⬡' },
  { to: '/workloads', label: 'nav.workloads', icon: '⚙' },
  { to: '/network', label: 'nav.network', icon: '⬡' },
  { to: '/storage', label: 'nav.storage', icon: '⬡' },
  { to: '/config', label: 'nav.config', icon: '⬡' },
  { to: '/portforward', label: 'nav.portforward', icon: '⇌' },
  { to: '/events', label: 'nav.events', icon: '◉' },
  { to: '/helm', label: 'nav.helm', icon: '⎈' },
] as const;

const settingsStore = useSettingsStore();
useCommandPaletteHotkey();

const router = useRouter();
const paletteItems = computed<PaletteItem[]>(() => [
  { id: 'nav-clusters', label: t('nav.clusters'), category: 'Navigation', action: () => router.push('/clusters') },
  { id: 'nav-workloads', label: t('nav.workloads'), category: 'Navigation', action: () => router.push('/workloads') },
  { id: 'nav-network', label: t('nav.network'), category: 'Navigation', action: () => router.push('/network') },
  { id: 'nav-storage', label: t('nav.storage'), category: 'Navigation', action: () => router.push('/storage') },
  { id: 'nav-config', label: t('nav.config'), category: 'Navigation', action: () => router.push('/config') },
  { id: 'nav-portforward', label: t('nav.portforward'), category: 'Navigation', action: () => router.push('/portforward') },
  { id: 'nav-events', label: t('nav.events'), category: 'Navigation', action: () => router.push('/events') },
  { id: 'nav-helm', label: t('nav.helm'), category: 'Navigation', action: () => router.push('/helm') },
  { id: 'nav-settings', label: t('nav.settings'), category: 'Navigation', action: () => router.push('/settings') },
]);

const clusterStore = useClusterStore();
let unlistenStatus: (() => void) | null = null;

/** Set when this window was opened to show one resource; it then skips the app shell. */
const resourceWindowRef = parseResourceWindowParams(window.location.search);

onMounted(async () => {
  // A resource window must not reconnect clusters: the main window owns that.
  if (resourceWindowRef) return;
  unlistenStatus = await clusterApi.clusterEvents.statusChanged.listen(
    (event: Event<ClusterStatusChanged>) => {
      clusterStore.handleStatusChanged(event.payload.id, event.payload.status);
    },
  );
  // Reconnect the last used cluster after the status listener is in place.
  // Not awaited: a slow or failing connection must never hold up the app.
  if (settingsStore.autoConnect) void clusterStore.autoConnectLastUsed();
});

onUnmounted(() => {
  if (unlistenStatus) unlistenStatus();
});
</script>

<template>
  <ResourceWindowView
    v-if="resourceWindowRef"
    :resource-ref="resourceWindowRef"
  />
  <div
    v-else
    class="app-shell"
  >
    <nav
      class="sidebar"
      role="navigation"
      :aria-label="t('app.name')"
    >
      <div class="sidebar-header">
        <span class="app-name">{{ t('app.name') }}</span>
      </div>
      <ActiveClusterIndicator />
      <ul
        class="nav-list"
        role="list"
      >
        <li
          v-for="item in navItems"
          :key="item.to"
        >
          <RouterLink
            :to="item.to"
            class="nav-item"
          >
            <span
              class="nav-icon"
              aria-hidden="true"
            >{{ item.icon }}</span>
            <span class="nav-label">{{ t(item.label) }}</span>
          </RouterLink>
        </li>
      </ul>
      <div class="sidebar-footer">
        <RouterLink
          to="/settings"
          class="nav-item"
        >
          <span
            class="nav-icon"
            aria-hidden="true"
          >⚙</span>
          <span class="nav-label">{{ t('nav.settings') }}</span>
        </RouterLink>
      </div>
    </nav>
    <div class="main-area">
      <UpdateBanner />
      <CrashReportBanner />
      <main class="main-content">
        <RouterView v-slot="{ Component, route }">
          <ClusterGate
            v-if="route.meta.requiresCluster"
            v-slot="{ clusterId }"
          >
            <!-- Remount the screen when the active cluster changes. -->
            <component
              :is="Component"
              :key="clusterId"
            />
          </ClusterGate>
          <component
            :is="Component"
            v-else
          />
        </RouterView>
      </main>
      <TerminalPanel />
    </div>
    <CommandPalette :items="paletteItems" />
    <KeyboardHelp />
  </div>
</template>

<style>
@import '@kide/ui/src/tokens.css';

[data-theme='light'] {
  --color-bg-base: #f4f5f9;
  --color-bg-surface: #ffffff;
  --color-bg-elevated: #edeef5;
  --color-bg-hover: #e2e4f0;
  --color-border: #c8cce0;
  --color-border-subtle: #dfe1ee;
  --color-text-primary: #1a1d2e;
  --color-text-secondary: #4a5070;
  --color-text-disabled: #9aa3c2;
  --color-accent: #3b68d8;
  --color-accent-hover: #2a57c8;
  --color-accent-active: #1a47b8;
  --color-success: #2e7d55;
  --color-warning: #b87415;
  --color-error: #c0393a;
  --color-info: #3b68d8;
}

*,
*::before,
*::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

html,
body,
#app {
  height: 100%;
  background: var(--color-bg-base);
  color: var(--color-text-primary);
  font-family: var(--font-family);
  font-size: var(--font-size-base);
  -webkit-font-smoothing: antialiased;
}
</style>

<style scoped>
.app-shell {
  display: flex;
  height: 100%;
}

.sidebar {
  width: var(--sidebar-width);
  background: var(--color-bg-surface);
  border-right: 1px solid var(--color-border);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
}

.sidebar-header {
  padding: var(--space-4) var(--space-4);
  border-bottom: 1px solid var(--color-border-subtle);
}

.app-name {
  font-size: var(--font-size-md);
  font-weight: 600;
  color: var(--color-text-primary);
  letter-spacing: 0.02em;
}

.nav-list {
  list-style: none;
  padding: var(--space-2) 0;
  flex: 1;
}

.sidebar-footer {
  padding: var(--space-2) 0;
  border-top: 1px solid var(--color-border-subtle);
}

.nav-item {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-4);
  color: var(--color-text-secondary);
  text-decoration: none;
  font-size: var(--font-size-base);
  border-radius: 0;
  transition: background var(--transition-fast), color var(--transition-fast);
}

.nav-item:hover {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.nav-item.router-link-active {
  background: var(--color-bg-elevated);
  color: var(--color-accent);
}

.nav-icon {
  font-size: 14px;
  width: 18px;
  text-align: center;
}

.nav-label {
  flex: 1;
}

.main-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  background: var(--color-bg-base);
}

.main-content {
  flex: 1;
  overflow: auto;
}
</style>
