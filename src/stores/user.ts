import { defineStore } from 'pinia'
import { getCurrentUser } from '@/api/users'
import { useAuthStore } from '@/stores/auth'
import type { AuthUser } from '@/api/types'

const USER_KEY = 'user:info'

interface UserState {
  userInfo: AuthUser | null
  loaded: boolean
}

export const useUserStore = defineStore('user', {
  state: (): UserState => ({
    userInfo: cacheGet(),
    loaded: false
  }),

  getters: {
    isLoggedIn: (state) => !!state.userInfo,
    userId: (state) => state.userInfo?.id ?? '',
    username: (state) => state.userInfo?.username ?? '',
    role: (state) => state.userInfo?.role ?? null,
    reviewExempt: (state) => state.userInfo?.reviewExempt ?? false
  },

  actions: {
    setUserInfo(userInfo: AuthUser) {
      const next: AuthUser = { ...userInfo }
      if (next.reviewExempt === undefined) {
        next.reviewExempt =
          this.userInfo?.id === next.id ? this.userInfo.reviewExempt : false
      }
      this.userInfo = next
      cacheSet(next)
    },

    clearUser() {
      this.userInfo = null
      this.loaded = false
      cacheRemove()
    },

    async ensureLoaded(force = false) {
      const auth = useAuthStore()
      if (!auth.isAuthenticated) {
        if (this.userInfo) this.clearUser()
        return
      }
      if (this.userInfo && !force && this.loaded) return

      const me = await getCurrentUser()
      this.setUserInfo({
        id: me.id,
        username: me.username,
        role: me.role,
        reviewExempt: me.reviewExempt
      })
      this.loaded = true
    },

    logout() {
      useAuthStore().clearTokens()
      this.clearUser()
    }
  }
})

function cacheGet(): AuthUser | null {
  try {
    const raw = localStorage.getItem(`app:${USER_KEY}`)
    return raw ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

function cacheSet(value: AuthUser) {
  try {
    localStorage.setItem(`app:${USER_KEY}`, JSON.stringify(value))
  } catch {
    /* 私密模式下忽略 */
  }
}

function cacheRemove() {
  try {
    localStorage.removeItem(`app:${USER_KEY}`)
  } catch {
    /* ignore */
  }
}
