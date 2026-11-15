<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  PhArrowClockwise,
  PhFunnel,
  PhScroll,
  PhSpinnerGap,
  PhX
} from '@phosphor-icons/vue'
import { getAuditLogs } from '@/api/audit-logs'
import type { AuditLog } from '@/api/types'
import { ROLE_LABEL } from '@/enums/role'
import { formatDateTime, formatDuration, getErrorMessage } from '@/utils/format'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadingBlock from '@/components/ui/LoadingBlock.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'

const logs = ref<AuditLog[]>([])
const loading = ref(true)
const loadingMore = ref(false)
const error = ref('')
const total = ref(0)
const nextCursor = ref<string | null>(null)

const action = ref('')
const actorId = ref('')
const fromDate = ref<number | null>(null)
const toDate = ref<number | null>(null)
const limit = 30

function buildQuery(cursor?: string | null) {
  return {
    limit,
    cursor: cursor ?? undefined,
    action: action.value.trim() || undefined,
    actorId: actorId.value.trim() || undefined,
    from: fromDate.value ? new Date(fromDate.value).toISOString() : undefined,
    to: toDate.value
      ? new Date(new Date(toDate.value).setHours(23, 59, 59, 999)).toISOString()
      : undefined
  }
}

async function load(reset = true) {
  if (reset) {
    loading.value = true
    logs.value = []
    nextCursor.value = null
    error.value = ''
  } else {
    loadingMore.value = true
  }
  try {
    const result = await getAuditLogs(buildQuery(reset ? null : nextCursor.value))
    logs.value = reset ? result.data : [...logs.value, ...result.data]
    total.value = result.total
    nextCursor.value = result.nextCursor ?? null
  } catch (err) {
    error.value = getErrorMessage(err, '加载审计日志失败')
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

function resetFilters() {
  action.value = ''
  actorId.value = ''
  fromDate.value = null
  toDate.value = null
  void load(true)
}

function statusTone(log: AuditLog): 'success' | 'danger' | 'warning' | 'neutral' {
  if (!log.success) return 'danger'
  const code = log.statusCode ?? 0
  if (code >= 500) return 'danger'
  if (code >= 400) return 'warning'
  return 'success'
}

onMounted(() => load(true))
</script>

<template>
  <div>
    <AppPageHeader
      title="审计日志"
      description="记录管理员与审核员的关键操作，用于追溯审核、角色与图库密钥变更。"
    >
      <template #actions>
        <button type="button" class="btn btn-outline btn-sm" :disabled="loading" @click="load(true)">
          <PhArrowClockwise :size="14" />
          刷新
        </button>
      </template>
    </AppPageHeader>

    <div class="surface mb-4 p-3">
      <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_150px_150px_auto] lg:items-end">
        <div>
          <label class="field-label" for="audit-action">操作</label>
          <n-input
            id="audit-action"
            v-model:value="action"
            placeholder="如 POST /images/:id/review"
            size="small"
            class="mt-1"
            clearable
            @keydown.enter="load(true)"
          />
        </div>
        <div>
          <label class="field-label" for="audit-actor">操作者 ID</label>
          <n-input
            id="audit-actor"
            v-model:value="actorId"
            placeholder="用户 UUID"
            size="small"
            class="mt-1"
            clearable
            @keydown.enter="load(true)"
          />
        </div>
        <div>
          <label class="field-label">开始日期</label>
          <n-date-picker
            v-model:value="fromDate"
            type="date"
            size="small"
            clearable
            class="mt-1 w-full"
          />
        </div>
        <div>
          <label class="field-label">结束日期</label>
          <n-date-picker
            v-model:value="toDate"
            type="date"
            size="small"
            clearable
            class="mt-1 w-full"
          />
        </div>
        <div class="flex gap-2">
          <button type="button" class="btn btn-primary btn-sm" @click="load(true)">
            <PhFunnel :size="13" />
            筛选
          </button>
          <button type="button" class="btn btn-ghost btn-sm" @click="resetFilters">
            <PhX :size="13" />
            清空
          </button>
        </div>
      </div>
    </div>

    <LoadingBlock v-if="loading" compact />

    <div v-else-if="error" class="surface px-6 py-12 text-center">
      <p class="text-sm text-ink">{{ error }}</p>
      <button type="button" class="btn btn-outline btn-sm mt-4" @click="load(true)">重试</button>
    </div>

    <EmptyState
      v-else-if="logs.length === 0"
      title="没有匹配的审计记录"
      description="调整筛选条件，或等待管理员产生新的操作。"
    />

    <template v-else>
      <div class="surface overflow-hidden">
        <div class="hidden grid-cols-[130px_minmax(0,1.2fr)_minmax(0,1.6fr)_70px_80px_90px] gap-3 border-b border-line bg-paper/60 px-4 py-2.5 text-[11px] font-medium uppercase tracking-wider text-muted lg:grid">
          <span>时间</span>
          <span>操作者</span>
          <span>操作</span>
          <span>结果</span>
          <span>耗时</span>
          <span>IP</span>
        </div>

        <div
          v-for="log in logs"
          :key="log.id"
          class="grid gap-1 border-b border-line/70 px-4 py-3 text-xs last:border-b-0 lg:grid-cols-[130px_minmax(0,1.2fr)_minmax(0,1.6fr)_70px_80px_90px] lg:items-center lg:gap-3"
        >
          <p class="text-[11px] text-muted">{{ formatDateTime(log.createdAt) }}</p>

          <div class="flex min-w-0 items-center gap-1.5">
            <p class="truncate font-medium text-ink">{{ log.actorUsername || '系统' }}</p>
            <span v-if="log.actorRole" class="shrink-0 text-[10px] text-muted">{{ ROLE_LABEL[log.actorRole] }}</span>
          </div>

          <div class="min-w-0">
            <p class="truncate font-mono text-[11px] text-ink-soft">{{ log.action }}</p>
            <p v-if="log.path" class="truncate font-mono text-[10px] text-muted">{{ log.method }} {{ log.path }}</p>
          </div>

          <div>
            <StatusBadge
              :label="log.success ? String(log.statusCode ?? 'OK') : String(log.statusCode ?? '失败')"
              :tone="statusTone(log)"
            />
          </div>

          <p class="text-[11px] tabular-nums text-muted">{{ formatDuration(log.durationMs) }}</p>
          <p class="truncate text-[10px] font-mono text-muted">{{ log.ip || '-' }}</p>
        </div>
      </div>

      <div class="mt-4 flex items-center justify-between">
        <p class="flex items-center gap-1.5 text-[11px] text-muted">
          <PhScroll :size="13" />
          已加载 {{ logs.length }} / {{ total }} 条
        </p>
        <button
          v-if="nextCursor"
          type="button"
          class="btn btn-outline btn-sm"
          :disabled="loadingMore"
          @click="load(false)"
        >
          <PhSpinnerGap v-if="loadingMore" :size="13" class="animate-spin" />
          加载更多
        </button>
      </div>
    </template>
  </div>
</template>
