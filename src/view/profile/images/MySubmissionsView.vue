<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import {
  PhArrowRight,
  PhDownloadSimple,
  PhFileZip,
  PhFolderSimple,
  PhImages,
  PhSpinnerGap
} from '@phosphor-icons/vue'
import { getAlbum, getAlbums } from '@/api/albums'
import { getMyImages } from '@/api/image'
import type { AlbumDetail, MyImageListItem } from '@/api/types'
import { ImageStatus } from '@/enums/status'
import { useUserStore } from '@/stores/user'
import { getErrorMessage } from '@/utils/format'
import { imagePreviewUrl, withAccessToken } from '@/utils/media'
import { albumZipName, downloadImagesAsZip, downloadSingleImage } from '@/utils/download'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadingBlock from '@/components/ui/LoadingBlock.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import ImageLightbox from '@/components/gallery/ImageLightbox.vue'

const router = useRouter()
const message = useMessage()
const userStore = useUserStore()

const loading = ref(true)
const error = ref('')
const images = ref<MyImageListItem[]>([])
const archivedAlbums = ref<{ album: AlbumDetail; cover: string | null }[]>([])
const downloadingId = ref<string | null>(null)
const zipping = ref(false)
const zipProgress = ref('')
const lightboxIndex = ref<number | null>(null)

const archivedImageIds = computed(
  () => new Set(archivedAlbums.value.flatMap(({ album }) => album.images.map((image) => image.id)))
)

const unarchivedImages = computed(() =>
  images.value.filter((image) => !archivedImageIds.value.has(image.id))
)

const lightboxImages = computed(() =>
  unarchivedImages.value.map((image) => ({
    id: image.id,
    filename: image.filename,
    status: image.status,
    size: image.size
  }))
)

async function fetchApproved() {
  const limit = 100
  let page = 1
  while (true) {
    const result = await getMyImages({ page, limit, status: ImageStatus.APPROVED })
    images.value.push(...result.data)
    if (result.data.length < limit) break
    page++
  }
}

async function fetchArchived() {
  const userId = userStore.userId
  if (!userId) return

  const limit = 100
  let page = 1
  const summaries = []

  while (true) {
    const result = await getAlbums({ page, limit })
    summaries.push(...result.data.filter((album) => album.ownerId === userId))
    if (result.data.length < limit) break
    page++
  }

  const details = await Promise.allSettled(summaries.map((album) => getAlbum(album.id)))
  archivedAlbums.value = details
    .filter((result): result is PromiseFulfilledResult<AlbumDetail> => result.status === 'fulfilled')
    .map(({ value: album }) => ({
      album,
      cover: album.images[0] ? withAccessToken(imagePreviewUrl(album.images[0].id)) : null
    }))
    .filter(({ album }) => album.images.length > 0)
    .sort((a, b) => b.album.images.length - a.album.images.length)
}

async function load() {
  loading.value = true
  error.value = ''
  images.value = []
  archivedAlbums.value = []
  try {
    await Promise.all([fetchApproved(), fetchArchived()])
  } catch (err) {
    error.value = getErrorMessage(err, '加载投稿失败')
  } finally {
    loading.value = false
  }
}

async function handleDownload(image: { id: string; filename?: string; status?: string }) {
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
    downloadingId.value = null
  }
}

async function handleZip() {
  if (!unarchivedImages.value.length) return
  zipping.value = true
  zipProgress.value = ''
  try {
    const result = await downloadImagesAsZip(
      unarchivedImages.value.map((image) => ({
        id: image.id,
        filename: image.filename || 'image',
        status: image.status
      })),
      {
        zipName: `my-submissions-${new Date().toISOString().slice(0, 10)}.zip`,
        onProgress: (done, total) => {
          zipProgress.value = `${done}/${total}`
        }
      }
    )
    if (result.failures.length) {
      message.warning(`已打包 ${result.saved} 张，${result.failures.length} 张失败`)
    } else {
      message.success(`已打包 ${result.saved} 张图片`)
    }
  } catch (err) {
    message.error(getErrorMessage(err, '打包下载失败'))
  } finally {
    zipping.value = false
    zipProgress.value = ''
  }
}

onMounted(load)
</script>

