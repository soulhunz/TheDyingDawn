const routes = [
  {
    path: '/',
    component: () => import('@/layouts/MainLayout.vue'),
    children: [
      { path: '', name: 'home', component: () => import('@/pages/HomePage.vue') },
      { path: 'characters', name: 'characters', component: () => import('@/pages/CharactersPage.vue') },
      { path: 'codex', name: 'codex', component: () => import('@/pages/CodexPage.vue') }
    ]
  },
  {
    // the game table uses its own full-screen layout
    path: '/table',
    name: 'table',
    component: () => import('@/pages/TablePage.vue')
  },
  {
    path: '/:catchAll(.*)*',
    redirect: '/'
  }
]

export default routes
