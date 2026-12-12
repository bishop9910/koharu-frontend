<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useDialog, useMessage } from 'naive-ui'
import {
  PhArrowLeft,
  PhBookmarkSimple,
  PhCheck,
  PhDownloadSimple,
  PhFileZip,
  PhFlag,
  PhHeart,
  PhImages,
  PhLockSimple,
  PhLockSimpleOpen,
  PhPencilSimple,
  PhPlus,
  PhStar,
  PhX
} from '@phosphor-icons/vue'
import {
  deleteAlbum,
  favoriteAlbum,
  getAlbum,
  likeAlbum,
  removeAlbumImages,
  reportAlbum,
  submitAlbumReview,
  unfavoriteAlbum,
  unlikeAlbum,
  unlockAlbum,
  updateAlbum
} from '@/api/albums'
import { getUserPublicInfo } from '@/api/users'
import type { AlbumDetail, AlbumImage } from '@/api/types'
import { hasRole, Role, ROLE_RANK } from '@/enums/role'
import { useUserStore } from '@/stores/user'
import { formatDateTime, getErrorMessage } from '@/utils/format'
import { imagePreviewUrl, withAccessToken } from '@/utils/media'
import {
  albumZipName,
  downloadImagesAsZip,
  downloadSingleImage,
  type DownloadableImage
} from '@/utils/download'
import EmptyState from '@/components/ui/EmptyState.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import AlbumFormModal from '@/components/album/AlbumFormModal.vue'
import ImagePickerModal from '@/components/album/ImagePickerModal.vue'
import ImageLightbox from '@/components/gallery/ImageLightbox.vue'

const route = useRoute()
const router = useRouter()
const message = useMessage()
const dialog = useDialog()
const userStore = useUserStore()

const album = ref<AlbumDetail | null>(null)
const ownerRole = ref<Role | null>(null)
const loading = ref(true)
const error = ref('')
const lightboxIndex = ref<number | null>(null)
const selectMode = ref(false)
const selectedIds = ref<string[]>([])
const downloadingId = ref('')
const settingCoverId = ref('')
const zipProgress = ref<{ done: number; total: number } | null>(null)
const showEdit = ref(false)
const showPicker = ref(false)
const showReport = ref(false)
const reportImageId = ref<string | null>(null)
const reportReason = ref('侵权内容')
const reportDetail = ref('')
const reporting = ref(false)
const unlockLoading = ref(false)

const albumId = computed(() => String(route.params.id ?? ''))
const isOwner = computed(
  () => Boolean(album.value) && userStore.userId === album.value?.ownerId
)
const isAdmin = computed(() => hasRole(userStore.role, Role.ADMIN))
const isStaff = computed(() => hasRole(userStore.role, Role.MODERATOR))
// 管理员/版主只能管理层级更低的用户（本人除外）。
const canManageTarget = computed(() => {
  const mine = userStore.role
  const target = ownerRole.value
  if (!mine || !target || !hasRole(mine, Role.MODERATOR)) return false
  return ROLE_RANK[mine] > ROLE_RANK[target]
})
const canManage = computed(() => {
  if (!album.value) return false
  if (isOwner.value) return !album.value.locked
  return canManageTarget.value
})
const canEdit = computed(() => {
  if (!canManage.value || !album.value) return false
  // 作者本轮的修改机会用尽后，只有审核员仍可整理内容。
  return !(isOwner.value && album.value.reviewStatus === 'rejected' && album.value.reviewEditUsed)
})
const canUnlock = computed(
  () => Boolean(album.value?.locked) && isAdmin.value && canManageTarget.value
)
const canResubmit = computed(
  () => isOwner.value && album.value?.reviewStatus === 'rejected'
)
const canReport = computed(
  () => userStore.isLoggedIn && Boolean(album.value) && !isOwner.value
)
const images = computed<AlbumImage[]>(() => album.value?.images ?? [])
const lightboxImages = computed(() =>
  images.value.map((image) => ({
    id: image.id,
    filename: image.filename,
    status: image.status
  }))
)
const selectedImages = computed(() =>
  images.value.filter((image) => selectedIds.value.includes(image.id))
)
const allSelected = computed(
  () => images.value.length > 0 && selectedIds.value.length === images.value.length
)

