import { defineStore } from 'pinia'
import { getAlbumReports } from '@/api/album-reports'
import { getPendingAlbumReviews } from '@/api/album-reviews'
import { getPendingAvatars } from '@/api/avatars'
import { getPendingImages } from '@/api/image'

interface AdminCounts {
  images: number
  albums: number
  reports: number
  avatars: number
}

interface AdminState {
  counts: AdminCounts
  loading: boolean
  loadedAt: number
}

export const useAdminStore = defineStore('admin', {
  state: (): AdminState => ({
    counts: { images: 0, albums: 0, reports: 0, avatars: 0 },
    loading: false,
    loadedAt: 0
  }),

  getters: {
    pendingTotal: (state) =>
      state.counts.images + state.counts.albums + state.counts.reports + state.counts.avatars
  },

  actions: {
    async load(force = false) {
      if (this.loading) return
      if (!force && Date.now() - this.loadedAt < 30_000) return

      this.loading = true
      const [images, albums, reports, avatars] = await Promise.allSettled([
        getPendingImages({ limit: 1 }),
        getPendingAlbumReviews({ limit: 1 }),
        getAlbumReports({ status: 'pending', limit: 1 }),
        getPendingAvatars({ limit: 1 })
      ])

      this.counts = {
        images: images.status === 'fulfilled' ? images.value.total : this.counts.images,
        albums: albums.status === 'fulfilled' ? albums.value.total : this.counts.albums,
        reports: reports.status === 'fulfilled' ? reports.value.total : this.counts.reports,
        avatars: avatars.status === 'fulfilled' ? avatars.value.total : this.counts.avatars
      }
      this.loadedAt = Date.now()
      this.loading = false
    }
  }
})
