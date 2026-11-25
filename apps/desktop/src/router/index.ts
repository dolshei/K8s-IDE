import { createRouter, createWebHashHistory } from 'vue-router';
import ClustersView from '../views/ClustersView.vue';

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/clusters' },
    { path: '/clusters', component: ClustersView },
  ],
});
