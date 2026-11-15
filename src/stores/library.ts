import { defineStore } from 'pinia'
import { getLibraryStatus } from '@/api/library'
import type { LibraryStatus } from '@/api/types'

interface LibraryState {
  status: LibraryStatus | null
  loading: boolean
  loaded: boolean
}

export const useLibraryStore = defineStore('library', {
  state: (): LibraryState => ({
    status: null,
    loading: false,
    loaded: false
  }),

  getters: {
    unlocked: (state) => state.status?.unlocked ?? true,
    locked: (state) => (state.status ? !state.status.unlocked : false),
    recoveryKeyConfigured: (state) => Boolean(state.status?.recoveryKeyConfigured),
    rotationRunning: (state) => state.status?.rotation.status === 'running'
  },

  actions: {
    setStatus(status: LibraryStatus) {
      this.status = status
      this.loaded = true
    },

    async ensure(force = false) {
      if (this.loading) return
      if (this.loaded && !force) return

      this.loading = true
      try {
        this.setStatus(await getLibraryStatus())
      } catch {
        // 公开状态接口失败时不阻断页面
      } finally {
        this.loading = false
      }
    },

    async refresh() {
      await this.ensure(true)
    }
  }
})
