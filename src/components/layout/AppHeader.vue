<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import {
  PhAperture,
  PhBookmarkSimple,
  PhHeart,
  PhImages,
  PhList,
  PhMonitor,
  PhShieldCheck,
  PhSignOut,
  PhUploadSimple,
  PhUserCircle,
  PhX
} from '@phosphor-icons/vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import { useUserStore } from '@/stores/user'
import { useAdminStore } from '@/stores/admin'
import { ROLE_LABEL, hasRole, Role } from '@/enums/role'
import { logout as logoutApi } from '@/api/auth'

const route = useRoute()
const router = useRouter()
const message = useMessage()
const userStore = useUserStore()
const adminStore = useAdminStore()

const menuOpen = ref(false)
const accountOpen = ref(false)
const loggingOut = ref(false)

const navItems = [
  { name: 'albums', label: '图库', icon: PhImages },
  { name: 'favorites', label: '收藏', icon: PhBookmarkSimple, auth: true },
  { name: 'liked', label: '点赞', icon: PhHeart, auth: true }
]

const isStaff = computed(() => hasRole(userStore.role, Role.MODERATOR))
const roleLabel = computed(() => (userStore.role ? ROLE_LABEL[userStore.role] : ''))
const pendingTotal = computed(() => adminStore.pendingTotal)

const currentSection = computed(() => {
  if (route.name === 'album-detail') return 'albums'
  return String(route.name ?? '')
})

onMounted(() => {
  if (isStaff.value) void adminStore.load()
})

function go(name: string) {
  menuOpen.value = false
  if (route.name === name) return
  void router.push({ name })
}

function goLogin() {
  menuOpen.value = false
  void router.push({ name: 'login', query: { redirect: route.fullPath } })
}

function goRegister() {
  menuOpen.value = false
  void router.push({ name: 'register' })
}

function goStudio() {
  accountOpen.value = false
  menuOpen.value = false
  if (!userStore.isLoggedIn) {
    goLogin()
    return
  }
  void router.push({ name: 'studio' })
}

function goAdmin() {
  accountOpen.value = false
  menuOpen.value = false
  void router.push({ name: 'admin-dashboard' })
}

async function handleLogout() {
  if (loggingOut.value) return
  loggingOut.value = true
  try {
    await logoutApi()
  } catch {
    // 服务端会话可能已失效，本地登出仍然继续。
  } finally {
    loggingOut.value = false
    accountOpen.value = false
    menuOpen.value = false
    userStore.logout()
    message.success('已退出登录')
    void router.replace({ name: 'albums' })
  }
}
</script>

