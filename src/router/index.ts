import { createRouter, createWebHistory } from 'vue-router'
import { Role } from '@/enums/role'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, top: 80, behavior: 'smooth' }
    return { top: 0 }
  },
  routes: [
    {
      path: '/',
      redirect: '/gallery'
    },
    {
      path: '/',
      component: () => import('@/components/layout/PublicLayout.vue'),
      children: [
        {
          path: 'gallery',
          name: 'albums',
          component: () => import('@/view/home/AlbumsView.vue'),
          meta: { title: '图库' }
        },
        {
          path: 'gallery/favorites',
          name: 'favorites',
          component: () => import('@/view/home/AlbumsView.vue'),
          meta: { title: '我的收藏', requiresAuth: true }
        },
        {
          path: 'gallery/liked',
          name: 'liked',
          component: () => import('@/view/home/AlbumsView.vue'),
          meta: { title: '我点赞的', requiresAuth: true }
        },
        {
          path: 'albums/:id',
          name: 'album-detail',
          component: () => import('@/view/home/AlbumDetailView.vue'),
          meta: { title: '图集' }
        }
      ]
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/view/auth/LoginView.vue'),
      meta: { guestOnly: true, title: '登录' }
    },
    {
      path: '/register',
      name: 'register',
      alias: '/registe',
      component: () => import('@/view/auth/RegisterView.vue'),
      meta: { guestOnly: true, title: '注册' }
    },
    {
      path: '/profile',
      component: () => import('@/view/profile/ProfileLayout.vue'),
      redirect: '/profile/me',
      meta: { requiresAuth: true },
      children: [
        {
          path: 'me',
          name: 'profile',
          component: () => import('@/view/profile/ProfileView.vue'),
          meta: { title: '个人资料' }
        },
        {
          path: 'studio',
          name: 'studio',
          component: () => import('@/view/profile/StudioView.vue'),
          meta: { title: '创作中心' }
        },
        {
          path: 'submissions',
          name: 'my-submissions',
          component: () => import('@/view/profile/images/MySubmissionsView.vue'),
          meta: { title: '我的投稿' }
        },
        {
          path: 'images/pending',
          name: 'my-images-pending',
          component: () => import('@/view/profile/images/PendingImagesView.vue'),
          meta: { title: '待审核投稿' }
        },
        {
          path: 'images/rejected',
          name: 'my-images-rejected',
          component: () => import('@/view/profile/images/RejectedImagesView.vue'),
          meta: { title: '未通过投稿' }
        },
        {
          path: 'avatar',
          name: 'avatar',
          component: () => import('@/view/profile/AvatarView.vue'),
          meta: { title: '我的头像' }
        },
        {
          path: 'password',
          name: 'password',
          component: () => import('@/view/profile/PasswordView.vue'),
          meta: { title: '修改密码' }
        },
        {
          path: 'sessions',
          name: 'sessions',
          component: () => import('@/view/profile/SessionsView.vue'),
          meta: { title: '登录设备' }
        },
        {
          path: 'delete',
          name: 'delete-account',
          component: () => import('@/view/profile/DeleteAccountView.vue'),
          meta: { title: '删除账号' }
        },
        { path: 'images/approved', redirect: '/profile/submissions' },
        { path: 'deleteUser', redirect: '/profile/delete' },
        { path: 'approved', redirect: '/profile/submissions' },
        { path: 'pending', redirect: '/profile/images/pending' },
        { path: 'rejected', redirect: '/profile/images/rejected' },
        { path: 'approvedAvators', redirect: '/profile/avatar' },
        { path: 'pendingAvators', redirect: '/profile/avatar' },
        { path: 'rejectedAvators', redirect: '/profile/avatar' }
      ]
    },
    {
      path: '/admin',
      component: () => import('@/view/admin/AdminLayout.vue'),
      redirect: '/admin/overview',
      meta: { requiresAuth: true, requiresRole: Role.MODERATOR },
      children: [
        {
          path: 'overview',
          name: 'admin-dashboard',
          component: () => import('@/view/admin/AdminDashboardView.vue'),
          meta: { title: '管理台' }
        },
        {
          path: 'review',
          name: 'admin-review',
          component: () => import('@/view/admin/ReviewCenterView.vue'),
          meta: { title: '审核中心' }
        },
        {
          path: 'users',
          name: 'admin-users',
          component: () => import('@/view/admin/UserAdminView.vue'),
          meta: { title: '用户管理' }
        },
        {
          path: 'tags',
          name: 'admin-tags',
          component: () => import('@/view/admin/TagAdminView.vue'),
          meta: { title: '标签管理' }
        },
        {
          path: 'library',
          name: 'admin-library',
          component: () => import('@/view/admin/LibraryAdminView.vue'),
          meta: { title: '图库密钥', requiresRole: Role.ADMIN }
        },
        {
          path: 'exemptions',
          name: 'admin-exemptions',
          component: () => import('@/view/admin/ExemptionAdminView.vue'),
          meta: { title: '自审赦免', requiresRole: Role.ADMIN }
        },
        {
          path: 'audit',
          name: 'admin-audit',
          component: () => import('@/view/admin/AuditLogView.vue'),
          meta: { title: '审计日志', requiresRole: Role.ADMIN }
        }
      ]
    },
    {
      path: '/403',
      name: 'forbidden',
      component: () => import('@/view/system/ForbiddenView.vue'),
      meta: { title: '无权访问' }
    },
    {
      path: '/404',
      name: 'not-found',
      component: () => import('@/view/system/NotFoundView.vue'),
      meta: { title: '页面不存在' }
    },
    // 旧地址兼容
    { path: '/home', redirect: '/gallery' },
    { path: '/home/albums', redirect: '/gallery' },
    { path: '/home/albums/:id', redirect: (to) => `/albums/${String(to.params.id ?? '')}` },
    { path: '/home/favorites', redirect: '/gallery/favorites' },
    { path: '/home/liked', redirect: '/gallery/liked' },
    { path: '/home/tags', redirect: '/gallery' },
    { path: '/home/gallery', redirect: '/gallery' },
    { path: '/home/image', redirect: '/gallery' },
    { path: '/home/a', redirect: '/gallery' },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found-catch',
      component: () => import('@/view/system/NotFoundView.vue'),
      meta: { title: '页面不存在' }
    }
  ]
})

export default router
