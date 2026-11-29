import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router';
import ClustersView from '../views/ClustersView.vue';
import SettingsView from '../views/SettingsView.vue';
import ResourcesView from '../views/ResourcesView.vue';
import EventsView from '../views/EventsView.vue';
import HelmView from '../views/HelmView.vue';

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
    { path: '/resources', component: ResourcesView },
    { path: '/events', component: EventsView },
    { path: '/helm', component: HelmView },
    { path: '/settings', component: SettingsView },
    ...devRoutes,
  ],
});