<template>
  <div>
    <AppPageHeader
      title="我的投稿"
      description="已通过审核的图片会显示在这里。放进图集的图片按图集归组，其余可以单独预览或下载。"
    >
      <template #actions>
        <button type="button" class="btn btn-primary btn-sm" @click="router.push({ name: 'studio' })">
          去创作中心
          <PhArrowRight :size="14" />
        </button>
      </template>
    </AppPageHeader>

    <LoadingBlock v-if="loading" label="正在整理你的投稿…" />

    <div v-else-if="error" class="surface px-6 py-12 text-center">
      <p class="text-sm text-ink">{{ error }}</p>
      <button type="button" class="btn btn-outline btn-sm mt-4" @click="load">重试</button>
    </div>

    <template v-else>
      <div class="mb-6 grid grid-cols-3 gap-3">
        <div class="surface px-4 py-3">
          <p class="text-[11px] text-muted">已通过</p>
          <p class="mt-1 text-2xl font-semibold tabular-nums text-ink">{{ images.length }}</p>
        </div>
        <div class="surface px-4 py-3">
          <p class="text-[11px] text-muted">已归档图集</p>
          <p class="mt-1 text-2xl font-semibold tabular-nums text-ink">{{ archivedAlbums.length }}</p>
        </div>
        <div class="surface px-4 py-3">
          <p class="text-[11px] text-muted">未归档图片</p>
          <p class="mt-1 text-2xl font-semibold tabular-nums text-ink">{{ unarchivedImages.length }}</p>
        </div>
      </div>

      <EmptyState
        v-if="!images.length && !archivedAlbums.length"
        title="还没有已通过的投稿"
        description="上传的图片通过审核后会出现在这里，可以按图集整理或直接下载。"
      >
        <template #actions>
          <button type="button" class="btn btn-primary btn-sm" @click="router.push({ name: 'studio' })">
            上传第一张图片
          </button>
        </template>
      </EmptyState>

      <template v-else>
        <section v-if="archivedAlbums.length" class="mb-8">
          <div class="mb-3 flex items-center gap-2">
            <PhFolderSimple :size="15" class="text-accent" />
            <h3 class="text-sm font-semibold text-ink">已归档图集</h3>
            <span class="text-[11px] text-muted">{{ archivedAlbums.length }}</span>
          </div>

          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <button
              v-for="item in archivedAlbums"
              :key="item.album.id"
              type="button"
              class="group surface-flat overflow-hidden text-left transition hover:border-line-strong"
              @click="router.push({ name: 'album-detail', params: { id: item.album.id } })"
            >
              <div class="aspect-[4/3] overflow-hidden bg-paper">
                <img
                  v-if="item.cover"
                  :src="item.cover"
                  :alt="item.album.title"
                  class="size-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  loading="lazy"
                />
                <div v-else class="grid size-full place-items-center text-muted">
                  <PhImages :size="26" />
                </div>
              </div>
              <div class="flex items-center justify-between gap-2 px-3 py-2.5">
                <div class="min-w-0">
                  <p class="truncate text-xs font-medium text-ink">{{ item.album.title }}</p>
                  <p class="mt-0.5 text-[10px] text-muted">
                    {{ item.album.images.length }} 张 · {{ item.album.visibility === 'private' ? '私有' : '公开' }}
                  </p>
                </div>
                <StatusBadge
                  v-if="item.album.reviewStatus === 'pending' || item.album.reviewStatus === 'rejected'"
                  :label="item.album.reviewStatus === 'pending' ? '待评审' : '已驳回'"
                  :tone="item.album.reviewStatus === 'pending' ? 'warning' : 'danger'"
                />
              </div>
            </button>
          </div>
        </section>

        <section>
          <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <PhImages :size="15" class="text-accent" />
              <h3 class="text-sm font-semibold text-ink">未归档图片</h3>
              <span class="text-[11px] text-muted">{{ unarchivedImages.length }}</span>
            </div>
            <button
              v-if="unarchivedImages.length"
              type="button"
              class="btn btn-outline btn-sm"
              :disabled="zipping"
              @click="handleZip"
            >
              <PhSpinnerGap v-if="zipping" :size="13" class="animate-spin" />
              <PhFileZip v-else :size="13" />
              {{ zipping ? `打包中 ${zipProgress}` : '打包下载全部' }}
            </button>
          </div>

          <div v-if="unarchivedImages.length" class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <div
              v-for="(image, index) in unarchivedImages"
              :key="image.id"
              class="group relative aspect-[4/3] cursor-zoom-in overflow-hidden rounded-lg border border-line bg-paper"
              @click="lightboxIndex = index"
            >
              <img
                :src="withAccessToken(imagePreviewUrl(image.id))"
                :alt="image.filename"
                class="size-full object-cover transition duration-300 group-hover:scale-[1.02]"
                loading="lazy"
              />
              <div class="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/60 to-transparent px-2.5 pb-2 pt-8 opacity-0 transition group-hover:opacity-100">
                <p class="truncate text-[11px] text-white">{{ image.filename }}</p>
                <button
                  type="button"
                  class="pointer-events-auto grid size-7 shrink-0 place-items-center rounded-full bg-white/90 text-ink transition hover:bg-white"
                  title="下载原图"
                  @click.stop="handleDownload(image)"
                >
                  <PhSpinnerGap v-if="downloadingId === image.id" :size="13" class="animate-spin" />
                  <PhDownloadSimple v-else :size="13" weight="bold" />
                </button>
              </div>
            </div>
          </div>

          <div v-else class="surface-flat px-5 py-8 text-center text-xs text-muted">
            所有已通过的图片都已归档进图集。
          </div>
        </section>
      </template>
    </template>

    <ImageLightbox
      v-model:index="lightboxIndex"
      :images="lightboxImages"
      downloadable
      @download="handleDownload"
      @close="lightboxIndex = null"
    />
  </div>
</template>
