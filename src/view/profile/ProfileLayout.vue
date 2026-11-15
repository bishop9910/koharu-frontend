<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import {
  PhClockCounterClockwise,
  PhDevices,
  PhImages,
  PhImageSquare,
  PhPassword,
  PhTrash,
  PhUserCircle,
  PhUploadSimple
} from '@phosphor-icons/vue'
import AppHeader from '@/components/layout/AppHeader.vue'
import LibraryBanner from '@/components/ui/LibraryBanner.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import { useUserStore } from '@/stores/user'
import { ROLE_LABEL } from '@/enums/role'

const route = useRoute()
const userStore = useUserStore()

const roleLabel = computed(() => (userStore.role ? ROLE_LABEL[userStore.role] : '访客'))

const groups = computed(() => [
  {
    label: '账户',
    items: [
      { name: 'profile', label: '个人资料', icon: PhUserCircle },
      { name: 'sessions', label: '登录设备', icon: PhDevices },
      { name: 'password', label: '修改密码', icon: PhPassword },
      { name: 'delete-account', label: '删除账号', icon: PhTrash, danger: true }
    ]
  },
  {
    label: '创作',
    items: [
      { name: 'studio', label: '创作中心', icon: PhUploadSimple },
      { name: 'my-submissions', label: '我的投稿', icon: PhImages },
      { name: 'my-images-pending', label: '待审核', icon: PhClockCounterClockwise },
      { name: 'my-images-rejected', label: '未通过', icon: PhImageSquare },
      { name: 'avatar', label: '我的头像', icon: PhUserCircle }
    ]
  }
])

function isActive(name: string) {
  return route.name === name
}
</script>

<template>
  <div class="flex min-h-screen flex-col bg-paper">
    <AppHeader />

    <main class="mx-auto w-full max-w-[1180px] flex-1 px-4 py-7 sm:px-6 lg:px-8">
      <LibraryBanner />
      <div class="grid gap-6 lg:grid-cols-[224px_minmax(0,1fr)]">
        <aside class="h-fit lg:sticky lg:top-24">
          <div class="surface p-4">
            <div class="flex items-center gap-3">
              <UserAvatar
                :user-id="userStore.userId"
                :name="userStore.username"
                :size="46"
              />
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold text-ink">
                  {{ userStore.username || '未登录' }}
                </p>
                <p class="mt-0.5 text-xs text-muted">{{ roleLabel }}</p>
              </div>
            </div>
          </div>

          <nav class="surface mt-3 p-2" aria-label="个人中心导航">
            <template v-for="group in groups" :key="group.label">
              <p class="px-2.5 pb-1.5 pt-2.5 text-[11px] font-medium tracking-wide text-muted">
                {{ group.label }}
              </p>
              <RouterLink
                v-for="item in group.items"
                :key="item.name"
                :to="{ name: item.name }"
                class="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition"
                :class="
                  isActive(item.name)
                    ? 'bg-accent-soft font-medium text-accent-ink'
                    : item.danger
                      ? 'text-danger/85 hover:bg-danger-soft hover:text-danger'
                      : 'text-ink-soft hover:bg-ink/[0.05] hover:text-ink'
                "
              >
                <component :is="item.icon" :size="17" />
                {{ item.label }}
              </RouterLink>
            </template>
          </nav>
        </aside>

        <section class="min-w-0">
          <RouterView />
        </section>
      </div>
    </main>
  </div>
</template>
