<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useDialog, useMessage } from 'naive-ui'
import { PhSealCheck, PhSpinnerGap, PhTrash, PhUserPlus } from '@phosphor-icons/vue'
import {
  getReviewExemptions,
  grantReviewExemption,
  revokeReviewExemption
} from '@/api/review-exemptions'
import { listUsers } from '@/api/users'
import type { ReviewExemptionItem, UserListItem } from '@/api/types'
import { ROLE_LABEL } from '@/enums/role'
import { formatDateTime, getErrorMessage } from '@/utils/format'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadingBlock from '@/components/ui/LoadingBlock.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'

const message = useMessage()
const dialog = useDialog()

const items = ref<ReviewExemptionItem[]>([])
const candidates = ref<UserListItem[]>([])
const loading = ref(true)
const error = ref('')
const userId = ref<string | null>(null)
const granting = ref(false)
const revokingId = ref('')

const candidateOptions = computed(() =>
  candidates.value.map((user) => ({
    label: `${user.username} · ${ROLE_LABEL[user.role]}`,
    value: user.id
  }))
)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const exemptions = await getReviewExemptions()
    const allUsers: UserListItem[] = []
    let page = 1
    while (true) {
      const result = await listUsers({ page, limit: 100 })
      allUsers.push(...result.data)
      if (result.data.length < 100) break
      page += 1
    }
    items.value = exemptions.data
    const exemptIds = new Set(exemptions.data.map((entry) => entry.userId))
    candidates.value = allUsers.filter(
      (user) => user.role === 'MODERATOR' && !exemptIds.has(user.id)
    )
  } catch (err) {
    error.value = getErrorMessage(err, '加载自审赦免名单失败')
  } finally {
    loading.value = false
  }
}

async function grant() {
  const value = userId.value
  if (!value) {
    message.warning('请选择要加入名单的审核员')
    return
  }
  granting.value = true
  try {
    const item = await grantReviewExemption(value)
    items.value = [item, ...items.value.filter((entry) => entry.userId !== item.userId)]
    candidates.value = candidates.value.filter((user) => user.id !== item.userId)
    userId.value = null
    message.success(`已允许 ${item.username} 审核自己的作品`)
  } catch (err) {
    message.error(getErrorMessage(err, '添加赦免失败'))
  } finally {
    granting.value = false
  }
}

function revoke(item: ReviewExemptionItem) {
  dialog.warning({
    title: '撤销自审赦免',
    content: `撤销后 ${item.username} 将重新受“不能审核自己作品”的限制。`,
    positiveText: '撤销',
    negativeText: '取消',
    onPositiveClick: async () => {
      revokingId.value = item.userId
      try {
        await revokeReviewExemption(item.userId)
        items.value = items.value.filter((entry) => entry.userId !== item.userId)
        message.success('已撤销')
      } catch (err) {
        message.error(getErrorMessage(err, '撤销失败'))
      } finally {
        revokingId.value = ''
      }
    }
  })
}

onMounted(load)
</script>

<template>
  <div>
    <AppPageHeader
      title="自审赦免"
      description="默认审核员不能审核自己上传的图片、头像或图集。ADMIN 及以上天然豁免；把 MODERATOR 加入名单后，其也可以审核自己的作品。"
    >
      <template #meta>
        <p class="mt-2 text-xs text-muted">{{ items.length }} 位审核员在名单中</p>
      </template>
    </AppPageHeader>

    <div class="surface mb-4 flex flex-col gap-2 p-3 sm:flex-row">
      <n-select
        v-model:value="userId"
        :options="candidateOptions"
        :disabled="candidates.length === 0"
        filterable
        clearable
        placeholder="选择要豁免的审核员（MODERATOR）"
        class="flex-1"
      />
      <button type="button" class="btn btn-primary btn-sm shrink-0" :disabled="granting || !userId" @click="grant">
        <PhSpinnerGap v-if="granting" :size="14" class="animate-spin" />
        <PhUserPlus v-else :size="14" weight="bold" />
        加入名单
      </button>
    </div>

    <p class="mb-4 text-[11px] text-muted">
      只有 MODERATOR 可以加入名单；ADMIN 及以上本就豁免，USER 与 GUEST 没有审核权限。被豁免的审核员可以审核自己的图片、头像与图集。
    </p>

    <LoadingBlock v-if="loading" compact />

    <div v-else-if="error" class="surface px-6 py-12 text-center">
      <p class="text-sm text-ink">{{ error }}</p>
      <button type="button" class="btn btn-outline btn-sm mt-4" @click="load">重试</button>
    </div>

    <EmptyState
      v-else-if="items.length === 0"
      title="赦免名单为空"
      description="默认所有管理员都需要他人审核自己的作品。"
    />

    <div v-else class="surface divide-y divide-line/70 overflow-hidden">
      <div v-for="item in items" :key="item.userId" class="flex items-center gap-3 px-4 py-3">
        <UserAvatar :user-id="item.userId" :name="item.username" :size="36" />
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-medium text-ink">{{ item.username }}</p>
          <p class="truncate text-[11px] text-muted">{{ item.userId }}</p>
        </div>
        <StatusBadge :label="ROLE_LABEL[item.role]" tone="accent" />
        <button
          type="button"
          class="btn btn-ghost btn-sm h-7 px-2 text-[11px] text-danger hover:bg-danger-soft"
          :disabled="revokingId === item.userId"
          @click="revoke(item)"
        >
          <PhSpinnerGap v-if="revokingId === item.userId" :size="12" class="animate-spin" />
          <PhTrash v-else :size="12" />
          撤销
        </button>
      </div>
    </div>

    <div class="mt-4 flex items-start gap-2 rounded-lg border border-line bg-surface px-4 py-3 text-[11px] leading-5 text-muted">
      <PhSealCheck :size="15" class="mt-0.5 shrink-0 text-accent" />
      <p>名单只影响单图与头像审核；图集评审始终不允许审核自己的图集。</p>
    </div>
  </div>
</template>
