<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useDialog, useMessage } from 'naive-ui'
import { PhPlus, PhSpinnerGap, PhTag, PhTrash } from '@phosphor-icons/vue'
import { createTag, deleteTag, getTags } from '@/api/tags'
import type { Tag } from '@/api/types'
import { hasRole, Role } from '@/enums/role'
import { useUserStore } from '@/stores/user'
import { getErrorMessage } from '@/utils/format'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadingBlock from '@/components/ui/LoadingBlock.vue'

const message = useMessage()
const dialog = useDialog()
const userStore = useUserStore()

const tags = ref<Tag[]>([])
const name = ref('')
const loading = ref(true)
const saving = ref(false)
const deletingId = ref('')

const canCreate = computed(() => hasRole(userStore.role, Role.MODERATOR))
const canDelete = computed(() => hasRole(userStore.role, Role.ADMIN))

async function loadTags() {
  loading.value = true
  try {
    tags.value = await getTags()
  } catch (err) {
    message.error(getErrorMessage(err, '加载标签失败'))
  } finally {
    loading.value = false
  }
}

async function handleCreate() {
  const value = name.value.trim()
  if (!value || saving.value) return
  saving.value = true
  try {
    const tag = await createTag(value)
    tags.value = [...tags.value, tag].sort((a, b) => a.name.localeCompare(b.name))
    name.value = ''
    message.success('标签已创建')
  } catch (err) {
    message.error(getErrorMessage(err, '创建标签失败'))
  } finally {
    saving.value = false
  }
}

function handleDelete(tag: Tag) {
  dialog.warning({
    title: '删除标签',
    content: `删除“${tag.name}”后，所有图集上的这个标签也会被移除。`,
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

onMounted(loadTags)
</script>

<template>
  <section class="surface p-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 class="flex items-center gap-2 text-sm font-semibold text-ink">
          <PhTag :size="15" class="text-accent" />
          标签
        </h3>
        <p class="mt-1 text-xs leading-5 text-muted">
          标签用于图库检索。审核员及以上可以创建，管理员可以删除。
        </p>
      </div>
      <span class="text-[11px] text-muted">{{ tags.length }} 个标签</span>
    </div>

    <div v-if="canCreate" class="mt-4 flex gap-2">
      <n-input
        v-model:value="name"
        :maxlength="50"
        placeholder="新标签名称，最多 50 字"
        class="max-w-xs"
        @keyup.enter="handleCreate"
      />
      <button type="button" class="btn btn-primary btn-sm shrink-0" :disabled="saving || !name.trim()" @click="handleCreate">
        <PhSpinnerGap v-if="saving" :size="13" class="animate-spin" />
        <PhPlus v-else :size="13" weight="bold" />
        创建
      </button>
    </div>

    <LoadingBlock v-if="loading" compact />

    <EmptyState v-else-if="!tags.length" title="还没有标签" description="创建第一个标签，方便按主题组织图库。" compact />

    <div v-else class="mt-4 flex flex-wrap gap-1.5">
      <span
        v-for="tag in tags"
        :key="tag.id"
        class="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1 text-xs text-ink-soft"
      >
        {{ tag.name }}
        <button
          v-if="canDelete"
          type="button"
          class="grid size-4 place-items-center rounded-full text-muted transition hover:bg-danger-soft hover:text-danger"
          :disabled="deletingId === tag.id"
          title="删除标签"
          @click="handleDelete(tag)"
        >
          <PhSpinnerGap v-if="deletingId === tag.id" :size="10" class="animate-spin" />
          <PhTrash v-else :size="10" />
        </button>
      </span>
    </div>
  </section>
</template>
