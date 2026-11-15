<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useDialog, useMessage } from 'naive-ui'
import { PhPlus, PhSpinnerGap, PhTag, PhTrash } from '@phosphor-icons/vue'
import { createTag, deleteTag, getTags } from '@/api/tags'
import type { Tag } from '@/api/types'
import { Role, hasRole } from '@/enums/role'
import { useUserStore } from '@/stores/user'
import { formatDate, getErrorMessage } from '@/utils/format'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadingBlock from '@/components/ui/LoadingBlock.vue'

const message = useMessage()
const dialog = useDialog()
const userStore = useUserStore()

const tags = ref<Tag[]>([])
const loading = ref(true)
const error = ref('')
const name = ref('')
const creating = ref(false)
const deletingId = ref('')

const canDelete = computed(() => hasRole(userStore.role, Role.ADMIN))

async function load() {
  loading.value = true
  error.value = ''
  try {
    tags.value = await getTags()
  } catch (err) {
    error.value = getErrorMessage(err, '加载标签失败')
  } finally {
    loading.value = false
  }
}

async function create() {
  const value = name.value.trim()
  if (!value) {
    message.warning('请输入标签名')
    return
  }
  if (value.length > 50) {
    message.warning('标签名不能超过 50 个字符')
    return
  }
  creating.value = true
  try {
    const tag = await createTag(value)
    tags.value = [tag, ...tags.value]
    name.value = ''
    message.success('标签已创建')
  } catch (err) {
    message.error(getErrorMessage(err, '创建标签失败'))
  } finally {
    creating.value = false
  }
}

function remove(tag: Tag) {
  dialog.warning({
    title: '删除标签',
    content: `确认删除「${tag.name}」？该标签会同时从所有图集中移除。`,
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      deletingId.value = tag.id
      try {
        await deleteTag(tag.id)
        tags.value = tags.value.filter((item) => item.id !== tag.id)
        message.success('标签已删除')
      } catch (err) {
        message.error(getErrorMessage(err, '删除标签失败'))
      } finally {
        deletingId.value = ''
      }
    }
  })
}

onMounted(load)
</script>

<template>
  <div>
    <AppPageHeader title="标签管理" description="标签用于图集检索与筛选，删除标签会同步从图集中移除。">
      <template #meta>
        <p class="mt-2 text-xs text-muted">共 {{ tags.length }} 个标签</p>
      </template>
    </AppPageHeader>

    <div class="surface mb-4 flex flex-col gap-2 p-3 sm:flex-row">
      <n-input
        v-model:value="name"
        placeholder="新标签名，例如：人像、夜景"
        maxlength="50"
        show-count
        class="flex-1"
        @keydown.enter="create"
      />
      <button type="button" class="btn btn-primary btn-sm shrink-0" :disabled="creating" @click="create">
        <PhSpinnerGap v-if="creating" :size="14" class="animate-spin" />
        <PhPlus v-else :size="14" weight="bold" />
        创建标签
      </button>
    </div>

    <LoadingBlock v-if="loading" compact />

    <div v-else-if="error" class="surface px-6 py-12 text-center">
      <p class="text-sm text-ink">{{ error }}</p>
      <button type="button" class="btn btn-outline btn-sm mt-4" @click="load">重试</button>
    </div>

    <EmptyState v-else-if="tags.length === 0" title="还没有标签" description="创建第一个标签，让图集更容易被找到。" />

    <div v-else class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
      <div
        v-for="tag in tags"
        :key="tag.id"
        class="surface flex items-center justify-between gap-3 px-4 py-3"
      >
        <div class="flex min-w-0 items-center gap-2.5">
          <span class="grid size-8 place-items-center rounded-lg bg-accent-soft text-accent-ink">
            <PhTag :size="15" />
          </span>
          <div class="min-w-0">
            <p class="truncate text-sm font-medium text-ink">#{{ tag.name }}</p>
            <p class="text-[11px] text-muted">创建于 {{ formatDate(tag.createdAt) }}</p>
          </div>
        </div>
        <button
          v-if="canDelete"
          type="button"
          class="icon-btn shrink-0 text-muted hover:text-danger"
          :disabled="deletingId === tag.id"
          aria-label="删除标签"
          @click="remove(tag)"
        >
          <PhSpinnerGap v-if="deletingId === tag.id" :size="15" class="animate-spin" />
          <PhTrash v-else :size="15" />
        </button>
      </div>
    </div>

    <p v-if="!canDelete" class="mt-4 text-[11px] text-muted">审核员可以创建标签，只有管理员可以删除标签。</p>
  </div>
</template>
