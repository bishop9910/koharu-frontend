<script setup lang="ts">
import { computed } from 'vue'
import { PhArrowUpRight, PhLockSimple } from '@phosphor-icons/vue'
import { useLibraryStore } from '@/stores/library'
import { hasRole, Role } from '@/enums/role'
import { useUserStore } from '@/stores/user'

const libraryStore = useLibraryStore()
const userStore = useUserStore()

const visible = computed(() => libraryStore.loaded && libraryStore.status && !libraryStore.status.unlocked)
const canManage = computed(() => hasRole(userStore.role, Role.ADMIN))
</script>

<template>
  <div
    v-if="visible"
    class="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-warning/25 bg-warning-soft px-4 py-3 text-sm text-[#6b4a1c]"
  >
    <PhLockSimple :size="18" weight="bold" class="shrink-0" />
    <p class="min-w-0 flex-1">
      图库正处于锁定状态，图片与下载暂不可用。管理员解锁后会立即恢复。
    </p>
    <RouterLink
      v-if="canManage"
      :to="{ name: 'admin-library' }"
      class="inline-flex items-center gap-1 rounded-md border border-warning/30 bg-white/60 px-2.5 py-1.5 text-xs font-medium transition hover:bg-white"
    >
      前往解锁
      <PhArrowUpRight :size="13" weight="bold" />
    </RouterLink>
  </div>
</template>
