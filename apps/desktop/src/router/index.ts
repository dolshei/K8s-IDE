import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router';
import ClustersView from '../views/ClustersView.vue';
import SettingsView from '../views/SettingsView.vue';
import ResourcesView from '../views/ResourcesView.vue';
import PortForwardView from '../views/PortForwardView.vue';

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
    { path: '/portforward', component: PortForwardView },
    { path: '/settings', component: SettingsView },
    ...devRoutes,
  ],
});
