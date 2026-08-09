import { createRouter, createWebHashHistory } from 'vue-router'

import { authReady, initializeAuth, isAuthenticated } from './lib/auth'

export const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('./views/HomeView.vue'),
    },
    {
      path: '/login',
      name: 'login',
      meta: { public: true },
      component: () => import('./views/LoginView.vue'),
    },
    {
      path: '/articles/:id',
      name: 'editor',
      component: () => import('./views/EditorView.vue'),
    },
    {
      path: '/archive',
      name: 'archive',
      component: () => import('./views/ArchiveView.vue'),
    },
    {
      path: '/trash',
      name: 'trash',
      component: () => import('./views/TrashView.vue'),
    },
    {
      path: '/gallery',
      name: 'gallery',
      component: () => import('./views/GalleryView.vue'),
    },
    {
      path: '/stats',
      name: 'stats',
      component: () => import('./views/StatsView.vue'),
    },
    {
      path: '/settings/theme',
      name: 'theme',
      component: () => import('./views/ThemeView.vue'),
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})

let authPromise: Promise<void> | null = null

router.beforeEach(async (to) => {
  if (!authReady.value) {
    authPromise ??= initializeAuth()
    await authPromise
  }

  if (to.meta.public) {
    return isAuthenticated.value ? { name: 'home' } : true
  }

  if (!isAuthenticated.value) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  return true
})