const reviewMeta = computed(() => {
  switch (album.value?.reviewStatus) {
    case 'pending':
      return { label: '待评审', tone: 'warning' as const }
    case 'rejected':
      return { label: '已驳回', tone: 'danger' as const }
    case 'approved':
      return { label: '已通过', tone: 'success' as const }
    default:
      return null
  }
})

const zipButtonText = computed(() => {
  if (zipProgress.value) return `打包中 ${zipProgress.value.done}/${zipProgress.value.total}`
  return `打包下载 ${images.value.length} 张`
})

const dropdownOptions = computed(() => {
  const options: Array<{ label: string; key: string }> = []
  if (!album.value) return options
  if (canEdit.value) options.push({ label: '编辑图集信息', key: 'edit' })
  if (canManage.value) options.push({ label: '添加图片', key: 'add' })
  if (canResubmit.value) options.push({ label: '重新提交评审', key: 'resubmit' })
  if (canUnlock.value) options.push({ label: '解除锁定', key: 'unlock' })
  if (canReport.value) options.push({ label: '举报图集', key: 'report' })
  if (canManage.value) options.push({ label: '删除图集', key: 'delete' })
  return options
})

function requireLogin(action: string): boolean {
  if (userStore.isLoggedIn) return false
  message.info(`登录后即可${action}`)
  void router.push({ name: 'login', query: { redirect: route.fullPath } })
  return true
}

async function load() {
  if (!albumId.value) return
  loading.value = true
  error.value = ''
  try {
    const loaded = await getAlbum(albumId.value)
    album.value = loaded
    ownerRole.value = null
    if (isStaff.value && loaded.ownerId && loaded.ownerId !== userStore.userId) {
      try {
        ownerRole.value = (await getUserPublicInfo(loaded.ownerId)).role
      } catch {
        // 作者资料不可得时按无权管理处理，操作会由后端兜底。
      }
    }
  } catch (err) {
    album.value = null
    error.value = getErrorMessage(err, '图集不存在，或你没有查看权限')
  } finally {
    loading.value = false
  }
}

function openImage(image: AlbumImage) {
  if (selectMode.value) {
    toggleSelect(image.id)
    return
  }
  const index = images.value.findIndex((item) => item.id === image.id)
  if (index >= 0) lightboxIndex.value = index
}

function toggleSelect(id: string) {
  selectedIds.value = selectedIds.value.includes(id)
    ? selectedIds.value.filter((item) => item !== id)
    : [...selectedIds.value, id]
}

function toggleAll() {
  selectedIds.value = allSelected.value ? [] : images.value.map((image) => image.id)
}

function enterSelectMode() {
  selectMode.value = true
  selectedIds.value = []
}

function exitSelectMode() {
  selectMode.value = false
  selectedIds.value = []
}

async function handleDownload(image: { id: string; filename?: string; status?: string }) {
  if (requireLogin('下载原图')) return
  if (downloadingId.value) return
  downloadingId.value = image.id
  try {
    await downloadSingleImage({
      id: image.id,
      filename: image.filename || 'image',
      status: image.status
    })
  } catch (err) {
    message.error(getErrorMessage(err, '下载失败，请稍后重试'))
  } finally {
    downloadingId.value = ''
  }
}

async function handleZipDownload(list: DownloadableImage[]) {
  if (requireLogin('打包下载')) return
  if (!album.value || zipProgress.value || list.length === 0) return
  zipProgress.value = { done: 0, total: list.length }
  try {
    const result = await downloadImagesAsZip(list, {
      zipName: albumZipName(album.value.title),
      concurrency: 3,
      onProgress: (done, total) => {
        zipProgress.value = { done, total }
      }
    })
    if (result.failures.length > 0) {
      message.warning(`已打包 ${result.saved} 张，${result.failures.length} 张失败`)
    } else {
      message.success(`已打包 ${result.saved} 张图片`)
    }
  } catch (err) {
    message.error(getErrorMessage(err, '打包下载失败'))
  } finally {
    zipProgress.value = null
  }
}