<template>
  <header
    class="sticky top-0 z-40 border-b border-line/80 bg-paper/85 backdrop-blur-md"
  >
    <div class="mx-auto flex h-16 w-full max-w-[1280px] items-center gap-4 px-4 sm:px-6 lg:px-8">
      <RouterLink to="/gallery" class="flex shrink-0 items-center gap-2.5" aria-label="Koharu 图库首页">
        <span class="grid size-8 place-items-center rounded-[9px] bg-ink text-paper">
          <PhAperture :size="18" weight="bold" />
        </span>
        <span class="text-[17px] font-semibold tracking-[-0.02em] text-ink">Koharu</span>
      </RouterLink>

      <nav class="ml-4 hidden items-center gap-1 sm:flex" aria-label="主导航">
        <button
          v-for="item in navItems"
          :key="item.name"
          type="button"
          class="relative inline-flex h-16 items-center px-2.5 text-sm transition-colors"
          :class="
            currentSection === item.name
              ? 'font-medium text-ink'
              : 'text-muted hover:text-ink'
          "
          @click="go(item.name)"
        >
          {{ item.label }}
          <span
            v-if="currentSection === item.name"
            class="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-accent"
          />
        </button>
      </nav>

      <div class="ml-auto flex items-center gap-2">
        <RouterLink
          v-if="isStaff"
          :to="{ name: 'admin-dashboard' }"
          class="icon-btn hidden sm:grid"
          title="管理后台"
          aria-label="管理后台"
        >
          <PhShieldCheck :size="19" />
        </RouterLink>

        <button type="button" class="btn btn-primary btn-sm hidden sm:inline-flex" @click="goStudio">
          <PhUploadSimple :size="16" weight="bold" />
          上传
        </button>

        <template v-if="userStore.isLoggedIn">
          <n-popover
            v-model:show="accountOpen"
            trigger="click"
            placement="bottom-end"
            :show-arrow="false"
            :content-style="{ padding: '0', overflow: 'hidden', borderRadius: '14px' }"
            :style="{ borderRadius: '14px' }"
          >
            <template #trigger>
              <button
                type="button"
                class="ml-1 flex items-center gap-2 rounded-full p-0.5 transition hover:bg-ink/[0.05]"
                aria-label="账户菜单"
              >
                <UserAvatar :user-id="userStore.userId" :name="userStore.username" :size="34" />
              </button>
            </template>

            <div class="w-[236px]">
              <div class="flex items-center gap-3 border-b border-line/80 bg-accent-soft/60 px-4 py-3.5">
                <UserAvatar :user-id="userStore.userId" :name="userStore.username" :size="40" />
                <div class="min-w-0">
                  <div class="truncate text-sm font-semibold text-ink">{{ userStore.username }}</div>
                  <div class="mt-0.5 text-xs text-muted">{{ roleLabel }}</div>
                </div>
              </div>

              <div class="p-1.5">
                <button
                  type="button"
                  class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-ink-soft transition hover:bg-ink/[0.05] hover:text-ink"
                  @click="accountOpen = false; router.push({ name: 'profile' })"
                >
                  <PhUserCircle :size="17" /> 个人资料
                </button>
                <button
                  type="button"
                  class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-ink-soft transition hover:bg-ink/[0.05] hover:text-ink"
                  @click="goStudio"
                >
                  <PhImages :size="17" /> 创作中心
                </button>
                <button
                  type="button"
                  class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-ink-soft transition hover:bg-ink/[0.05] hover:text-ink"
                  @click="accountOpen = false; router.push({ name: 'sessions' })"
                >
                  <PhMonitor :size="17" /> 登录设备
                </button>
                <button
                  v-if="isStaff"
                  type="button"
                  class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-ink-soft transition hover:bg-ink/[0.05] hover:text-ink"
                  @click="goAdmin"
                >
                  <PhShieldCheck :size="17" /> 管理后台
                  <span
                    v-if="pendingTotal > 0"
                    class="ml-auto rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-white"
                  >
                    {{ pendingTotal }}
                  </span>
                </button>
                <div class="my-1 border-t border-line/80" />
                <button
                  type="button"
                  class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-danger transition hover:bg-danger-soft"
                  :disabled="loggingOut"
                  @click="handleLogout"
                >
                  <PhSignOut :size="17" /> 退出登录
                </button>
              </div>
            </div>
          </n-popover>
        </template>

        <template v-else>
          <button type="button" class="btn btn-ghost btn-sm hidden sm:inline-flex" @click="goLogin">
            登录
          </button>
          <button type="button" class="btn btn-primary btn-sm" @click="goRegister">注册</button>
        </template>

        <button
          type="button"
          class="icon-btn ml-0.5 sm:hidden"
          aria-label="打开菜单"
          @click="menuOpen = true"
        >
          <PhList :size="20" />
        </button>
      </div>
    </div>
  </header>

  <n-drawer v-model:show="menuOpen" placement="right" :width="300">
    <n-drawer-content closable body-content-style="padding: 0">
      <template #header>
        <span class="text-sm font-semibold text-ink">导航</span>
      </template>
      <div class="flex h-full flex-col">
        <nav class="space-y-1 p-3">
          <button
            v-for="item in navItems"
            :key="item.name"
            type="button"
            class="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm"
            :class="
              currentSection === item.name
                ? 'bg-accent-soft font-medium text-accent-ink'
                : 'text-ink-soft hover:bg-ink/[0.05]'
            "
            @click="go(item.name)"
          >
            <component :is="item.icon" :size="18" />
            {{ item.label }}
          </button>
          <button
            type="button"
            class="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-ink-soft hover:bg-ink/[0.05]"
            @click="goStudio"
          >
            <PhUploadSimple :size="18" /> 上传作品
          </button>
          <button
            v-if="isStaff"
            type="button"
            class="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-ink-soft hover:bg-ink/[0.05]"
            @click="goAdmin"
          >
            <PhShieldCheck :size="18" /> 管理后台
          </button>
        </nav>

        <div class="mt-auto border-t border-line p-3">
          <div v-if="userStore.isLoggedIn" class="flex items-center gap-3 px-1 py-2">
            <UserAvatar :user-id="userStore.userId" :name="userStore.username" :size="38" />
            <div class="min-w-0 flex-1">
              <div class="truncate text-sm font-medium">{{ userStore.username }}</div>
              <div class="text-xs text-muted">{{ roleLabel }}</div>
            </div>
            <button
              type="button"
              class="icon-btn text-danger hover:bg-danger-soft"
              title="退出登录"
              @click="handleLogout"
            >
              <PhSignOut :size="18" />
            </button>
          </div>
          <div v-else class="flex gap-2">
            <button type="button" class="btn btn-outline btn-md flex-1" @click="goLogin">登录</button>
            <button type="button" class="btn btn-primary btn-md flex-1" @click="goRegister">注册</button>
          </div>
        </div>
      </div>
    </n-drawer-content>
  </n-drawer>

  <button
    v-if="menuOpen"
    type="button"
    class="fixed inset-0 z-[-1]"
    aria-label="关闭菜单"
    @click="menuOpen = false"
  />
  <PhX class="hidden" />
</template>
