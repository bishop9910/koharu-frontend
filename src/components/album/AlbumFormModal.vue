<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { PhCheck, PhLockSimple, PhSpinnerGap } from '@phosphor-icons/vue'
import { createAlbum, updateAlbum } from '@/api/albums'
import { getTags } from '@/api/tags'
import type { AlbumDetail, AlbumSummary, AlbumTag, AlbumVisibility } from '@/api/types'
import { hasRole, Role } from '@/enums/role'
import { useUserStore } from '@/stores/user'
import { getErrorMessage } from '@/utils/format'

type EditableAlbum = Pick<AlbumSummary, 'id' | 'title' | 'description' | 'visibility' | 'tags'>

const props = defineProps<{
  show: boolean
  album?: EditableAlbum | null
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
  saved: [album: AlbumDetail]
}>()

const message = useMessage()
const userStore = useUserStore()

const title = ref('')
const description = ref('')
const visibility = ref<AlbumVisibility>('public')
const selectedTags = ref<string[]>([])
const tags = ref<AlbumTag[]>([])
const saving = ref(false)

const isEdit = computed(() => Boolean(props.album?.id))
const isPrivate = computed({
  get: () => visibility.value === 'private',
  set: (value: boolean) => {
    visibility.value = value ? 'private' : 'public'
  }
})
const canSetVisibility = computed(
  () => !isEdit.value || hasRole(userStore.role, Role.ADMIN)
)

async function loadTags() {
  try {
    tags.value = await getTags()
  } catch {
    tags.value = []
  }
}

function resetForm() {
  title.value = props.album?.title ?? ''
  description.value = props.album?.description ?? ''
  visibility.value = props.album?.visibility ?? 'public'
  selectedTags.value = props.album?.tags.map((tag) => tag.name) ?? []
}

function toggleTag(name: string) {
  selectedTags.value = selectedTags.value.includes(name)
    ? selectedTags.value.filter((item) => item !== name)
    : [...selectedTags.value, name]
}

function close() {
  emit('update:show', false)
}

function handleShowChange(value: boolean) {
  emit('update:show', value)
}

async function submit() {
  const albumTitle = title.value.trim()
  if (!albumTitle) {
    message.warning('请输入图库名称')
    return
  }

  saving.value = true
  try {
    const payload = {
      title: albumTitle,
      description: description.value.trim() || (isEdit.value ? '' : undefined),
      ...(canSetVisibility.value ? { visibility: visibility.value } : {}),
      tags: selectedTags.value
    }
    const result =
      isEdit.value && props.album
        ? await updateAlbum(props.album.id, payload)
        : await createAlbum(payload)

    message.success(isEdit.value ? '图库已更新' : '图库已创建')
    emit('saved', result)
    close()
  } catch (err) {
    message.error(getErrorMessage(err, '保存图库失败'))
  } finally {
    saving.value = false
  }
}

watch(
  () => props.show,
  async (show) => {
    if (!show) return
    resetForm()
    await loadTags()
  }
)
</script>

<template>
  <n-modal
    :show="show"
    preset="card"
    :title="isEdit ? '编辑图库' : '创建图库'"
    style="width: 560px; max-width: calc(100vw - 32px)"
    @update:show="handleShowChange"
  >
    <div class="space-y-4">
      <div>
        <label class="field-label" for="album-title">名称</label>
        <n-input
          id="album-title"
          v-model:value="title"
          :maxlength="80"
          show-count
          placeholder="给图库起个名字"
          class="mt-1"
        />
      </div>

      <div>
        <label class="field-label" for="album-description">简介</label>
        <n-input
          id="album-description"
          v-model:value="description"
          type="textarea"
          :maxlength="500"
          show-count
          :autosize="{ minRows: 3, maxRows: 5 }"
          placeholder="这个图库收些什么？"
          class="mt-1"
        />
      </div>

      <div>
        <label class="field-label">标签</label>
        <div v-if="tags.length" class="mt-1.5 flex flex-wrap gap-1.5">
          <button
            v-for="tag in tags"
            :key="tag.id"
            type="button"
            class="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition"
            :class="
              selectedTags.includes(tag.name)
                ? 'border-accent bg-accent-soft text-accent-ink'
                : 'border-line bg-paper text-muted hover:border-line-strong hover:text-ink'
            "
            @click="toggleTag(tag.name)"
          >
            <PhCheck v-if="selectedTags.includes(tag.name)" :size="11" weight="bold" />
            {{ tag.name }}
          </button>
        </div>
        <p v-else class="mt-1 text-[11px] text-muted">暂无可用标签，可在创作中心由审核员创建。</p>
      </div>

      <div class="rounded-lg border border-line bg-paper/50 px-3 py-2.5">
        <n-checkbox v-model:checked="isPrivate" :disabled="!canSetVisibility">
          私有图库（仅自己和审核员可见）
        </n-checkbox>
        <p v-if="!canSetVisibility" class="mt-1 flex items-center gap-1 text-[10px] text-muted">
          <PhLockSimple :size="11" />
          修改已有图库的可见性需要管理员权限。
        </p>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn btn-ghost btn-sm" @click="close">取消</button>
        <button type="button" class="btn btn-primary btn-sm" :disabled="saving" @click="submit">
          <PhSpinnerGap v-if="saving" :size="13" class="animate-spin" />
          {{ isEdit ? '保存修改' : '创建图库' }}
        </button>
      </div>
    </template>
  </n-modal>
</template>
