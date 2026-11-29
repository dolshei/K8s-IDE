import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router';
import ClustersView from '../views/ClustersView.vue';
import SettingsView from '../views/SettingsView.vue';
import ResourcesView from '../views/ResourcesView.vue';
import PortForwardView from '../views/PortForwardView.vue';
import EventsView from '../views/EventsView.vue';
import HelmView from '../views/HelmView.vue';
import { RESOURCE_CATEGORIES } from '../features/resources/categories';

declare module 'vue-router' {
  interface RouteMeta {
    /** Screen needs a registered cluster; without one a registration notice is shown instead. */
    requiresCluster?: boolean;
  }
}

const requiresCluster = { requiresCluster: true } as const;

const devRoutes: RouteRecordRaw[] = import.meta.env.DEV
  ? [
      {
        path: '/dev-demo',
        component: () => import('../dev-demo/DevDemoView.vue'),
      },
    ]
  : [];

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/clusters' },
    { path: '/clusters', component: ClustersView },
    { path: '/resources', component: ResourcesView, meta: requiresCluster },
    ...RESOURCE_CATEGORIES.map(
      (category): RouteRecordRaw => ({
        path: `/${category}`,
        component: ResourcesView,
        props: { category },
        meta: requiresCluster,
      }),
    ),
    { path: '/portforward', component: PortForwardView, meta: requiresCluster },
    { path: '/events', component: EventsView, meta: requiresCluster },
    { path: '/helm', component: HelmView, meta: requiresCluster },
    { path: '/settings', component: SettingsView },
    ...devRoutes,
  ],
});
