<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  PhArrowUpRight,
  PhCheckCircle,
  PhClockCounterClockwise,
  PhFlag,
  PhImage,
  PhImages,
  PhKey,
  PhListChecks,
  PhLockSimple,
  PhScroll,
  PhSealCheck,
  PhShieldCheck,
  PhSpinnerGap,
  PhTag,
  PhUserCircle,
  PhUsers
} from '@phosphor-icons/vue'
import { getPendingImages } from '@/api/image'
import type { PendingImage } from '@/api/types'
import { useAdminStore } from '@/stores/admin'
import { useLibraryStore } from '@/stores/library'
import { useUserStore } from '@/stores/user'
import { hasRole, Role, ROLE_LABEL } from '@/enums/role'
import { getErrorMessage } from '@/utils/format'
import { imagePreviewUrl } from '@/utils/media'
import LoadingBlock from '@/components/ui/LoadingBlock.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'

const adminStore = useAdminStore()
const libraryStore = useLibraryStore()
const userStore = useUserStore()

const recentImages = ref<PendingImage[]>([])
const loadingRecent = ref(true)
const recentError = ref('')

const isAdmin = computed(() => hasRole(userStore.role, Role.ADMIN))

const queues = computed(() => [
  {
    key: 'images',
    label: '图片',
    description: '单图待审核',
    count: adminStore.counts.images,
    icon: PhImage,
    to: { name: 'admin-review', query: { tab: 'images' } }
  },
  {
    key: 'albums',
    label: '图集',
    description: '整集评审',
    count: adminStore.counts.albums,
    icon: PhImages,
    to: { name: 'admin-review', query: { tab: 'albums' } }
  },
  {
    key: 'reports',
    label: '举报',
    description: '待处理举报',
    count: adminStore.counts.reports,
    icon: PhFlag,
    to: { name: 'admin-review', query: { tab: 'reports' } }
  },
  {
    key: 'avatars',
    label: '头像',
    description: '头像待审核',
    count: adminStore.counts.avatars,
    icon: PhUserCircle,
    to: { name: 'admin-review', query: { tab: 'avatars' } }
  }
])

async function loadRecent() {
  loadingRecent.value = true
  recentError.value = ''
  try {
    const result = await getPendingImages({ page: 1, limit: 6 })
    recentImages.value = result.data
  } catch (err) {
    recentError.value = getErrorMessage(err, '加载待审图片失败')
  } finally {
    loadingRecent.value = false
  }
}

onMounted(() => {
  void adminStore.load(true)
  void libraryStore.ensure()
  void loadRecent()
})
</script>

