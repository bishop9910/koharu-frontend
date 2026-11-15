<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { PhDesktop, PhDevices, PhPhone, PhDatabase } from '@phosphor-icons/vue'
import { getSessions, revokeOtherSessions, revokeSession } from '@/api/auth'
import type { SessionItem } from '@/api/types'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadingBlock from '@/components/ui/LoadingBlock.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { formatDateTime, getErrorMessage } from '@/utils/format'
import { useUserStore } from '@/stores/user'

const message = useMessage()
const router = useRouter()
const userStore = useUserStore()
const sessions = ref<SessionItem[]>([])
const loading = ref(true)
const error = ref('')
const busyId = ref('')

function deviceIcon(userAgent: string | null) {
  const ua = (userAgent ?? '').toLowerCase()
  if (/iphone|android|mobile/.test(ua)) return PhPhone
  if (/macintosh|windows|linux/.test(ua)) return PhDesktop
  return PhDevices
}

function deviceName(userAgent: string | null) {
  const ua = userAgent ?? ''
  if (!ua) return '未知设备'
  if (/Edg\//.test(ua)) return 'Microsoft Edge'
  if (/Chrome\//.test(ua)) return 'Chrome'
  if (/Firefox\//.test(ua)) return 'Firefox'
  if (/Safari\//.test(ua)) return 'Safari'
  return ua.slice(0, 48)
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    sessions.value = await getSessions()
  } catch (err) {
    error.value = getErrorMessage(err, '加载登录设备失败')
  } finally {
    loading.value = false
  }
}

async function revoke(item: SessionItem) {
  if (busyId.value) return
  busyId.value = item.id
  try {
    await revokeSession(item.id)
    if (item.current) {
      userStore.logout()
      message.success('已退出当前设备')
      await router.replace({ name: 'login' })
      return
    }
    sessions.value = sessions.value.filter((session) => session.id !== item.id)
    message.success('已撤销该设备的登录状态')
  } catch (err) {
    message.error(getErrorMessage(err, '撤销失败'))
  } finally {
    busyId.value = ''
  }
}

async function revokeOthers() {
  if (busyId.value) return
  busyId.value = 'others'
  try {
    const result = await revokeOtherSessions()
    sessions.value = sessions.value.filter((session) => session.current)
    message.success(`已撤销 ${result.revoked} 个其他设备的登录`)
  } catch (err) {
    message.error(getErrorMessage(err, '操作失败'))
  } finally {
    busyId.value = ''
  }
}

onMounted(load)
</script>

<template>
  <div>
    <AppPageHeader title="登录设备" description="查看当前账号的会话，撤销不再使用的设备。">
      <template #actions>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          :disabled="busyId !== '' || sessions.length <= 1"
          @click="revokeOthers"
        >
          <PhDatabase :size="15" />
          撤销其他设备
        </button>
      </template>
    </AppPageHeader>

    <LoadingBlock v-if="loading" compact />

    <div v-else-if="error" class="surface px-6 py-12 text-center">
      <p class="text-sm text-ink">{{ error }}</p>
      <button type="button" class="btn btn-outline btn-sm mt-4" @click="load">重新加载</button>
    </div>

    <EmptyState v-else-if="sessions.length === 0" title="没有可显示的会话" description="重新登录后会在这里看到当前设备。" />

    <div v-else class="space-y-2.5">
      <article
        v-for="session in sessions"
        :key="session.id"
        class="surface flex flex-wrap items-center gap-4 p-4"
      >
        <span class="grid size-10 shrink-0 place-items-center rounded-lg bg-paper text-ink-soft">
          <component :is="deviceIcon(session.userAgent)" :size="20" />
        </span>

        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <p class="text-sm font-medium text-ink">{{ deviceName(session.userAgent) }}</p>
            <StatusBadge v-if="session.current" label="当前设备" tone="accent" dot />
          </div>
          <p class="mt-1 text-xs text-muted">
            {{ session.ip || '未知 IP' }} · 最近使用 {{ formatDateTime(session.lastUsedAt) }}
          </p>
          <p class="mt-0.5 text-[11px] text-muted/80">
            登录于 {{ formatDateTime(session.createdAt) }} · 到期 {{ formatDateTime(session.expiresAt) }}
          </p>
        </div>

        <button
          type="button"
          class="btn btn-ghost btn-sm text-danger hover:bg-danger-soft"
          :disabled="busyId !== ''"
          @click="revoke(session)"
        >
          {{ session.current ? '退出此设备' : '撤销' }}
        </button>
      </article>
    </div>

    <p class="mt-4 text-xs leading-5 text-muted">
      撤销后该设备需要重新登录。修改密码或角色会同时撤销所有会话。
    </p>
  </div>
</template>
