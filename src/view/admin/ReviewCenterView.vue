<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useDialog, useMessage } from 'naive-ui'
import {
  PhArrowClockwise,
  PhCheck,
  PhCheckSquare,
  PhFlag,
  PhImage,
  PhImages,
  PhSpinnerGap,
  PhSquare,
  PhUserCircle,
  PhX
} from '@phosphor-icons/vue'
import { getPendingImages, reviewImage } from '@/api/image'
import { getPendingAlbumReviews } from '@/api/album-reviews'
import { reviewAlbum } from '@/api/albums'
import { dismissAlbumReport, getAlbumReports, verifyAlbumReport } from '@/api/album-reports'
import { getPendingAvatars, reviewAvatar } from '@/api/avatars'
import type {
  AlbumReportItem,
  AlbumReportStatus,
  AlbumReviewItem,
  PendingAvatar,
  PendingImage,
  ReviewImageDecision
} from '@/api/types'
import { useAdminStore } from '@/stores/admin'
import { useUserStore } from '@/stores/user'
import { Role, hasRole } from '@/enums/role'
import { AvatarStatus, ImageStatus } from '@/enums/status'
import { ALBUM_REPORT_STATUS_LABEL } from '@/enums/album'
import { formatBytes, formatDateTime, getErrorMessage } from '@/utils/format'
import { imagePreviewUrl, withAccessToken } from '@/utils/media'
import { downloadSingleImage } from '@/utils/download'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadingBlock from '@/components/ui/LoadingBlock.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import ImageLightbox from '@/components/gallery/ImageLightbox.vue'

type TabKey = 'images' | 'albums' | 'reports' | 'avatars'

const route = useRoute()
const router = useRouter()
const message = useMessage()
const dialog = useDialog()
const adminStore = useAdminStore()
const userStore = useUserStore()

const isAdmin = computed(() => hasRole(userStore.role, Role.ADMIN))
const canSkipSelfReview = computed(() => isAdmin.value || userStore.reviewExempt)

const tab = ref<TabKey>(normalizeTab(route.query.tab))

const tabs = computed(() => [
  { key: 'images' as const, label: '图片审核', count: adminStore.counts.images, icon: PhImage },
  { key: 'albums' as const, label: '图集评审', count: adminStore.counts.albums, icon: PhImages },
  { key: 'reports' as const, label: '举报处理', count: adminStore.counts.reports, icon: PhFlag },
  { key: 'avatars' as const, label: '头像审核', count: adminStore.counts.avatars, icon: PhUserCircle }
])

function normalizeTab(value: unknown): TabKey {
  return value === 'albums' || value === 'reports' || value === 'avatars' ? value : 'images'
}

function selectTab(key: TabKey) {
  tab.value = key
  void router.replace({ query: { ...route.query, tab: key === 'images' ? undefined : key } })
}

watch(
  () => route.query.tab,
  (value) => {
    const next = normalizeTab(value)
    if (next !== tab.value) tab.value = next
  }
)

watch(
  tab,
  (value) => {
    if (value === 'images') void loadImages()
    else if (value === 'albums') void loadAlbums()
    else if (value === 'reports') void loadReports()
    else void loadAvatars()
  },
  { immediate: true }
)

function refreshCounts() {
  void adminStore.load(true)
}

/* ---------------- 图片审核 ---------------- */

const images = ref<PendingImage[]>([])
const imagesLoading = ref(false)
const imagesError = ref('')
const imagesPage = ref(1)
const imagesTotal = ref(0)
const imagesPageSize = 24
const busyImageId = ref('')
const selectedImageIds = ref<Set<string>>(new Set())
const imageLightboxIndex = ref<number | null>(null)

const imagePageCount = computed(() => Math.max(1, Math.ceil(imagesTotal.value / imagesPageSize)))
const selectableImages = computed(() => images.value.filter((image) => canReviewImage(image)))
const allImagesSelected = computed(
  () =>
    selectableImages.value.length > 0 &&
    selectableImages.value.every((image) => selectedImageIds.value.has(image.id))
)
const selectedImages = computed(() => images.value.filter((image) => selectedImageIds.value.has(image.id)))
const lightboxImages = computed(() =>
  images.value.map((image) => ({
    id: image.id,
    filename: image.filename,
    status: image.status
  }))
)

async function loadImages(page = imagesPage.value) {
  imagesLoading.value = true
  imagesError.value = ''
  try {
    const result = await getPendingImages({ page, limit: imagesPageSize })
    images.value = result.data
    imagesTotal.value = result.total
    imagesPage.value = result.page
    selectedImageIds.value = new Set()
  } catch (err) {
    imagesError.value = getErrorMessage(err, '加载待审图片失败')
  } finally {
    imagesLoading.value = false
  }
}

