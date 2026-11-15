<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useDialog, useMessage } from 'naive-ui'
import {
  PhArrowClockwise,
  PhDownloadSimple,
  PhPencilSimple,
  PhSpinnerGap,
  PhTrash
} from '@phosphor-icons/vue'
import { deleteImage, getMyImages, modifyImage } from '@/api/image'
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
const replacingId = ref('')
const input = ref<HTMLInputElement | null>(null)
const editTarget = ref<MyImageListItem | null>(null)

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
      const result = await getMyImages({ page, limit: 100, status: ImageStatus.REJECTED })
      all.push(...result.data)
      if (result.data.length < 100) break
      page += 1
    }
    photos.value = all
  } catch (err) {
    error.value = getErrorMessage(err, '加载未通过投稿失败')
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

function startReplace(image: MyImageListItem) {
  editTarget.value = image
  input.value?.click()
}

async function onFileChange(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  const image = editTarget.value
  if (!file || !image) return

  if (!file.type.startsWith('image/')) {
    message.warning('请选择图片文件')
    return
  }
  if (file.size > 20 * 1024 * 1024) {
    message.warning('图片不能超过 20MB')
    return
  }

  replacingId.value = image.id
  try {
    const formData = new FormData()
    formData.append('file', file)
    await modifyImage(image.id, formData)
    message.success('已替换，图片重新进入审核队列')
    await load()
  } catch (err) {
    message.error(getErrorMessage(err, '替换失败，可能已使用过修改机会'))
  } finally {
    replacingId.value = ''
    editTarget.value = null
  }
}

function remove(image: MyImageListItem) {
  dialog.warning({
    title: '删除投稿',
    content: `确认删除「${image.filename}」？删除后无法恢复。`,
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      try {
        await deleteImage(image.id)
        photos.value = photos.value.filter((item) => item.id !== image.id)
        message.success('已删除')
      } catch (err) {
        message.error(getErrorMessage(err, '删除失败'))
      }
    }
  })
}

onMounted(load)
</script>

<template>
  <div>
    <AppPageHeader
      title="未通过的投稿"
      description="每张图片有一次替换机会，替换后会重新进入审核队列。"
    >
      <template #meta>
        <p class="mt-2 text-xs text-muted">共 {{ photos.length }} 张未通过</p>
      </template>
    </AppPageHeader>

    <LoadingBlock v-if="loading" compact />

    <div v-else-if="error" class="surface px-6 py-12 text-center">
      <p class="text-sm text-ink">{{ error }}</p>
      <button type="button" class="btn btn-outline btn-sm mt-4" @click="load">重新加载</button>
    </div>

    <EmptyState
      v-else-if="photos.length === 0"
      title="没有被拒绝的投稿"
      description="如果图片未通过审核，会出现在这里并说明原因。"
    >
      <RouterLink :to="{ name: 'my-submissions' }" class="btn btn-outline btn-sm">
        查看我的投稿
      </RouterLink>
    </EmptyState>

    <div v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <article
        v-for="image in photos"
        :key="image.id"
        class="surface overflow-hidden"
      >
        <div
          class="relative aspect-[4/3] cursor-zoom-in overflow-hidden bg-paper"
          role="button"
          tabindex="0"
          :aria-label="`预览 ${image.filename}`"
          @click="open(image)"
          @keydown.enter="open(image)"
        >
          <img
            :src="imagePreviewUrl(image.id)"
            :alt="image.filename"
            class="size-full object-cover"
            loading="lazy"
          />
          <span class="absolute left-2 top-2 rounded bg-danger-soft/95 px-1.5 py-0.5 text-[10px] font-medium text-danger">
            未通过
          </span>
        </div>

        <div class="p-3">
          <p class="truncate text-xs text-ink-soft">{{ image.filename }}</p>
          <p class="mt-1.5 line-clamp-2 min-h-8 text-[11px] leading-4 text-danger/85">
            {{ image.rejectReason || '审核员未填写具体原因。' }}
          </p>

          <div class="mt-2.5 flex items-center gap-1.5 border-t border-line/70 pt-2.5">
            <button
              type="button"
              class="btn btn-outline btn-sm h-7 px-2 text-[11px]"
              @click="startReplace(image)"
            >
              <PhSpinnerGap v-if="replacingId === image.id" :size="12" class="animate-spin" />
              <PhPencilSimple v-else :size="12" />
              替换
            </button>
            <button
              type="button"
              class="btn btn-ghost btn-sm h-7 px-2 text-[11px]"
              @click="handleDownload(image)"
            >
              <PhDownloadSimple :size="12" />
              下载
            </button>
            <button
              type="button"
              class="btn btn-ghost btn-sm ml-auto h-7 px-2 text-[11px] text-danger hover:bg-danger-soft"
              @click="remove(image)"
            >
              <PhTrash :size="12" />
              删除
            </button>
          </div>
        </div>
      </article>
    </div>

    <p class="mt-4 flex items-center gap-1.5 text-xs text-muted">
      <PhArrowClockwise :size="13" />
      替换机会用尽后不可再修改，只能删除后重新上传。
    </p>

    <input
      ref="input"
      type="file"
      accept="image/*"
      class="hidden"
      @change="onFileChange"
    />

    <ImageLightbox
      v-model:index="lightboxIndex"
      :images="lightboxImages"
      @download="handleDownload"
    />
  </div>
</template>