function downloadSelected() {
  if (selectedImages.value.length === 0) {
    message.warning('请先选择图片')
    return
  }
  void handleZipDownload(selectedImages.value)
}

async function removeImage(image: AlbumImage) {
  if (!album.value) return
  try {
    const updated = await removeAlbumImages(album.value.id, { imageIds: [image.id] })
    album.value = updated
    selectedIds.value = selectedIds.value.filter((id) => id !== image.id)
    message.success('已从图集移出')
  } catch (err) {
    message.error(getErrorMessage(err, '移出失败'))
  }
}

async function setCover(image: AlbumImage) {
  if (!album.value || settingCoverId.value) return
  settingCoverId.value = image.id
  try {
    album.value = await updateAlbum(album.value.id, { coverImageId: image.id })
    message.success('已设为图集封面')
  } catch (err) {
    message.error(getErrorMessage(err, '设置封面失败'))
  } finally {
    settingCoverId.value = ''
  }
}

async function removeSelected() {
  if (!album.value) return
  if (selectedIds.value.length === 0) {
    message.warning('请先选择图片')
    return
  }
  dialog.warning({
    title: '移出图集',
    content: `确认将选中的 ${selectedIds.value.length} 张图片移出该图集？图片本身不会被删除。`,
    positiveText: '移出',
    negativeText: '取消',
    onPositiveClick: async () => {
      try {
        const updated = await removeAlbumImages(album.value!.id, {
          imageIds: [...selectedIds.value]
        })
        album.value = updated
        message.success('已移出所选图片')
        exitSelectMode()
      } catch (err) {
        message.error(getErrorMessage(err, '移出失败'))
      }
    }
  })
}

async function toggleLike() {
  if (!album.value || requireLogin('点赞')) return
  try {
    const reaction = album.value.likedByMe
      ? await unlikeAlbum(album.value.id)
      : await likeAlbum(album.value.id)
    album.value.likedByMe = reaction.likedByMe
    album.value.likeCount = reaction.likeCount
  } catch (err) {
    message.error(getErrorMessage(err, '操作失败'))
  }
}

async function toggleFavorite() {
  if (!album.value || requireLogin('收藏')) return
  try {
    const reaction = album.value.favoritedByMe
      ? await unfavoriteAlbum(album.value.id)
      : await favoriteAlbum(album.value.id)
    album.value.favoritedByMe = reaction.favoritedByMe
    album.value.favoriteCount = reaction.favoriteCount
    message.success(reaction.favoritedByMe ? '已加入收藏' : '已取消收藏')
  } catch (err) {
    message.error(getErrorMessage(err, '操作失败'))
  }
}

function openReport(imageId: string | null = null) {
  reportImageId.value = imageId
  reportReason.value = '侵权内容'
  reportDetail.value = ''
  showReport.value = true
}

async function submitReport() {
  if (!album.value) return
  const reason = reportReason.value.trim()
  if (!reason) {
    message.warning('请选择或填写举报原因')
    return
  }
  reporting.value = true
  try {
    await reportAlbum(album.value.id, {
      reason,
      detail: reportDetail.value.trim() || undefined,
      imageId: reportImageId.value ?? undefined
    })
    showReport.value = false
    message.success('举报已提交，审核员会尽快处理')
  } catch (err) {
    message.error(getErrorMessage(err, '举报提交失败'))
  } finally {
    reporting.value = false
  }
}

async function resubmit() {
  if (!album.value) return
  dialog.warning({
    title: '重新提交评审',
    content: '重新提交后，图集将进入待评审队列，期间访客无法查看。',
    positiveText: '提交',
    negativeText: '取消',
    onPositiveClick: async () => {
      try {
        album.value = await submitAlbumReview(album.value!.id)
        message.success('已重新提交评审')
      } catch (err) {
        message.error(getErrorMessage(err, '提交失败'))
      }
    }
  })
}

