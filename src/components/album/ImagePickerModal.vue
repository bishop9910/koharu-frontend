<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { PhCheck, PhPlus } from '@phosphor-icons/vue'
import { addAlbumImages, getAlbum } from '@/api/albums'
import { getMyImages } from '@/api/image'
import { ImageStatus } from '@/enums/status'
import type { AlbumDetail, MyImageListItem } from '@/api/types'
import { getErrorMessage } from '@/utils/format'
import { imageThumbnailUrl, withAccessToken } from '@/utils/media'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadingBlock from '@/components/ui/LoadingBlock.vue'

const props = defineProps<{
  show: boolean
  albumId: string | null
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
  saved: [album: AlbumDetail]
}>()

const message = useMessage()
const loading = ref(false)
const saving = ref(false)
const candidates = ref<MyImageListItem[]>([])
const selected = ref<string[]>([])
const includePending = ref(true)

const pendingCount = computed(
  () => candidates.value.filter((image) => image.status === ImageStatus.PENDING).length
)
const allSelected = computed(
  () => candidates.value.length > 0 && selected.value.length === candidates.value.length
)

async function collect(status: ImageStatus): Promise<MyImageListItem[]> {
  const all: MyImageListItem[] = []
  let page = 1
  while (true) {
    const result = await getMyImages({ page, limit: 100, status })
    all.push(...result.data)
    if (result.data.length < 100) break
    page += 1
  }
  return all
}

async function loadCandidates(albumId: string) {
  loading.value = true
  selected.value = []
  try {
    const album = await getAlbum(albumId)
    const existing = new Set(album.images.map((image) => image.id))
    const statuses = includePending.value
      ? [ImageStatus.APPROVED, ImageStatus.PENDING]
      : [ImageStatus.APPROVED]

    const lists = await Promise.all(statuses.map((status) => collect(status)))
    const merged = lists
      .flat()
      .filter((image) => !existing.has(image.id))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))

    candidates.value = merged
  } catch (error) {
    candidates.value = []
    message.error(getErrorMessage(error, '加载可添加的图片失败'))
  } finally {
    loading.value = false
  }
}

function isSelected(id: string) {
  return selected.value.includes(id)
}

function toggle(id: string) {
  selected.value = isSelected(id)
    ? selected.value.filter((item) => item !== id)
    : [...selected.value, id]
}

function toggleAll() {
  selected.value = allSelected.value ? [] : candidates.value.map((image) => image.id)
}

function handleShowChange(value: boolean) {
  emit('update:show', value)
}

async function submit() {
  if (!props.albumId || selected.value.length === 0) {
    message.warning('请先选择图片')
    return
  }

  saving.value = true
  try {
    const album = await addAlbumImages(props.albumId, { imageIds: selected.value })
    message.success(`已添加 ${selected.value.length} 张图片`)
    emit('saved', album)
    emit('update:show', false)
  } catch (error) {
    message.error(getErrorMessage(error, '添加图片失败'))
  } finally {
    saving.value = false
  }
}

watch(
  () => [props.show, props.albumId] as const,
  ([show, albumId]) => {
    if (show && albumId) void loadCandidates(albumId)
  }
)

watch(includePending, () => {
  if (props.show && props.albumId) void loadCandidates(props.albumId)
})
</script>

<template>
  <n-modal
    :show="show"
    preset="card"
    title="添加图片"
    style="width: 780px; max-width: calc(100vw - 32px)"
    @update:show="handleShowChange"
  >
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <label class="flex cursor-pointer items-center gap-2 text-sm text-ink-soft">
        <n-checkbox v-model:checked="includePending" />
        包含我上传的待审图片
        <span v-if="pendingCount" class="text-xs text-muted">（{{ pendingCount }} 张）</span>
      </label>
      <button
        v-if="candidates.length"
        type="button"
        class="text-xs text-accent hover:underline"
        @click="toggleAll"
      >
        {{ allSelected ? '取消全选' : '全选' }}
      </button>
    </div>

    <p v-if="includePending" class="mb-3 rounded-lg bg-accent-soft px-3 py-2 text-xs leading-5 text-accent-ink">
      归档待审图片会让整个图集进入评审队列，由审核员统一处理。
    </p>

    <LoadingBlock v-if="loading" compact label="正在读取你的作品…" />

    <div
      v-else-if="candidates.length"
      class="scrollbar-slim grid max-h-[52vh] grid-cols-2 gap-3 overflow-y-auto p-0.5 sm:grid-cols-4"
    >
      <button
        v-for="image in candidates"
        :key="image.id"
        type="button"
        class="group relative aspect-square overflow-hidden rounded-lg border bg-paper transition"
        :class="
          isSelected(image.id)
            ? 'border-accent ring-2 ring-accent/20'
            : 'border-line hover:border-line-strong'
        "
        :aria-pressed="isSelected(image.id)"
        @click="toggle(image.id)"
      >
        <img
          :src="withAccessToken(imageThumbnailUrl(image.id))"
          :alt="image.filename"
          class="size-full object-cover transition duration-200 group-hover:scale-[1.02]"
          loading="lazy"
        />
        <span
          v-if="image.status === ImageStatus.PENDING"
          class="absolute left-1.5 top-1.5 rounded bg-warning-soft/95 px-1.5 py-0.5 text-[10px] font-medium text-warning"
        >
          待审
        </span>
        <span
          v-if="isSelected(image.id)"
          class="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-accent text-white shadow"
        >
          <PhCheck :size="14" weight="bold" />
        </span>
      </button>
    </div>

    <EmptyState
      v-else
      compact
      title="没有可添加的图片"
      description="通过审核的图片，或你刚上传、仍在等待审核的图片都可以归档进来。"
    >
      <RouterLink :to="{ name: 'studio' }" class="btn btn-outline btn-sm">
        <PhPlus :size="14" weight="bold" />
        去创作中心上传
      </RouterLink>
    </EmptyState>

    <template #footer>
      <div class="flex items-center justify-between gap-3">
        <span class="text-xs text-muted">已选择 {{ selected.length }} 张</span>
        <div class="flex gap-2">
          <button type="button" class="btn btn-ghost btn-sm" @click="handleShowChange(false)">
            取消
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="saving || selected.length === 0"
            @click="submit"
          >
            {{ saving ? '添加中…' : '添加' }}
          </button>
        </div>
      </div>
    </template>
  </n-modal>
</template>
