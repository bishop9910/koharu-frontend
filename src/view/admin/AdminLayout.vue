<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import {
  PhArrowLeft,
  PhKey,
  PhListChecks,
  PhScroll,
  PhSealCheck,
  PhSquaresFour,
  PhTag,
  PhUsers
} from '@phosphor-icons/vue'
import { Role, ROLE_LABEL, hasRole } from '@/enums/role'
import { useAuthStore } from '@/stores/auth'
import { useUserStore } from '@/stores/user'
import { useAdminStore } from '@/stores/admin'
import UserAvatar from '@/components/ui/UserAvatar.vue'

const route = useRoute()
const authStore = useAuthStore()
const userStore = useUserStore()
const adminStore = useAdminStore()

interface NavItem {
  name: string
  label: string
  icon: unknown
  badge?: number
  role?: Role
  hint?: string
}

const navItems = computed<NavItem[]>(() => {
  const items: NavItem[] = [
    { name: 'admin-dashboard', label: '概览', icon: PhSquaresFour, hint: '待办与状态' },
    {
      name: 'admin-review',
      label: '审核中心',
      icon: PhListChecks,
      badge: adminStore.pendingTotal,
      hint: '图片 / 图集 / 举报 / 头像'
    },
    { name: 'admin-users', label: '用户管理', icon: PhUsers, hint: '角色与账号' },
    { name: 'admin-tags', label: '标签管理', icon: PhTag, hint: '图集标签' },
    { name: 'admin-library', label: '图库密钥', icon: PhKey, role: Role.ADMIN, hint: '解锁与轮换' },
    { name: 'admin-exemptions', label: '自审赦免', icon: PhSealCheck, role: Role.ADMIN, hint: '审核豁免名单' },
    { name: 'admin-audit', label: '审计日志', icon: PhScroll, role: Role.ADMIN, hint: '操作记录' }
  ]
  return items.filter((item) => !item.role || hasRole(userStore.role, item.role))
})

const activeName = computed(() => String(route.name ?? ''))
const pageTitle = computed(() => String(route.meta.title ?? '管理台'))

if (authStore.isAuthenticated) {
  void adminStore.load()
}
</script>

<template>
  <div class="min-h-screen bg-paper">
    <div class="lg:grid lg:min-h-screen lg:grid-cols-[236px_minmax(0,1fr)]">
      <aside class="border-b border-line bg-surface lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r">
        <div class="flex items-center gap-3 px-5 py-5">
          <RouterLink
            :to="{ name: 'albums' }"
            class="grid size-9 place-items-center rounded-lg bg-ink text-sm font-semibold text-paper"
            aria-label="返回图库"
          >
            K
          </RouterLink>
          <div class="min-w-0">
            <p class="text-sm font-semibold tracking-tight text-ink">Koharu</p>
            <p class="text-[11px] text-muted">内容管理台</p>
          </div>
        </div>

        <nav class="flex gap-1 overflow-x-auto px-3 pb-3 lg:block lg:space-y-0.5 lg:overflow-visible lg:pb-0">
          <RouterLink
            v-for="item in navItems"
            :key="item.name"
            :to="{ name: item.name }"
            class="group flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] transition lg:shrink"
            :class="
              activeName === item.name
                ? 'bg-accent-soft font-medium text-accent-ink'
                : 'text-ink-soft hover:bg-paper hover:text-ink'
            "
          >
            <component :is="item.icon" :size="17" :weight="activeName === item.name ? 'fill' : 'regular'" />
            <span>{{ item.label }}</span>
            <span
              v-if="item.badge"
              class="ml-auto rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white"
            >
              {{ item.badge > 99 ? '99+' : item.badge }}
            </span>
          </RouterLink>
        </nav>

        <div class="hidden border-t border-line px-5 py-4 lg:block">
          <div class="flex items-center gap-2.5">
            <UserAvatar
              :user-id="userStore.userId"
              :name="userStore.username"
              :size="34"
            />
            <div class="min-w-0">
              <p class="truncate text-xs font-medium text-ink">{{ userStore.username || '未登录' }}</p>
              <p class="text-[11px] text-muted">{{ userStore.role ? ROLE_LABEL[userStore.role] : '' }}</p>
            </div>
          </div>
          <RouterLink :to="{ name: 'albums' }" class="link-quiet mt-3 inline-flex items-center gap-1 text-xs">
            <PhArrowLeft :size="13" />
            返回前台
          </RouterLink>
        </div>
      </aside>

      <div class="min-w-0">
        <header class="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-paper/85 px-4 py-3 backdrop-blur sm:px-6 lg:px-8">
          <div class="min-w-0">
            <p class="text-[11px] uppercase tracking-[0.14em] text-muted">Admin</p>
            <h1 class="truncate text-base font-semibold tracking-tight text-ink">{{ pageTitle }}</h1>
          </div>
          <RouterLink :to="{ name: 'albums' }" class="btn btn-outline btn-sm">
            <PhArrowLeft :size="14" />
            <span class="hidden sm:inline">返回图库</span>
          </RouterLink>
        </header>

        <main class="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <RouterView />
        </main>
      </div>
    </div>
  </div>
</template>
