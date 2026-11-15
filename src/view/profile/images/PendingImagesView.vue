<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useDialog, useMessage } from 'naive-ui'
import {
  PhDownloadSimple,
  PhSpinnerGap,
  PhTrash,
  PhUploadSimple
} from '@phosphor-icons/vue'
import { deleteImage, getMyImages } from '@/api/image'
import type { MyImageListItem } from '@/api/types'
import { ImageStatus } from '@/enums/status'
import { imagePreviewUrl } from '@/utils/media'
import { getErrorMessage } from '@/utils/format'
import { downloadSingleImage } from '@/utils/download'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadingBlock from '@/components/ui/LoadingBlock.vue'
import ImageLightbox from '@/components/gallery/ImageLightbox.vue'

const message = useMessage()
const dialog = useDialog()

const photos = ref<MyImageListItem[]>([])
const loading = ref(true)
const error = ref('')
const lightboxIndex = ref<number | null>(null)
const downloadingId = ref('')
const deletingId = ref('')

const lightboxImages = computed(() =>
  photos.value.map((image) => ({
    id: image.id,
    filename: image.filename,
    status: image.status
  }))
)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const all: MyImageListItem[] = []
    let page = 1
    while (true) {
      const result = await getMyImages({ page, limit: 100, status: ImageStatus.PENDING })
      all.push(...result.data)
      if (result.data.length < 100) break
      page += 1
    }
    photos.value = all
  } catch (err) {
    error.value = getErrorMessage(err, '加载待审核投稿失败')
  } finally {
    loading.value = false
  }
}

function open(image: MyImageListItem) {
  const index = photos.value.findIndex((item) => item.id === image.id)
  if (index >= 0) lightboxIndex.value = index
}

async function handleDownload(image: { id: string; filename?: string; status?: string }) {
  if (downloadingId.value) return
  downloadingId.value = image.id
  try {
    await downloadSingleImage({
      id: image.id,
      filename: image.filename || 'image',
      status: image.status
    })
  } catch (err) {
    message.error(getErrorMessage(err, '下载失败'))
  } finally {
    downloadingId.value = ''
  }
}

function remove(image: MyImageListItem) {
  dialog.warning({
    title: '删除投稿',
    content: `确认删除「${image.filename}」？删除后无法恢复。`,
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      deletingId.value = image.id
      try {
        await deleteImage(image.id)
        photos.value = photos.value.filter((item) => item.id !== image.id)
        message.success('已删除')
      } catch (err) {
        message.error(getErrorMessage(err, '删除失败'))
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
    <AppPageHeader title="待审核投稿" description="通过审核后，图片才会出现在公开图库和可归档列表中。">
      <template #meta>
        <p class="mt-2 text-xs text-muted">共 {{ photos.length }} 张待审核</p>
      </template>
      <template #actions>
        <RouterLink :to="{ name: 'studio' }" class="btn btn-primary btn-sm">
          <PhUploadSimple :size="15" weight="bold" />
          上传图片
        </RouterLink>
      </template>
    </AppPageHeader>

    <LoadingBlock v-if="loading" compact />

    <div v-else-if="error" class="surface px-6 py-12 text-center">
      <p class="text-sm text-ink">{{ error }}</p>
      <button type="button" class="btn btn-outline btn-sm mt-4" @click="load">重新加载</button>
    </div>

    <EmptyState
      v-else-if="photos.length === 0"
      title="没有待审核的投稿"
      description="上传新作品后会在这里等待审核，审核通过即可归档进图集。"
    >
      <RouterLink :to="{ name: 'studio' }" class="btn btn-primary btn-sm">去创作中心</RouterLink>
    </EmptyState>

    <div v-else class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      <div
        v-for="image in photos"
        :key="image.id"
        class="group relative aspect-[4/3] cursor-zoom-in overflow-hidden rounded-lg border border-line bg-paper"
        role="button"
        tabindex="0"
        :aria-label="`预览 ${image.filename}`"
        @click="open(image)"
        @keydown.enter="open(image)"
      >
        <img
          :src="imagePreviewUrl(image.id)"
          :alt="image.filename"
          class="size-full object-cover transition duration-300 group-hover:scale-[1.02]"
          loading="lazy"
        />
        <span
          class="absolute left-2 top-2 rounded bg-warning-soft/95 px-1.5 py-0.5 text-[10px] font-medium text-warning"
        >
          待审
        </span>

        <div class="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/60 to-transparent px-2 pb-2 pt-8">
          <p class="min-w-0 truncate text-[11px] text-white/90">{{ image.filename }}</p>
          <div class="flex shrink-0 gap-1">
            <button
              type="button"
              class="grid size-7 place-items-center rounded-md border border-white/20 bg-black/35 text-white transition hover:bg-black/60"
              aria-label="下载原图"
              @click.stop="handleDownload(image)"
            >
              <PhSpinnerGap v-if="downloadingId === image.id" :size="14" class="animate-spin" />
              <PhDownloadSimple v-else :size="14" weight="bold" />
            </button>
            <button
              type="button"
              class="grid size-7 place-items-center rounded-md border border-white/20 bg-black/35 text-white transition hover:bg-danger"
              aria-label="删除投稿"
              @click.stop="remove(image)"
            >
              <PhTrash :size="14" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <ImageLightbox
      v-model:index="lightboxIndex"
      :images="lightboxImages"
      @download="handleDownload"
    />
  </div>
</template>
