<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { PhArrowRight, PhCheckCircle, PhClock, PhXCircle } from '@phosphor-icons/vue'
import AlbumManager from '@/components/album/AlbumManager.vue'
import ImageUploadPanel from '@/components/studio/ImageUploadPanel.vue'
import TagManager from '@/components/studio/TagManager.vue'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'
import { getMyImages } from '@/api/image'
import { ImageStatus } from '@/enums/status'
import { hasRole, Role } from '@/enums/role'
import { useUserStore } from '@/stores/user'

const userStore = useUserStore()

const counts = ref({ approved: 0, pending: 0, rejected: 0 })
const statsLoading = ref(true)

const canManageTags = computed(() => hasRole(userStore.role, Role.MODERATOR))

async function loadStats() {
  statsLoading.value = true
  try {
    const results = await Promise.allSettled([
      getMyImages({ page: 1, limit: 1, status: ImageStatus.APPROVED }),
      getMyImages({ page: 1, limit: 1, status: ImageStatus.PENDING }),
      getMyImages({ page: 1, limit: 1, status: ImageStatus.REJECTED })
    ])
    const total = (index: number) =>
      results[index]?.status === 'fulfilled' ? results[index].value.total : 0
    counts.value = {
      approved: total(0),
      pending: total(1),
      rejected: total(2)
    }
  } finally {
    statsLoading.value = false
  }
}

onMounted(loadStats)
</script>

<template>
  <div class="space-y-4">
    <AppPageHeader
      title="创作中心"
      description="上传图片、创建图库并维护标签。图片通过审核后才会公开展示。"
    >
      <template #actions>
        <RouterLink :to="{ name: 'my-submissions' }" class="btn btn-outline btn-sm">
          我的投稿
          <PhArrowRight :size="13" />
        </RouterLink>
      </template>
    </AppPageHeader>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <RouterLink
        :to="{ name: 'my-submissions' }"
        class="surface flex items-center gap-3 px-4 py-3 transition hover:border-line-strong"
      >
        <span class="grid size-9 place-items-center rounded-lg bg-success-soft text-success">
          <PhCheckCircle :size="18" />
        </span>
        <div>
          <p class="text-[11px] text-muted">已通过</p>
          <p class="text-lg font-semibold leading-tight tabular-nums text-ink">
            {{ statsLoading ? '—' : counts.approved }}
          </p>
        </div>
      </RouterLink>

      <RouterLink
        :to="{ name: 'my-images-pending' }"
        class="surface flex items-center gap-3 px-4 py-3 transition hover:border-line-strong"
      >
        <span class="grid size-9 place-items-center rounded-lg bg-warning-soft text-warning">
          <PhClock :size="18" />
        </span>
        <div>
          <p class="text-[11px] text-muted">待审核</p>
          <p class="text-lg font-semibold leading-tight tabular-nums text-ink">
            {{ statsLoading ? '—' : counts.pending }}
          </p>
        </div>
      </RouterLink>

      <RouterLink
        :to="{ name: 'my-images-rejected' }"
        class="surface flex items-center gap-3 px-4 py-3 transition hover:border-line-strong"
      >
        <span class="grid size-9 place-items-center rounded-lg bg-danger-soft text-danger">
          <PhXCircle :size="18" />
        </span>
        <div>
          <p class="text-[11px] text-muted">未通过</p>
          <p class="text-lg font-semibold leading-tight tabular-nums text-ink">
            {{ statsLoading ? '—' : counts.rejected }}
          </p>
        </div>
      </RouterLink>
    </div>

    <ImageUploadPanel />
    <AlbumManager />
    <TagManager v-if="canManageTags" />
  </div>
</template>
