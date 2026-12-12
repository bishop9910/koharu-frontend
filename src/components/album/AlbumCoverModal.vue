<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { PhCheck, PhImages, PhSpinnerGap } from '@phosphor-icons/vue'
import { getAlbum, updateAlbum } from '@/api/albums'
import type { AlbumDetail, AlbumImage } from '@/api/types'
import { getErrorMessage } from '@/utils/format'
import { imagePreviewUrl } from '@/utils/media'

const props = defineProps<{
  show: boolean
  albumId: string | null
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
  saved: [album: AlbumDetail]
}>()

const message = useMessage()

const album = ref<AlbumDetail | null>(null)
const loading = ref(false)
const error = ref('')
const selectedId = ref<string | null>(null)
const failedIds = ref<string[]>([])
const saving = ref(false)

const images = computed<AlbumImage[]>(() => album.value?.images ?? [])
const currentCoverId = computed(() => album.value?.coverImageId ?? null)

async function load() {
  if (!props.albumId) return
  loading.value = true
  error.value = ''
  failedIds.value = []
  try {
    const loaded = await getAlbum(props.albumId)
    album.value = loaded
    selectedId.value = loaded.coverImageId
  } catch (err) {
    album.value = null
    error.value = getErrorMessage(err, '加载图库图片失败')
  } finally {
    loading.value = false
  }
}

watch(
  () => props.show,
  (show) => {
    if (show) void load()
  }
)

function close() {
  emit('update:show', false)
}

async function save(coverImageId: string | null) {
  if (!album.value || saving.value) return
  saving.value = true
  try {
    const updated = await updateAlbum(album.value.id, { coverImageId })
    emit('saved', updated)
    message.success(coverImageId ? '已设为图库封面' : '已恢复为默认封面')
    close()
  } catch (err) {
    message.error(getErrorMessage(err, '设置封面失败'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <n-modal
    :show="show"
    preset="card"
    title="设置图库封面"
    style="width: 620px; max-width: calc(100vw - 32px)"
    @update:show="emit('update:show', $event)"
  >
    <p class="text-xs leading-5 text-muted">
      封面会显示在「图库」列表的卡片上。不指定时自动使用图库里第一张已过审的图片；图片被移出或删除后会自动回退。
    </p>

    <div v-if="loading" class="mt-4 flex items-center gap-2 text-xs text-muted">
      <PhSpinnerGap :size="14" class="animate-spin" />
      正在读取图库图片…
    </div>

    <p
      v-else-if="error"
      class="mt-4 rounded-lg border border-danger/25 bg-danger-soft/45 px-3 py-2.5 text-[11px] leading-5 text-danger"
    >
      {{ error }}
    </p>

    <div
      v-else-if="!images.length"
      class="mt-4 flex items-center gap-2 rounded-lg border border-line bg-paper/60 px-3 py-3 text-[11px] leading-5 text-muted"
    >
      <PhImages :size="15" />
      这个图库还没有图片，先添加图片再来设置封面。
    </div>

    <div v-else class="mt-4 grid max-h-[46vh] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
      <button
        v-for="image in images"
        :key="image.id"
        type="button"
        class="group relative aspect-[4/3] overflow-hidden rounded-lg border bg-paper transition"
        :class="
          selectedId === image.id
            ? 'border-accent ring-2 ring-accent/35'
            : 'border-line hover:border-line-strong'
        "
        :aria-pressed="selectedId === image.id"
        :aria-label="`选择 ${image.filename} 作为封面`"
        @click="selectedId = image.id"
      >
        <img
          v-if="!failedIds.includes(image.id)"
          :src="imagePreviewUrl(image.id)"
          :alt="image.filename"
          class="size-full object-cover"
          loading="lazy"
          @error="failedIds = [...failedIds, image.id]"
        />
        <span v-else class="grid size-full place-items-center text-ink/30">
          <PhImages :size="20" />
        </span>

        <span
          v-if="selectedId === image.id"
          class="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-accent text-paper shadow-sm"
        >
          <PhCheck :size="12" weight="bold" />
        </span>
        <span
          v-else-if="currentCoverId === image.id"
          class="absolute left-1.5 top-1.5 rounded bg-ink/70 px-1.5 py-0.5 text-[10px] leading-4 text-paper backdrop-blur-sm"
        >
          当前封面
        </span>
      </button>
    </div>

    <template #footer>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <button type="button" class="btn btn-ghost btn-sm" :disabled="saving" @click="close">
          取消
        </button>
        <button
          v-if="currentCoverId && !loading"
          type="button"
          class="btn btn-outline btn-sm"
          :disabled="saving"
          @click="save(null)"
        >
          恢复默认
        </button>
        <button
          type="button"
          class="btn btn-primary btn-sm"
          :disabled="saving || !selectedId || !images.length"
          @click="selectedId && save(selectedId)"
        >
          <PhSpinnerGap v-if="saving" :size="13" class="animate-spin" />
          设为封面
        </button>
      </div>
    </template>
  </n-modal>
</template>