async function doUnlock() {
  if (!album.value) return
  unlockLoading.value = true
  try {
    album.value = await unlockAlbum(album.value.id)
    message.success('图集已解锁')
  } catch (err) {
    message.error(getErrorMessage(err, '解锁失败'))
  } finally {
    unlockLoading.value = false
  }
}

function confirmDelete() {
  if (!album.value) return
  dialog.error({
    title: '删除图集',
    content: `确认删除「${album.value.title}」？图集内的图片不会被删除，但归档关系会消失。`,
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      try {
        await deleteAlbum(album.value!.id)
        message.success('图集已删除')
        void router.replace({ name: 'albums' })
      } catch (err) {
        message.error(getErrorMessage(err, '删除失败'))
      }
    }
  })
}

function onLightboxReport(image: { id: string }) {
  openReport(image.id)
}

function onAction(key: string) {
  switch (key) {
    case 'edit':
      showEdit.value = true
      break
    case 'add':
      showPicker.value = true
      break
    case 'resubmit':
      void resubmit()
      break
    case 'unlock':
      void doUnlock()
      break
    case 'report':
      openReport()
      break
    case 'delete':
      confirmDelete()
      break
  }
}

function onAlbumSaved(updated: AlbumDetail) {
  album.value = updated
}

watch(albumId, () => {
  lightboxIndex.value = null
  exitSelectMode()
  void load()
})

void load()
</script>