<template>
  <div class="space-y-6">
    <section class="surface overflow-hidden">
      <div class="relative px-6 py-7 sm:px-8">
        <div class="absolute inset-y-0 right-0 hidden w-1/2 bg-gradient-to-l from-accent-soft/70 to-transparent sm:block" />
        <div class="relative">
          <div class="mb-2 inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 text-[11px] text-muted">
            <PhShieldCheck :size="13" class="text-accent" />
            {{ userStore.role ? ROLE_LABEL[userStore.role] : '审核员' }}工作台
          </div>
          <h2 class="text-2xl font-semibold tracking-tight text-ink">
            {{ adminStore.pendingTotal > 0 ? '今天有需要处理的审核' : '待办已经清空' }}
          </h2>
          <p class="mt-1.5 max-w-xl text-sm leading-6 text-muted">
            {{
              adminStore.pendingTotal > 0
                ? `共有 ${adminStore.pendingTotal} 项待处理，建议先清理举报与图集评审，再处理单图与头像。`
                : '目前没有积压的审核任务，可以去看看最近的投稿或审计日志。'
            }}
          </p>
          <div class="mt-5 flex flex-wrap gap-2">
            <RouterLink :to="{ name: 'admin-review' }" class="btn btn-primary btn-sm">
              <PhListChecks :size="15" />
              进入审核中心
            </RouterLink>
            <RouterLink v-if="isAdmin" :to="{ name: 'admin-audit' }" class="btn btn-outline btn-sm">
              <PhScroll :size="15" />
              查看审计日志
            </RouterLink>
          </div>
        </div>
      </div>
    </section>

    <section class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <RouterLink
        v-for="queue in queues"
        :key="queue.key"
        :to="queue.to"
        class="surface group p-4 transition hover:border-line-strong"
      >
        <div class="flex items-start justify-between">
          <span class="grid size-9 place-items-center rounded-lg bg-paper text-ink-soft transition group-hover:bg-accent-soft group-hover:text-accent-ink">
            <component :is="queue.icon" :size="18" />
          </span>
          <PhArrowUpRight :size="15" class="text-muted opacity-0 transition group-hover:opacity-100" />
        </div>
        <p class="mt-3 text-2xl font-semibold tabular-nums tracking-tight" :class="queue.count > 0 ? 'text-ink' : 'text-muted'">
          {{ queue.count }}
        </p>
        <p class="mt-0.5 text-xs font-medium text-ink-soft">{{ queue.label }}</p>
        <p class="text-[11px] text-muted">{{ queue.description }}</p>
      </RouterLink>
    </section>

    <div class="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <section class="surface">
        <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div>
            <h3 class="text-sm font-semibold text-ink">最近待审图片</h3>
            <p class="text-[11px] text-muted">按上传时间从早到晚排队</p>
          </div>
          <RouterLink :to="{ name: 'admin-review', query: { tab: 'images' } }" class="link-quiet text-xs">
            全部
          </RouterLink>
        </div>

        <LoadingBlock v-if="loadingRecent" compact />

        <div v-else-if="recentError" class="px-5 py-8 text-center">
          <p class="text-xs text-ink">{{ recentError }}</p>
          <button type="button" class="btn btn-outline btn-sm mt-3" @click="loadRecent">重试</button>
        </div>

        <div v-else-if="recentImages.length === 0" class="px-5 py-10 text-center">
          <PhCheckCircle :size="26" class="mx-auto text-success" />
          <p class="mt-2 text-sm text-ink">没有待审核图片</p>
          <p class="mt-0.5 text-xs text-muted">新的投稿会出现在这里。</p>
        </div>

        <div v-else class="grid grid-cols-3 gap-2 p-3 sm:grid-cols-6">
          <RouterLink
            v-for="image in recentImages"
            :key="image.id"
            :to="{ name: 'admin-review', query: { tab: 'images' } }"
            class="group relative aspect-square overflow-hidden rounded-md border border-line bg-paper"
          >
            <img
              :src="imagePreviewUrl(image.id)"
              :alt="image.filename"
              class="size-full object-cover transition duration-300 group-hover:scale-105"
              loading="lazy"
            />
            <span class="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/65 to-transparent px-1.5 pb-1 pt-4 text-[10px] text-white">
              {{ image.username || '未知用户' }}
            </span>
          </RouterLink>
        </div>
      </section>

      <section class="space-y-4">
        <div class="surface p-5">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-semibold text-ink">图库状态</h3>
            <PhKey :size="16" class="text-muted" />
          </div>

          <div v-if="libraryStore.status" class="mt-3 space-y-2.5 text-xs">
            <div class="flex items-center justify-between">
              <span class="text-muted">初始化</span>
              <StatusBadge
                :label="libraryStore.status.bootstrapped ? '已设置密钥' : '未设置'"
                :tone="libraryStore.status.bootstrapped ? 'success' : 'warning'"
              />
            </div>
            <div class="flex items-center justify-between">
              <span class="text-muted">解锁状态</span>
              <StatusBadge
                :label="libraryStore.status.unlocked ? '已解锁' : '锁定中'"
                :tone="libraryStore.status.unlocked ? 'success' : 'danger'"
              />
            </div>
            <div class="flex items-center justify-between">
              <span class="text-muted">密钥版本</span>
              <span class="font-medium tabular-nums text-ink">v{{ libraryStore.status.activeVersion }}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-muted">恢复密钥</span>
              <StatusBadge
                :label="libraryStore.status.recoveryKeyConfigured ? '已配置' : '未配置'"
                :tone="libraryStore.status.recoveryKeyConfigured ? 'success' : 'warning'"
              />
            </div>
            <div
              v-if="libraryStore.status.rotation.status === 'running'"
              class="rounded-md bg-warning-soft px-2.5 py-2 text-[11px] text-warning"
            >
              <p class="flex items-center gap-1.5 font-medium">
                <PhSpinnerGap :size="12" class="animate-spin" />
                密钥轮换中 {{ libraryStore.status.rotation.done }}/{{ libraryStore.status.rotation.total }}
              </p>
              <n-progress
                class="mt-1.5"
                type="line"
                :percentage="libraryStore.status.rotation.total
                  ? Math.round((libraryStore.status.rotation.done / libraryStore.status.rotation.total) * 100)
                  : 0"
                :show-indicator="false"
                :height="4"
              />
            </div>
            <p v-if="libraryStore.status.rotation.error" class="text-[11px] text-danger">
              {{ libraryStore.status.rotation.error }}
            </p>
          </div>
          <p v-else class="mt-3 text-xs text-muted">正在读取图库状态…</p>

          <div class="mt-4 flex flex-wrap gap-2">
            <RouterLink
              v-if="isAdmin"
              :to="{ name: 'admin-library' }"
              class="btn btn-outline btn-sm"
            >
              <PhLockSimple :size="14" />
              管理密钥
            </RouterLink>
            <RouterLink v-if="isAdmin" :to="{ name: 'admin-exemptions' }" class="btn btn-ghost btn-sm">
              <PhSealCheck :size="14" />
              自审赦免
            </RouterLink>
          </div>
        </div>

        <div class="surface p-5">
          <h3 class="text-sm font-semibold text-ink">快捷入口</h3>
          <div class="mt-3 grid grid-cols-2 gap-2">
            <RouterLink :to="{ name: 'admin-users' }" class="flex items-center gap-2 rounded-lg border border-line px-3 py-2.5 text-xs text-ink-soft transition hover:border-line-strong hover:text-ink">
              <PhUsers :size="15" />
              用户管理
            </RouterLink>
            <RouterLink :to="{ name: 'admin-tags' }" class="flex items-center gap-2 rounded-lg border border-line px-3 py-2.5 text-xs text-ink-soft transition hover:border-line-strong hover:text-ink">
              <PhTag :size="15" />
              标签管理
            </RouterLink>
            <RouterLink :to="{ name: 'admin-review', query: { tab: 'reports' } }" class="flex items-center gap-2 rounded-lg border border-line px-3 py-2.5 text-xs text-ink-soft transition hover:border-line-strong hover:text-ink">
              <PhFlag :size="15" />
              举报队列
            </RouterLink>
            <RouterLink :to="{ name: 'studio' }" class="flex items-center gap-2 rounded-lg border border-line px-3 py-2.5 text-xs text-ink-soft transition hover:border-line-strong hover:text-ink">
              <PhClockCounterClockwise :size="15" />
              创作中心
            </RouterLink>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
