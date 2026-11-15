import type { Router } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useUserStore } from '@/stores/user'
import { hasRole } from '@/enums/role'

const APP_NAME = 'Koharu'

export function setupRouterGuards(router: Router) {
  router.beforeEach(async (to) => {
    const auth = useAuthStore()
    const user = useUserStore()

    if (!auth.isAuthenticated) {
      user.clearUser()
    } else {
      try {
        await user.ensureLoaded()
      } catch {
        // 刷新失败时由 request 层统一清理登录态
      }
    }

    if (to.meta.requiresAuth && !auth.isAuthenticated) {
      return {
        name: 'login',
        query: { redirect: to.fullPath }
      }
    }

    if (to.meta.guestOnly && auth.isAuthenticated) {
      return { name: 'albums' }
    }

    if (to.meta.requiresRole && !auth.isAuthenticated) {
      return {
        name: 'login',
        query: { redirect: to.fullPath }
      }
    }

    if (to.meta.requiresRole) {
      if (!user.role) {
        try {
          await user.ensureLoaded(true)
        } catch {
          /* ignore */
        }
      }
      if (!hasRole(user.role, to.meta.requiresRole)) {
        return {
          name: 'forbidden',
          query: { from: to.fullPath }
        }
      }
    }
  })

  router.afterEach((to) => {
    const title = to.meta.title
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME
  })
}