<template>
  <div>
    <RouterLink
      :to="{ name: 'albums' }"
      class="mb-4 inline-flex items-center gap-1.5 text-sm text-muted transition hover:text-ink"
    >
      <PhArrowLeft :size="16" />
      返回图库
    </RouterLink>

    <div v-if="loading" class="surface animate-pulse p-6">
      <div class="h-7 w-2/5 rounded bg-line/60" />
      <div class="mt-4 h-4 w-3/5 rounded bg-line/40" />
      <div class="mt-8 h-24 rounded bg-line/30" />
    </div>

    <EmptyState
      v-else-if="error || !album"
      title="无法打开这个图集"
      :description="error || '图集不存在，或它正在评审中。'"
    >
      <button type="button" class="btn btn-outline btn-sm" @click="load">重试</button>
      <RouterLink :to="{ name: 'albums' }" class="btn btn-primary btn-sm">回到图库</RouterLink>
    </EmptyState>

    <template v-else>
      <section class="surface overflow-hidden">
        <div class="flex flex-wrap items-start justify-between gap-5 p-5 sm:p-6">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <StatusBadge
                v-if="reviewMeta"
                :label="reviewMeta.label"
                :tone="reviewMeta.tone"
                dot
              />
              <StatusBadge
                v-if="album.visibility === 'private'"
                label="私密"
                tone="neutral"
              />
              <StatusBadge v-if="album.locked" label="已锁定" tone="warning" />
              <StatusBadge v-if="album.reviewEditUsed" label="已用修改机会" tone="neutral" />
            </div>

            <h1 class="mt-3 text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[30px]">
              {{ album.title }}
            </h1>

            <p class="mt-2.5 max-w-2xl whitespace-pre-line text-sm leading-6 text-muted">
              {{ album.description || '这个图集还没有简介。' }}
            </p>

            <div v-if="album.tags.length" class="mt-3.5 flex flex-wrap gap-1.5">
              <RouterLink
                v-for="tag in album.tags"
                :key="tag.id"
                :to="{ name: 'albums', query: { tag: tag.name } }"
                class="rounded border border-line bg-paper px-2 py-1 text-[11px] leading-4 text-ink-soft transition hover:border-line-strong hover:text-ink"
              >
                #{{ tag.name }}
              </RouterLink>
            </div>

            <div class="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
              <span class="inline-flex items-center gap-2">
                <UserAvatar
                  :user-id="album.ownerId"
                  :name="album.owner?.username"
                  :size="24"
                />
                <span class="text-ink-soft">{{ album.owner?.username ?? '未知作者' }}</span>
              </span>
              <span>{{ formatDateTime(album.createdAt) }}</span>
              <span class="inline-flex items-center gap-1">
                <PhImages :size="14" /> {{ album.images.length }} 张
              </span>
              <span class="inline-flex items-center gap-1">
                <PhHeart :size="14" /> {{ album.likeCount }}
              </span>
              <span class="inline-flex items-center gap-1">
                <PhBookmarkSimple :size="14" /> {{ album.favoriteCount }}
              </span>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              class="btn btn-sm"
              :class="album.likedByMe ? 'btn-accent' : 'btn-outline'"
              :aria-pressed="album.likedByMe"
              @click="toggleLike"
            >
              <PhHeart :size="15" :weight="album.likedByMe ? 'fill' : 'regular'" />
              {{ album.likedByMe ? '已点赞' : '点赞' }}
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :class="album.favoritedByMe ? 'btn-accent' : 'btn-outline'"
              :aria-pressed="album.favoritedByMe"
              @click="toggleFavorite"
            >
              <PhBookmarkSimple :size="15" :weight="album.favoritedByMe ? 'fill' : 'regular'" />
              {{ album.favoritedByMe ? '已收藏' : '收藏' }}
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="Boolean(zipProgress) || album.images.length === 0"
              @click="handleZipDownload(album.images)"
            >
              <PhFileZip :size="15" weight="bold" />
              {{ zipButtonText }}
            </button>
            <button
              type="button"
              class="btn btn-outline btn-sm"
              @click="selectMode ? exitSelectMode() : enterSelectMode()"
            >
              <PhCheck :size="15" weight="bold" />
              {{ selectMode ? '退出选择' : '选择图片' }}
            </button>
            <n-dropdown
              v-if="dropdownOptions.length"
              trigger="click"
              :options="dropdownOptions"
              @select="onAction"
            >
              <button type="button" class="btn btn-ghost btn-sm" aria-label="更多操作">
                更多
              </button>
            </n-dropdown>
          </div>
        </div>

        <div
          v-if="album.locked"
          class="flex flex-wrap items-center gap-3 border-t border-warning/20 bg-warning-soft px-5 py-3 text-sm text-[#6b4a1c] sm:px-6"
        >
          <PhLockSimple :size="16" weight="bold" />
          <p class="min-w-0 flex-1">
            该图集已被管理员锁定，所有者暂时无法修改。解锁后可继续编辑。
          </p>
          <button
            v-if="canUnlock"
            type="button"
            class="btn btn-outline btn-sm"
            :disabled="unlockLoading"
            @click="doUnlock"
          >
            <PhLockSimpleOpen :size="14" />
            {{ unlockLoading ? '解锁中…' : '解除锁定' }}
          </button>
        </div>

        <div
          v-if="album.reviewStatus === 'rejected'"
          class="flex flex-wrap items-start gap-3 border-t border-danger/15 bg-danger-soft px-5 py-3.5 text-sm text-danger sm:px-6"
        >
          <PhFlag :size="17" class="mt-0.5 shrink-0" />
          <div class="min-w-0 flex-1">
            <p class="font-medium">图集未通过评审</p>
            <p class="mt-1 leading-6 text-danger/85">
              {{ album.reviewRejectReason || '审核员未填写具体原因。' }}
            </p>
            <p v-if="album.reviewEditUsed" class="mt-1 text-xs text-danger/70">
              本次修改机会已使用，修改完成后可直接重新提交评审。
            </p>
          </div>
          <button
            v-if="canResubmit"
            type="button"
            class="btn btn-sm border border-danger/25 bg-white/70 text-danger hover:bg-white"
            @click="resubmit"
          >
            重新提交
          </button>
        </div>
      </section>

      <div
        v-if="selectMode"
        class="sticky top-16 z-20 mt-5 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface/95 px-3 py-2.5 shadow-sm backdrop-blur"
      >
        <span class="px-1 text-sm text-ink">已选 {{ selectedIds.length }} 张</span>
        <button type="button" class="btn btn-ghost btn-sm" @click="toggleAll">
          {{ allSelected ? '取消全选' : '全选' }}
        </button>
        <div class="ml-auto flex flex-wrap gap-2">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="selectedIds.length === 0 || Boolean(zipProgress)"
            @click="downloadSelected"
          >
            <PhDownloadSimple :size="14" weight="bold" />
            下载所选
          </button>
          <button
            v-if="canManage"
            type="button"
            class="btn btn-danger btn-sm"
            :disabled="selectedIds.length === 0"
            @click="removeSelected"
          >
            移出图集
          </button>
          <button type="button" class="btn btn-ghost btn-sm" @click="exitSelectMode">
            <PhX :size="14" />
            取消
          </button>
        </div>
      </div>

      <div v-if="album.images.length" class="mt-5">
        <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          <div
            v-for="image in album.images"
            :key="image.id"
            class="group relative aspect-[4/3] cursor-zoom-in overflow-hidden rounded-lg border border-line bg-paper"
            :class="selectedIds.includes(image.id) ? 'ring-2 ring-accent ring-offset-1 ring-offset-paper' : ''"
            role="button"
            tabindex="0"
            :aria-label="`查看 ${image.filename}`"
            @click="openImage(image)"
            @keydown.enter="openImage(image)"
            @keydown.space.prevent="openImage(image)"
          >
            <img
              :src="imagePreviewUrl(image.id)"
              :alt="image.filename"
              class="size-full object-cover transition duration-300 group-hover:scale-[1.025]"
              loading="lazy"
            />

            <div
              class="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent px-2.5 pb-2 pt-8 opacity-0 transition group-hover:opacity-100"
            >
              <p class="truncate text-[11px] text-white/90">{{ image.filename }}</p>
            </div>

            <span
              v-if="selectMode"
              class="absolute left-2 top-2 grid size-6 place-items-center rounded-full border text-white transition"
              :class="
                selectedIds.includes(image.id)
                  ? 'border-accent bg-accent'
                  : 'border-white/70 bg-black/25'
              "
            >
              <PhCheck v-if="selectedIds.includes(image.id)" :size="14" weight="bold" />
            </span>

            <button
              v-if="!selectMode"
              type="button"
              class="absolute right-2 top-2 grid size-8 place-items-center rounded-lg border border-white/20 bg-black/45 text-white opacity-0 backdrop-blur-sm transition hover:bg-black/65 group-hover:opacity-100 focus-visible:opacity-100"
              :aria-label="`下载 ${image.filename}`"
              @click.stop="handleDownload(image)"
            >
              <n-spin v-if="downloadingId === image.id" :size="14" />
              <PhDownloadSimple v-else :size="16" weight="bold" />
            </button>

            <button
              v-if="!selectMode && canManage"
              type="button"
              class="absolute right-2 bottom-2 grid size-7 place-items-center rounded-md border border-white/20 bg-black/40 text-white/90 opacity-0 transition hover:bg-danger group-hover:opacity-100 focus-visible:opacity-100"
              aria-label="移出图集"
              @click.stop="removeImage(image)"
            >
              <PhX :size="14" />
            </button>

            <button
              v-if="!selectMode && canManage"
              type="button"
              class="absolute right-11 bottom-2 grid size-7 place-items-center rounded-md border border-white/20 bg-black/40 text-white/90 opacity-0 transition hover:bg-accent group-hover:opacity-100 focus-visible:opacity-100 disabled:hover:bg-black/40"
              :class="album.coverImageId === image.id ? 'bg-accent text-paper opacity-100 hover:bg-accent' : ''"
              :aria-label="`把 ${image.filename} 设为图集封面`"
              :title="album.coverImageId === image.id ? '当前封面' : '设为封面'"
              :disabled="settingCoverId === image.id || album.coverImageId === image.id"
              @click.stop="setCover(image)"
            >
              <n-spin v-if="settingCoverId === image.id" :size="12" />
              <PhStar v-else :size="14" weight="fill" />
            </button>

            <span
              v-if="!selectMode && album.coverImageId === image.id"
              class="absolute left-2 top-2 rounded bg-ink/70 px-1.5 py-0.5 text-[10px] leading-4 text-paper backdrop-blur-sm"
            >
              封面
            </span>

            <span
              v-if="image.status !== 'approved' && (isOwner || isStaff)"
              class="absolute left-2 top-2 rounded bg-warning-soft/95 px-1.5 py-0.5 text-[10px] font-medium text-warning"
            >
              {{ image.status === 'pending' ? '待审' : '已驳回' }}
            </span>
          </div>
        </div>

        <div class="mt-4 flex flex-wrap justify-between gap-2 text-xs text-muted">
          <p>点击图片查看大图；打包下载会保留原始文件名。</p>
          <p>共 {{ album.images.length }} 张</p>
        </div>
      </div>

      <EmptyState
        v-else
        class="mt-5 surface py-16"
        title="图集里还没有图片"
        description="添加已通过审核的作品，或先归档自己待审的图片再统一提交评审。"
      >
        <button
          v-if="canManage"
          type="button"
          class="btn btn-primary btn-sm"
          @click="showPicker = true"
        >
          <PhPlus :size="15" weight="bold" />
          添加图片
        </button>
      </EmptyState>

      <div
        v-if="canManage"
        class="mt-6 flex flex-wrap gap-2 border-t border-line/70 pt-5"
      >
        <button v-if="canEdit" type="button" class="btn btn-outline btn-sm" @click="showEdit = true">
          <PhPencilSimple :size="14" />
          编辑信息
        </button>
        <button
          v-if="canManage"
          type="button"
          class="btn btn-outline btn-sm"
          @click="showPicker = true"
        >
          <PhPlus :size="14" />
          添加图片
        </button>
        <RouterLink
          v-if="isStaff && album.reviewStatus === 'pending'"
          :to="{ name: 'admin-review' }"
          class="btn btn-ghost btn-sm"
        >
          前往审核台
        </RouterLink>
      </div>

      <ImageLightbox
        v-model:index="lightboxIndex"
        :images="lightboxImages"
        :reportable="canReport"
        @download="handleDownload"
        @report="onLightboxReport"
      />

      <AlbumFormModal v-model:show="showEdit" :album="album" @saved="onAlbumSaved" />
      <ImagePickerModal
        v-model:show="showPicker"
        :album-id="album.id"
        @saved="onAlbumSaved"
      />

      <n-modal
        v-model:show="showReport"
        preset="card"
        :title="reportImageId ? '举报这张图片' : '举报图集'"
        style="width: 480px; max-width: calc(100vw - 32px)"
      >
        <div class="space-y-4">
          <div>
            <p class="field-label">举报原因</p>
            <n-radio-group v-model:value="reportReason" class="mt-2 flex flex-wrap gap-2">
              <n-radio-button value="侵权内容">侵权内容</n-radio-button>
              <n-radio-button value="不当内容">不当内容</n-radio-button>
              <n-radio-button value="垃圾信息">垃圾信息</n-radio-button>
              <n-radio-button value="其他">其他</n-radio-button>
            </n-radio-group>
          </div>
          <div>
            <p class="field-label">补充说明（可选）</p>
            <n-input
              v-model:value="reportDetail"
              type="textarea"
              :maxlength="500"
              :autosize="{ minRows: 3, maxRows: 5 }"
              placeholder="请描述具体问题，便于审核员判断"
              class="mt-2"
            />
          </div>
          <p class="text-xs leading-5 text-muted">
            举报会进入审核队列；同一对象重复举报会被拒绝。
          </p>
        </div>
        <template #footer>
          <div class="flex justify-end gap-2">
            <button type="button" class="btn btn-ghost btn-sm" @click="showReport = false">
              取消
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="reporting"
              @click="submitReport"
            >
              {{ reporting ? '提交中…' : '提交举报' }}
            </button>
          </div>
        </template>
      </n-modal>
    </template>
  </div>
</template>