function toggleImage(id: string) {
  const next = new Set(selectedImageIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedImageIds.value = next
}

function toggleAllImages() {
  selectedImageIds.value = allImagesSelected.value
    ? new Set()
    : new Set(selectableImages.value.map((image) => image.id))
}

function canReviewImage(image: PendingImage) {
  return canSkipSelfReview.value || image.userId !== userStore.userId
}

async function approveImage(image: PendingImage) {
  if (!canReviewImage(image)) {
    message.warning('不能审核自己上传的图片')
    return
  }
  busyImageId.value = image.id
  try {
    await reviewImage(image.id, { status: ImageStatus.APPROVED })
    message.success('已通过')
    removeImageLocally(image.id)
  } catch (err) {
    message.error(getErrorMessage(err, '审核失败'))
  } finally {
    busyImageId.value = ''
  }
}

async function approveSelected() {
  const list = selectedImages.value.filter(canReviewImage)
  if (!list.length) return
  dialog.success({
    title: `通过 ${list.length} 张图片？`,
    content: '通过后图片会对所有访客可见。',
    positiveText: '全部通过',
    negativeText: '取消',
    onPositiveClick: async () => {
      let ok = 0
      for (const image of list) {
        try {
          await reviewImage(image.id, { status: ImageStatus.APPROVED })
          ok += 1
          removeImageLocally(image.id)
        } catch (err) {
          message.error(`${image.filename}：${getErrorMessage(err, '审核失败')}`)
        }
      }
      if (ok) message.success(`已通过 ${ok} 张图片`)
      refreshCounts()
    }
  })
}

function removeImageLocally(id: string) {
  images.value = images.value.filter((image) => image.id !== id)
  imagesTotal.value = Math.max(0, imagesTotal.value - 1)
  const next = new Set(selectedImageIds.value)
  next.delete(id)
  selectedImageIds.value = next
  refreshCounts()
  if (images.value.length === 0 && imagesTotal.value > 0) void loadImages(imagesPage.value)
}

/* 拒绝弹窗（图片 / 头像通用） */
const rejectOpen = ref(false)
const rejectReason = ref('')
const rejectKind = ref<'image' | 'bulk-images' | 'avatar'>('image')
const rejectImageId = ref('')
const rejectAvatar = ref<PendingAvatar | null>(null)
const rejectBusy = ref(false)
const rejectPresets = ['内容不清晰', '重复上传', '包含违规内容', '与图库主题不符']

function openRejectImage(image: PendingImage) {
  if (!canReviewImage(image)) {
    message.warning('不能审核自己上传的图片')
    return
  }
  rejectKind.value = 'image'
  rejectImageId.value = image.id
  rejectReason.value = ''
  rejectOpen.value = true
}

function openRejectSelected() {
  if (!selectedImages.value.length) return
  rejectKind.value = 'bulk-images'
  rejectReason.value = ''
  rejectOpen.value = true
}

function openRejectAvatar(avatar: PendingAvatar) {
  if (!canReviewAvatar(avatar)) {
    message.warning('不能审核自己的头像')
    return
  }
  rejectKind.value = 'avatar'
  rejectAvatar.value = avatar
  rejectReason.value = ''
  rejectOpen.value = true
}

async function confirmReject() {
  const reason = rejectReason.value.trim()
  if (!reason) {
    message.warning('请填写拒绝原因')
    return
  }
  rejectBusy.value = true
  try {
    if (rejectKind.value === 'avatar') {
      const avatar = rejectAvatar.value
      if (!avatar) return
      await reviewAvatar(avatar.userId, { status: AvatarStatus.REJECTED, reason })
      avatars.value = avatars.value.filter((item) => item.userId !== avatar.userId)
      message.success('已拒绝该头像')
      refreshCounts()
    } else if (rejectKind.value === 'bulk-images') {
      const list = selectedImages.value.filter(canReviewImage)
      let ok = 0
      for (const image of list) {
        try {
          await reviewImage(image.id, { status: ImageStatus.REJECTED, reason })
          ok += 1
          removeImageLocally(image.id)
        } catch (err) {
          message.error(`${image.filename}：${getErrorMessage(err, '审核失败')}`)
        }
      }
      if (ok) message.success(`已拒绝 ${ok} 张图片`)
    } else {
      await reviewImage(rejectImageId.value, { status: ImageStatus.REJECTED, reason })
      message.success('已拒绝')
      removeImageLocally(rejectImageId.value)
    }
    rejectOpen.value = false
  } catch (err) {
    message.error(getErrorMessage(err, '操作失败'))
  } finally {
    rejectBusy.value = false
  }
}

async function downloadImage(image: { id: string; filename?: string; status?: string }) {
  try {
    await downloadSingleImage({
      id: image.id,
      filename: image.filename || 'image',
      status: image.status
    })
  } catch (err) {
    message.error(getErrorMessage(err, '下载失败'))
  }
}

/* ---------------- 图集评审 ---------------- */

const albums = ref<AlbumReviewItem[]>([])
const albumsLoading = ref(false)
const albumsError = ref('')
const albumsPage = ref(1)
const albumsTotal = ref(0)
const albumsPageSize = 12
const activeAlbum = ref<AlbumReviewItem | null>(null)
const albumModalOpen = ref(false)
const albumBusy = ref(false)
const albumReason = ref('')
const albumRejectOpen = ref(false)
const albumDecisions = ref<Record<string, 'approved' | 'rejected'>>({})
const albumRejectIds = ref<Set<string>>(new Set())

const albumPageCount = computed(() => Math.max(1, Math.ceil(albumsTotal.value / albumsPageSize)))
const pendingAlbumImages = computed(
  () => activeAlbum.value?.images.filter((image) => image.status === ImageStatus.PENDING) ?? []
)
const approvedAlbumImages = computed(
  () => activeAlbum.value?.images.filter((image) => image.status === ImageStatus.APPROVED) ?? []
)
const albumIsOwn = computed(
  () => Boolean(activeAlbum.value && activeAlbum.value.ownerId === userStore.userId)
)
const albumBlocked = computed(() => albumIsOwn.value && !canSkipSelfReview.value)

async function loadAlbums(page = albumsPage.value) {
  albumsLoading.value = true
  albumsError.value = ''
  try {
    const result = await getPendingAlbumReviews({ page, limit: albumsPageSize })
    albums.value = result.data
    albumsTotal.value = result.total
    albumsPage.value = result.page
  } catch (err) {
    albumsError.value = getErrorMessage(err, '加载待评审图集失败')
  } finally {
    albumsLoading.value = false
  }
}

function openAlbumReview(album: AlbumReviewItem) {
  activeAlbum.value = album
  albumDecisions.value = {}
  albumRejectIds.value = new Set()
  albumReason.value = ''
  albumRejectOpen.value = false
  albumModalOpen.value = true
}

const hasRejectedAlbumDecision = computed(() =>
  Object.values(albumDecisions.value).some((status) => status === 'rejected')
)

function setDecision(imageId: string, status: 'approved' | 'rejected') {
  const next = { ...albumDecisions.value }
  if (next[imageId] === status) delete next[imageId]
  else next[imageId] = status
  albumDecisions.value = next
}

function toggleAlbumRejectImage(id: string) {
  const next = new Set(albumRejectIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  albumRejectIds.value = next
}

async function submitAlbum(status: 'approved' | 'rejected') {
  const album = activeAlbum.value
  if (!album) return
  if (albumBlocked.value) {
    message.warning('不能审核自己的图集')
    return
  }

  const albumReasonText = albumReason.value.trim()
  // 未单独选择的待审图片跟随整集结果；显式选择则覆盖。
  const decided = pendingAlbumImages.value.map((image) => ({
    image,
    status: albumDecisions.value[image.id] ?? status
  }))
  const hasRejectedDecision = decided.some((item) => item.status === 'rejected')

  if (!albumReasonText && (status === 'rejected' || hasRejectedDecision)) {
    message.warning(status === 'rejected' ? '驳回整集时必须填写原因' : '驳回待审图片时必须填写原因')
    return
  }

  const decisions: ReviewImageDecision[] = decided.map(({ image, status: imageStatus }) => ({
    id: image.id,
    status: imageStatus === 'approved' ? ImageStatus.APPROVED : ImageStatus.REJECTED
  }))

  const reviewStatus =
    status === 'approved' ? ImageStatus.APPROVED : ImageStatus.REJECTED

  albumBusy.value = true
  try {
    await reviewAlbum(album.id, {
      status: reviewStatus,
      reason: status === 'rejected' || hasRejectedDecision ? albumReasonText : undefined,
      // 下架已过审图片只能随“驳回整集”提交。
      rejectImageIds:
        status === 'rejected' && albumRejectIds.value.size
          ? Array.from(albumRejectIds.value)
          : undefined,
      imageDecisions: decisions.length ? decisions : undefined
    })
    message.success(status === 'approved' ? '图集已通过' : '图集已驳回')
    albumModalOpen.value = false
    activeAlbum.value = null
    await loadAlbums()
    refreshCounts()
  } catch (err) {
    message.error(getErrorMessage(err, '提交评审失败'))
  } finally {
    albumBusy.value = false
  }
}

/* ---------------- 举报 ---------------- */

const reports = ref<AlbumReportItem[]>([])
const reportsLoading = ref(false)
const reportsError = ref('')
const reportsPage = ref(1)
const reportsTotal = ref(0)
const reportsPageSize = 20
const reportFilter = ref<AlbumReportStatus | 'all'>('pending')
const reportTarget = ref<AlbumReportItem | null>(null)
const reportNote = ref('')
const reportVerifyOpen = ref(false)
const reportBusy = ref('')

const reportPageCount = computed(() => Math.max(1, Math.ceil(reportsTotal.value / reportsPageSize)))

async function loadReports(page = reportsPage.value) {
  reportsLoading.value = true
  reportsError.value = ''
  try {
    const result = await getAlbumReports({
      page,
      limit: reportsPageSize,
      status: reportFilter.value === 'all' ? undefined : reportFilter.value
    })
    reports.value = result.data
    reportsTotal.value = result.total
    reportsPage.value = result.page
  } catch (err) {
    reportsError.value = getErrorMessage(err, '加载举报列表失败')
  } finally {
    reportsLoading.value = false
  }
}

function openVerify(report: AlbumReportItem) {
  reportTarget.value = report
  reportNote.value = ''
  reportVerifyOpen.value = true
}

async function confirmVerify() {
  const report = reportTarget.value
  if (!report) return
  reportBusy.value = report.id
  try {
    await verifyAlbumReport(report.id, { note: reportNote.value.trim() || undefined })
    message.success('举报已核实，相关图集或图片已进入待审')
    reportVerifyOpen.value = false
    reportTarget.value = null
    await loadReports()
    refreshCounts()
  } catch (err) {
    message.error(getErrorMessage(err, '操作失败'))
  } finally {
    reportBusy.value = ''
  }
}

function dismissReport(report: AlbumReportItem) {
  dialog.warning({
    title: '忽略这条举报？',
    content: '忽略后举报会标记为已驳回，图集状态不会改变。',
    positiveText: '忽略举报',
    negativeText: '取消',
    onPositiveClick: async () => {
      reportBusy.value = report.id
      try {
        await dismissAlbumReport(report.id, {})
        message.success('已忽略')
        await loadReports()
        refreshCounts()
      } catch (err) {
        message.error(getErrorMessage(err, '操作失败'))
      } finally {
        reportBusy.value = ''
      }
    }
  })
}

/* ---------------- 头像审核 ---------------- */

const avatars = ref<PendingAvatar[]>([])
const avatarsLoading = ref(false)
const avatarsError = ref('')
const avatarsPage = ref(1)
const avatarsTotal = ref(0)
const avatarsPageSize = 24
const busyAvatarId = ref('')
const avatarRejectOpen = ref(false)
const avatarRejectTarget = ref<PendingAvatar | null>(null)

const avatarPageCount = computed(() => Math.max(1, Math.ceil(avatarsTotal.value / avatarsPageSize)))

async function loadAvatars(page = avatarsPage.value) {
  avatarsLoading.value = true
  avatarsError.value = ''
  try {
    const result = await getPendingAvatars({ page, limit: avatarsPageSize })
    avatars.value = result.data
    avatarsTotal.value = result.total
    avatarsPage.value = result.page
  } catch (err) {
    avatarsError.value = getErrorMessage(err, '加载待审头像失败')
  } finally {
    avatarsLoading.value = false
  }
}

function canReviewAvatar(avatar: PendingAvatar) {
  return canSkipSelfReview.value || avatar.userId !== userStore.userId
}

async function approveAvatar(avatar: PendingAvatar) {
  if (!canReviewAvatar(avatar)) {
    message.warning('不能审核自己的头像')
    return
  }
  busyAvatarId.value = avatar.userId
  try {
    await reviewAvatar(avatar.userId, { status: AvatarStatus.APPROVED })
    avatars.value = avatars.value.filter((item) => item.userId !== avatar.userId)
    avatarsTotal.value = Math.max(0, avatarsTotal.value - 1)
    message.success('头像已通过')
    refreshCounts()
  } catch (err) {
    message.error(getErrorMessage(err, '审核失败'))
  } finally {
    busyAvatarId.value = ''
  }
}

function openAvatarReject(avatar: PendingAvatar) {
  if (!canReviewAvatar(avatar)) {
    message.warning('不能审核自己的头像')
    return
  }
  avatarRejectTarget.value = avatar
  rejectReason.value = ''
  avatarRejectOpen.value = true
}

async function confirmAvatarReject() {
  const avatar = avatarRejectTarget.value
  if (!avatar) return
  const reason = rejectReason.value.trim()
  if (!reason) {
    message.warning('请填写拒绝原因')
    return
  }
  busyAvatarId.value = avatar.userId
  try {
    await reviewAvatar(avatar.userId, { status: AvatarStatus.REJECTED, reason })
    avatars.value = avatars.value.filter((item) => item.userId !== avatar.userId)
    avatarsTotal.value = Math.max(0, avatarsTotal.value - 1)
    avatarRejectOpen.value = false
    avatarRejectTarget.value = null
    message.success('头像已拒绝并回退')
    refreshCounts()
  } catch (err) {
    message.error(getErrorMessage(err, '审核失败'))
  } finally {
    busyAvatarId.value = ''
  }
}

function avatarUrl(avatar: PendingAvatar) {
  return withAccessToken(avatar.imageUrl)
}

onMounted(() => {
  void adminStore.load()
})
</script>

<template>
  <div>
    <AppPageHeader
      title="审核中心"
      description="按队列处理图片、整集、举报和头像。所有操作都会记入审计日志。"
    >
      <template #actions>
        <button type="button" class="btn btn-outline btn-sm" @click="refreshCounts">
          <PhArrowClockwise :size="14" />
          刷新队列
        </button>
      </template>
    </AppPageHeader>

    <div class="mb-5 flex gap-1 overflow-x-auto border-b border-line pb-px">
      <button
        v-for="item in tabs"
        :key="item.key"
        type="button"
        class="relative flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-[13px] transition"
        :class="tab === item.key ? 'font-medium text-ink' : 'text-muted hover:text-ink'"
        @click="selectTab(item.key)"
      >
        <component :is="item.icon" :size="15" />
        {{ item.label }}
        <span
          v-if="item.count"
          class="rounded-full px-1.5 py-0.5 text-[10px] leading-none"
          :class="tab === item.key ? 'bg-accent text-white' : 'bg-paper text-muted'"
        >
          {{ item.count > 99 ? '99+' : item.count }}
        </span>
        <span
          v-if="tab === item.key"
          class="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent"
        />
      </button>
    </div>

    <!-- 图片 -->
    <section v-if="tab === 'images'">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="btn btn-ghost btn-sm px-2"
            :disabled="images.length === 0"
            @click="toggleAllImages"
          >
            <component :is="allImagesSelected ? PhCheckSquare : PhSquare" :size="15" />
            {{ allImagesSelected ? '取消全选' : '全选本页' }}
          </button>
          <span class="text-xs text-muted">已选 {{ selectedImageIds.size }} 张</span>
        </div>
        <div class="flex gap-2">
          <button
            type="button"
            class="btn btn-outline btn-sm"
            :disabled="!selectedImageIds.size"
            @click="approveSelected"
          >
            <PhCheck :size="14" weight="bold" />
            批量通过
          </button>
          <button
            type="button"
            class="btn btn-danger btn-sm"
            :disabled="!selectedImageIds.size"
            @click="openRejectSelected"
          >
            <PhX :size="14" weight="bold" />
            批量拒绝
          </button>
        </div>
      </div>

      <LoadingBlock v-if="imagesLoading" compact />

      <div v-else-if="imagesError" class="surface px-6 py-12 text-center">
        <p class="text-sm text-ink">{{ imagesError }}</p>
        <button type="button" class="btn btn-outline btn-sm mt-4" @click="loadImages()">重试</button>
      </div>

      <EmptyState
        v-else-if="images.length === 0"
        title="图片队列已清空"
        description="新的投稿会按上传时间排到这里。"
      />

      <div v-else class="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        <article
          v-for="image in images"
          :key="image.id"
          class="surface overflow-hidden"
        >
          <div class="relative aspect-[4/3] bg-paper">
            <img
              :src="imagePreviewUrl(image.id)"
              :alt="image.filename"
              class="size-full cursor-zoom-in object-cover"
              loading="lazy"
              @click="imageLightboxIndex = images.findIndex((item) => item.id === image.id)"
            />
            <button
              type="button"
              class="absolute left-2 top-2 grid size-5 place-items-center rounded border border-white/60 bg-black/30 text-white disabled:cursor-not-allowed disabled:opacity-35"
              :disabled="!canReviewImage(image)"
              :aria-label="selectedImageIds.has(image.id) ? '取消选择' : '选择图片'"
              @click="toggleImage(image.id)"
            >
              <component :is="selectedImageIds.has(image.id) ? PhCheckSquare : PhSquare" :size="14" :weight="selectedImageIds.has(image.id) ? 'fill' : 'regular'" />
            </button>
            <span class="absolute right-2 top-2 rounded bg-black/45 px-1.5 py-0.5 text-[10px] text-white">
              {{ image.username || '未知用户' }}
            </span>
          </div>
          <div class="p-3">
            <p class="truncate text-xs font-medium text-ink">{{ image.filename }}</p>
            <p class="mt-0.5 text-[11px] text-muted">
              {{ formatBytes(image.size) }} · {{ image.width ?? '?' }}×{{ image.height ?? '?' }} · {{ formatDateTime(image.createdAt) }}
            </p>
            <div class="mt-2 flex items-center gap-1.5">
              <button
                type="button"
                class="btn btn-accent btn-sm h-7 flex-1 px-2 text-[11px]"
                :disabled="busyImageId === image.id || !canReviewImage(image)"
                @click="approveImage(image)"
              >
                <PhSpinnerGap v-if="busyImageId === image.id" :size="12" class="animate-spin" />
                <PhCheck v-else :size="12" weight="bold" />
                通过
              </button>
              <button
                type="button"
                class="btn btn-outline btn-sm h-7 flex-1 px-2 text-[11px] text-danger hover:border-danger/40 hover:bg-danger-soft"
                :disabled="busyImageId === image.id || !canReviewImage(image)"
                @click="openRejectImage(image)"
              >
                <PhX :size="12" weight="bold" />
                拒绝
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-sm h-7 px-2 text-[11px]"
                aria-label="下载原图"
                @click="downloadImage(image)"
              >
                下载
              </button>
            </div>
            <p v-if="!canReviewImage(image)" class="mt-1.5 text-[10px] text-warning">本人上传，不能自审</p>
          </div>
        </article>
      </div>

      <div v-if="imagesTotal > imagesPageSize" class="mt-5 flex justify-center">
        <n-pagination
          :page="imagesPage"
          :page-count="imagePageCount"
          :page-size="imagesPageSize"
          @update:page="loadImages"
        />
      </div>

      <ImageLightbox
        v-model:index="imageLightboxIndex"
        :images="lightboxImages"
        @download="downloadImage"
      />
    </section>

    <!-- 图集 -->
    <section v-else-if="tab === 'albums'">
      <LoadingBlock v-if="albumsLoading" compact />

      <div v-else-if="albumsError" class="surface px-6 py-12 text-center">
        <p class="text-sm text-ink">{{ albumsError }}</p>
        <button type="button" class="btn btn-outline btn-sm mt-4" @click="loadAlbums()">重试</button>
      </div>

      <EmptyState
        v-else-if="albums.length === 0"
        title="没有待评审的图集"
        description="作者重新提交或举报核实后，图集才会进入整集评审。"
      />

      <div v-else class="space-y-3">
        <article
          v-for="album in albums"
          :key="album.id"
          class="surface p-4 sm:p-5"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <RouterLink
                  :to="{ name: 'album-detail', params: { id: album.id } }"
                  class="truncate text-sm font-semibold text-ink hover:text-accent"
                >
                  {{ album.title }}
                </RouterLink>
                <StatusBadge label="待评审" tone="warning" />
                <StatusBadge v-if="album.ownerId === userStore.userId" label="自己的图集" tone="neutral" />
              </div>
              <p class="mt-1 text-[11px] text-muted">
                {{ album.owner?.username || '未知作者' }} · 提交于 {{ formatDateTime(album.reviewSubmittedAt || album.updatedAt) }}
                · {{ album.pendingImageCount }} 张待审 · {{ album.reports.length }} 条举报
              </p>
              <p v-if="album.description" class="mt-1 line-clamp-1 text-xs text-ink-soft">{{ album.description }}</p>
            </div>
            <button type="button" class="btn btn-outline btn-sm" @click="openAlbumReview(album)">
              开始评审
            </button>
          </div>

          <div class="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-8">
            <div
              v-for="image in album.images.slice(0, 8)"
              :key="image.id"
              class="relative aspect-square overflow-hidden rounded border border-line bg-paper"
            >
              <img :src="imagePreviewUrl(image.id)" :alt="image.filename" class="size-full object-cover" loading="lazy" />
              <span
                v-if="image.status === 'pending'"
                class="absolute inset-x-0 bottom-0 bg-warning/85 px-1 py-0.5 text-center text-[9px] text-white"
              >
                待审
              </span>
            </div>
          </div>

          <div v-if="album.reports.length" class="mt-3 rounded-lg border border-danger/20 bg-danger-soft/50 px-3 py-2">
            <p class="flex items-center gap-1.5 text-[11px] font-medium text-danger">
              <PhFlag :size="12" />
              被举报 {{ album.reports.length }} 次
            </p>
            <p class="mt-0.5 line-clamp-1 text-[11px] text-danger/80">
              {{ album.reports[0]?.reason }}<span v-if="album.reports[0]?.detail">：{{ album.reports[0]?.detail }}</span>
            </p>
          </div>
        </article>
      </div>

      <div v-if="albumsTotal > albumsPageSize" class="mt-5 flex justify-center">
        <n-pagination
          :page="albumsPage"
          :page-count="albumPageCount"
          :page-size="albumsPageSize"
          @update:page="loadAlbums"
        />
      </div>
    </section>

    <!-- 举报 -->
    <section v-else-if="tab === 'reports'">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p class="text-xs text-muted">核实会重新打开图集或图片的审核状态；忽略不会改变内容。</p>
        <n-select
          v-model:value="reportFilter"
          :options="[
            { label: '待处理', value: 'pending' },
            { label: '全部', value: 'all' },
            { label: '已核实', value: 'verified' },
            { label: '已驳回', value: 'dismissed' },
            { label: '已处理', value: 'resolved' }
          ]"
          size="small"
          class="w-32"
          @update:value="loadReports(1)"
        />
      </div>

      <LoadingBlock v-if="reportsLoading" compact />

      <div v-else-if="reportsError" class="surface px-6 py-12 text-center">
        <p class="text-sm text-ink">{{ reportsError }}</p>
        <button type="button" class="btn btn-outline btn-sm mt-4" @click="loadReports()">重试</button>
      </div>

      <EmptyState
        v-else-if="reports.length === 0"
        title="没有待处理举报"
        description="被举报的内容核实后会出现在这里。"
      />

      <div v-else class="space-y-3">
        <article
          v-for="report in reports"
          :key="report.id"
          class="surface p-4"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <RouterLink
                  :to="{ name: 'album-detail', params: { id: report.albumId } }"
                  class="text-sm font-semibold text-ink hover:text-accent"
                >
                  {{ report.album?.title || '未知图集' }}
                </RouterLink>
                <StatusBadge
                  :label="ALBUM_REPORT_STATUS_LABEL[report.status]"
                  :tone="
                    report.status === 'pending'
                      ? 'warning'
                      : report.status === 'verified' || report.status === 'resolved'
                        ? 'success'
                        : 'neutral'
                  "
                />
                <span v-if="report.imageId" class="rounded bg-paper px-1.5 py-0.5 text-[10px] text-muted">针对单图</span>
              </div>
              <p class="mt-1 text-[11px] text-muted">
                {{ report.reporter?.username || '匿名用户' }} 举报于 {{ formatDateTime(report.createdAt) }}
                · 作者 {{ report.album?.ownerUsername || '未知' }}
              </p>
              <p class="mt-2 text-xs font-medium text-ink">{{ report.reason }}</p>
              <p v-if="report.detail" class="mt-1 rounded-lg bg-paper px-3 py-2 text-xs leading-5 text-ink-soft">
                {{ report.detail }}
              </p>
              <p v-if="report.resolutionNote" class="mt-1 text-[11px] text-muted">处理备注：{{ report.resolutionNote }}</p>
            </div>

            <div v-if="report.status === 'pending'" class="flex shrink-0 gap-2">
              <button type="button" class="btn btn-accent btn-sm" @click="openVerify(report)">
                <PhCheck :size="13" weight="bold" />
                核实
              </button>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                :disabled="reportBusy === report.id"
                @click="dismissReport(report)"
              >
                <PhX :size="13" />
                忽略
              </button>
            </div>
          </div>
        </article>
      </div>

      <div v-if="reportsTotal > reportsPageSize" class="mt-5 flex justify-center">
        <n-pagination
          :page="reportsPage"
          :page-count="reportPageCount"
          :page-size="reportsPageSize"
          @update:page="loadReports"
        />
      </div>
    </section>

    <!-- 头像 -->
    <section v-else>
      <LoadingBlock v-if="avatarsLoading" compact />

      <div v-else-if="avatarsError" class="surface px-6 py-12 text-center">
        <p class="text-sm text-ink">{{ avatarsError }}</p>
        <button type="button" class="btn btn-outline btn-sm mt-4" @click="loadAvatars()">重试</button>
      </div>

      <EmptyState
        v-else-if="avatars.length === 0"
        title="没有待审头像"
        description="用户提交新头像后会进入这个队列。"
      />

      <div v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <article v-for="avatar in avatars" :key="avatar.submissionId" class="surface flex gap-4 p-4">
          <img
            :src="avatarUrl(avatar)"
            :alt="avatar.username || '头像'"
            class="size-24 shrink-0 rounded-xl border border-line object-cover"
          />
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <p class="truncate text-sm font-semibold text-ink">{{ avatar.username || '未知用户' }}</p>
              <StatusBadge v-if="avatar.userId === userStore.userId" label="自己" tone="neutral" />
            </div>
            <p class="mt-0.5 text-[11px] text-muted">提交于 {{ formatDateTime(avatar.createdAt) }}</p>
            <div class="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                class="btn btn-accent btn-sm"
                :disabled="busyAvatarId === avatar.userId || !canReviewAvatar(avatar)"
                @click="approveAvatar(avatar)"
              >
                <PhSpinnerGap v-if="busyAvatarId === avatar.userId" :size="13" class="animate-spin" />
                <PhCheck v-else :size="13" weight="bold" />
                通过
              </button>
              <button
                type="button"
                class="btn btn-outline btn-sm text-danger"
                :disabled="busyAvatarId === avatar.userId || !canReviewAvatar(avatar)"
                @click="openAvatarReject(avatar)"
              >
                <PhX :size="13" />
                拒绝
              </button>
            </div>
            <p v-if="!canReviewAvatar(avatar)" class="mt-2 text-[10px] text-warning">不能审核自己的头像</p>
          </div>
        </article>
      </div>

      <div v-if="avatarsTotal > avatarsPageSize" class="mt-5 flex justify-center">
        <n-pagination
          :page="avatarsPage"
          :page-count="avatarPageCount"
          :page-size="avatarsPageSize"
          @update:page="loadAvatars"
        />
      </div>
    </section>

    <!-- 图片拒绝弹窗 -->
    <n-modal
      v-model:show="rejectOpen"
      preset="card"
      title="填写拒绝原因"
      class="w-[min(92vw,460px)]"
      :bordered="false"
    >
      <p class="text-xs leading-5 text-muted">原因会展示给作者，方便其修改或重新上传。</p>
      <div class="mt-3 flex flex-wrap gap-1.5">
        <button
          v-for="preset in rejectPresets"
          :key="preset"
          type="button"
          class="chip"
          @click="rejectReason = preset"
        >
          {{ preset }}
        </button>
      </div>
      <n-input
        v-model:value="rejectReason"
        type="textarea"
        :autosize="{ minRows: 3, maxRows: 6 }"
        placeholder="补充具体原因…"
        class="mt-3"
        maxlength="200"
        show-count
      />
      <template #footer>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn btn-ghost btn-sm" @click="rejectOpen = false">取消</button>
          <button type="button" class="btn btn-danger btn-sm" :disabled="rejectBusy" @click="confirmReject">
            <PhSpinnerGap v-if="rejectBusy" :size="13" class="animate-spin" />
            确认拒绝
          </button>
        </div>
      </template>
    </n-modal>

    <!-- 头像拒绝弹窗 -->
    <n-modal
      v-model:show="avatarRejectOpen"
      preset="card"
      title="拒绝头像"
      class="w-[min(92vw,440px)]"
      :bordered="false"
    >
      <p class="text-xs leading-5 text-muted">拒绝后用户会恢复上一个头像，并收到原因。</p>
      <n-input
        v-model:value="rejectReason"
        type="textarea"
        :autosize="{ minRows: 3, maxRows: 6 }"
        placeholder="例如：头像不清晰、包含违规内容…"
        class="mt-3"
        maxlength="200"
        show-count
      />
      <template #footer>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn btn-ghost btn-sm" @click="avatarRejectOpen = false">取消</button>
          <button type="button" class="btn btn-danger btn-sm" :disabled="busyAvatarId !== ''" @click="confirmAvatarReject">
            确认拒绝
          </button>
        </div>
      </template>
    </n-modal>

    <!-- 图集评审弹窗 -->
    <n-modal
      v-model:show="albumModalOpen"
      preset="card"
      :title="activeAlbum?.title || '图集评审'"
      class="w-[min(96vw,880px)]"
      :bordered="false"
    >
      <div v-if="activeAlbum" class="max-h-[68vh] space-y-4 overflow-y-auto pr-1">
        <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>作者 {{ activeAlbum.owner?.username || '未知' }}</span>
          <span>·</span>
          <span>第 {{ activeAlbum.reviewRound }} 轮</span>
          <span>·</span>
          <span>{{ activeAlbum.pendingImageCount }} 张待审</span>
          <span>·</span>
          <span>{{ activeAlbum.images.length }} 张图片</span>
          <StatusBadge v-if="albumBlocked" label="不能审核自己的图集" tone="warning" />
        </div>

        <div v-if="activeAlbum.reports.length" class="rounded-lg border border-danger/20 bg-danger-soft/40 p-3">
          <p class="flex items-center gap-1.5 text-xs font-medium text-danger">
            <PhFlag :size="13" />
            该图集有 {{ activeAlbum.reports.length }} 条举报
          </p>
          <ul class="mt-1.5 space-y-1">
            <li v-for="report in activeAlbum.reports" :key="report.id" class="text-[11px] text-danger/85">
              {{ report.reason }}<span v-if="report.detail">：{{ report.detail }}</span>
            </li>
          </ul>
        </div>

        <div v-if="pendingAlbumImages.length" class="space-y-2">
          <div class="flex items-center justify-between">
            <h4 class="text-xs font-semibold text-ink">待审图片</h4>
            <p class="text-[11px] text-muted">默认跟随整集结果；可单独通过或拒绝</p>
          </div>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div
              v-for="image in pendingAlbumImages"
              :key="image.id"
              class="overflow-hidden rounded-lg border border-line bg-surface"
            >
              <div class="aspect-[4/3] bg-paper">
                <img :src="imagePreviewUrl(image.id)" :alt="image.filename" class="size-full object-cover" loading="lazy" />
              </div>
              <div class="p-2">
                <p class="truncate text-[11px] text-ink-soft">{{ image.filename }}</p>
                <div class="mt-1.5 grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    class="rounded border px-1 py-1 text-[10px] transition"
                    :class="albumDecisions[image.id] === 'approved'
                      ? 'border-accent bg-accent-soft font-medium text-accent-ink'
                      : 'border-line text-muted hover:border-line-strong'"
                    @click="setDecision(image.id, 'approved')"
                  >
                    通过
                  </button>
                  <button
                    type="button"
                    class="rounded border px-1 py-1 text-[10px] transition"
                    :class="albumDecisions[image.id] === 'rejected'
                      ? 'border-danger bg-danger-soft font-medium text-danger'
                      : 'border-line text-muted hover:border-line-strong'"
                    @click="setDecision(image.id, 'rejected')"
                  >
                    拒绝
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div v-if="approvedAlbumImages.length" class="space-y-2">
          <div class="flex items-center justify-between">
            <h4 class="text-xs font-semibold text-ink">已过审图片</h4>
            <p class="text-[11px] text-muted">驳回整集时勾选，表示一并下架</p>
          </div>
          <div class="grid grid-cols-3 gap-2 sm:grid-cols-6">
            <button
              v-for="image in approvedAlbumImages"
              :key="image.id"
              type="button"
              class="group relative aspect-square overflow-hidden rounded border-2 transition"
              :class="albumRejectIds.has(image.id) ? 'border-danger' : 'border-transparent'"
              @click="toggleAlbumRejectImage(image.id)"
            >
              <img :src="imagePreviewUrl(image.id)" :alt="image.filename" class="size-full object-cover" loading="lazy" />
              <span class="absolute right-1 top-1 grid size-5 place-items-center rounded bg-black/45 text-white">
                <PhX v-if="albumRejectIds.has(image.id)" :size="12" weight="bold" />
                <PhCheck v-else :size="12" opacity="0.75" />
              </span>
              <span class="absolute inset-x-0 bottom-0 truncate bg-black/50 px-1 py-0.5 text-[9px] text-white">
                {{ image.filename }}
              </span>
            </button>
          </div>
        </div>

        <div
          v-if="albumRejectOpen || hasRejectedAlbumDecision"
          class="rounded-lg border border-line bg-paper p-3"
        >
          <p class="text-xs font-medium text-ink">
            {{ albumRejectOpen ? '驳回整集' : '拒绝部分待审图片' }}
          </p>
          <n-input
            v-model:value="albumReason"
            type="textarea"
            :autosize="{ minRows: 2, maxRows: 5 }"
            placeholder="说明需要修改的地方（必填）"
            class="mt-2"
            maxlength="255"
            show-count
          />
          <div class="mt-2 flex justify-end gap-2">
            <button
              v-if="albumRejectOpen"
              type="button"
              class="btn btn-ghost btn-sm"
              @click="albumRejectOpen = false"
            >
              取消
            </button>
            <button
              v-if="albumRejectOpen"
              type="button"
              class="btn btn-danger btn-sm"
              :disabled="albumBusy"
              @click="submitAlbum('rejected')"
            >
              确认驳回
            </button>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-[11px] text-muted">
            整集通过后会一并处理待审图片并结案举报。
          </p>
          <div class="flex gap-2">
            <button type="button" class="btn btn-ghost btn-sm" @click="albumModalOpen = false">关闭</button>
            <button
              type="button"
              class="btn btn-outline btn-sm text-danger"
              :disabled="albumBusy || albumBlocked"
              @click="albumRejectOpen = !albumRejectOpen"
            >
              驳回整集
            </button>
            <button
              type="button"
              class="btn btn-accent btn-sm"
              :disabled="albumBusy || albumBlocked"
              @click="submitAlbum('approved')"
            >
              <PhSpinnerGap v-if="albumBusy" :size="13" class="animate-spin" />
              通过整集
            </button>
          </div>
        </div>
      </template>
    </n-modal>

    <!-- 举报核实弹窗 -->
    <n-modal
      v-model:show="reportVerifyOpen"
      preset="card"
      title="核实举报"
      class="w-[min(92vw,460px)]"
      :bordered="false"
    >
      <p class="text-xs leading-5 text-muted">
        {{
          reportTarget?.imageId
            ? '核实后该图片会重新进入单图审核队列，图集状态不变。'
            : '核实后整个图集会被重新打开评审，并重置作者的修改机会。'
        }}
      </p>
      <n-input
        v-model:value="reportNote"
        type="textarea"
        :autosize="{ minRows: 3, maxRows: 6 }"
        placeholder="处理备注（可选）"
        class="mt-3"
        maxlength="300"
        show-count
      />
      <template #footer>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn btn-ghost btn-sm" @click="reportVerifyOpen = false">取消</button>
          <button type="button" class="btn btn-accent btn-sm" :disabled="reportBusy !== ''" @click="confirmVerify">
            <PhSpinnerGap v-if="reportBusy" :size="13" class="animate-spin" />
            确认核实
          </button>
        </div>
      </template>
    </n-modal>
  </div>
</template>
