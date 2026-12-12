<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useDialog, useMessage } from 'naive-ui'
import {
  PhArrowUpRight,
  PhImageSquare,
  PhImages,
  PhPencilSimple,
  PhPlus,
  PhSpinnerGap,
  PhTrash
} from '@phosphor-icons/vue'
import { deleteAlbum, getAlbums, submitAlbumReview } from '@/api/albums'
import type { AlbumSummary } from '@/api/types'
import { ALBUM_REVIEW_STATUS_LABEL } from '@/enums/album'
import { useUserStore } from '@/stores/user'
import { getErrorMessage } from '@/utils/format'
import { imagePreviewUrl } from '@/utils/media'
import AlbumCoverModal from './AlbumCoverModal.vue'
import AlbumFormModal from './AlbumFormModal.vue'
import ImagePickerModal from './ImagePickerModal.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadingBlock from '@/components/ui/LoadingBlock.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'

const message = useMessage()
const dialog = useDialog()
const userStore = useUserStore()

const albums = ref<AlbumSummary[]>([])
const loading = ref(true)
const formShow = ref(false)
const editing = ref<AlbumSummary | null>(null)
const pickerShow = ref(false)
const pickerAlbumId = ref<string | null>(null)
const coverShow = ref(false)
const coverAlbumId = ref<string | null>(null)
const failedCovers = ref<string[]>([])
const submittingId = ref('')

const totalImages = computed(() => albums.value.reduce((sum, album) => sum + album.imageCount, 0))

async function loadAlbums() {
  if (!userStore.userId) {
    loading.value = false
    return
  }
  loading.value = true
  try {
    const all: AlbumSummary[] = []
    let page = 1
    while (true) {
      const result = await getAlbums({ page, limit: 100 })
      all.push(...result.data)
      if (result.data.length < 100) break
      page += 1
    }
    albums.value = all.filter((album) => album.ownerId === userStore.userId)
  } catch (err) {
    message.error(getErrorMessage(err, '加载我的图库失败'))
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editing.value = null
  formShow.value = true
}

function openEdit(album: AlbumSummary) {
  if (album.reviewStatus === 'rejected' && album.reviewEditUsed) {
    message.warning('本轮修改机会已用完，请直接重新提交评审')
    return
  }
  editing.value = album
  formShow.value = true
}

async function handleResubmit(album: AlbumSummary) {
  submittingId.value = album.id
  try {
    await submitAlbumReview(album.id)
    message.success('已重新提交评审')
    await loadAlbums()
  } catch (err) {
    message.error(getErrorMessage(err, '提交评审失败'))
  } finally {
    submittingId.value = ''
  }
}

function openPicker(album: AlbumSummary) {
  pickerAlbumId.value = album.id
  pickerShow.value = true
}

function openCover(album: AlbumSummary) {
  coverAlbumId.value = album.id
  coverShow.value = true
}

function handleSaved() {
  void loadAlbums()
}

function reviewTone(album: AlbumSummary): 'success' | 'warning' | 'danger' | 'neutral' {
  if (album.reviewStatus === 'approved') return 'success'
  if (album.reviewStatus === 'pending') return 'warning'
  if (album.reviewStatus === 'rejected') return 'danger'
  return 'neutral'
}

function handleDelete(album: AlbumSummary) {
  dialog.warning({
    title: '删除图库',
    content: `确定删除“${album.title}”吗？图库里的图片本身不会被删除。`,
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      try {
        await deleteAlbum(album.id)
        message.success('图库已删除')
        await loadAlbums()
      } catch (err) {
        message.error(getErrorMessage(err, '删除图库失败'))
      }
    }
  })
}

onMounted(loadAlbums)
</script>

<template>
  <section class="surface p-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 class="text-sm font-semibold text-ink">我的图库</h3>
        <p class="mt-1 text-xs leading-5 text-muted">
          把图片整理成图库。归档待审图片会让整个图库进入评审队列。
        </p>
      </div>
      <button type="button" class="btn btn-primary btn-sm" @click="openCreate">
        <PhPlus :size="13" weight="bold" />
        创建图库
      </button>
    </div>

    <div class="mt-3 flex flex-wrap gap-3 text-[11px] text-muted">
      <span>{{ albums.length }} 个图库</span>
      <span>·</span>
      <span>{{ totalImages }} 张图片</span>
    </div>

    <LoadingBlock v-if="loading" compact />

    <EmptyState
      v-else-if="!albums.length"
      title="还没有图库"
      description="创建图库，把已经通过审核的图片按主题整理起来。"
      compact
    >
      <template #actions>
        <button type="button" class="btn btn-outline btn-sm" @click="openCreate">创建第一个图库</button>
      </template>
    </EmptyState>

    <div v-else class="mt-4 grid gap-3 sm:grid-cols-2">
      <article
        v-for="album in albums"
        :key="album.id"
        class="surface-flat flex flex-col p-4 transition hover:border-line-strong"
      >
        <div class="flex items-start gap-3">
          <div
            class="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-line/70 bg-accent-soft text-accent"
          >
            <img
              v-if="album.coverImageId && !failedCovers.includes(album.id)"
              :src="imagePreviewUrl(album.coverImageId)"
              alt=""
              class="size-full object-cover"
              loading="lazy"
              @error="failedCovers = [...failedCovers, album.id]"
            />
            <PhImages v-else :size="18" />
          </div>
          <div class="min-w-0 flex-1">
            <RouterLink
              :to="{ name: 'album-detail', params: { id: album.id } }"
              class="block truncate text-sm font-medium text-ink transition hover:text-accent"
            >
              {{ album.title }}
            </RouterLink>
            <div class="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
              <span>{{ album.visibility === 'private' ? '私有' : '公开' }}</span>
              <span>·</span>
              <span>{{ album.imageCount }} 张</span>
              <span v-if="album.locked" class="text-danger">· 已锁定</span>
            </div>
          </div>
          <StatusBadge
            v-if="album.reviewStatus !== 'none'"
            :label="ALBUM_REVIEW_STATUS_LABEL[album.reviewStatus]"
            :tone="reviewTone(album)"
          />
        </div>

        <p class="mt-3 line-clamp-2 min-h-8 text-[11px] leading-4 text-muted">
          {{ album.description || '暂无简介' }}
        </p>

        <p
          v-if="album.reviewStatus === 'rejected' && album.reviewRejectReason"
          class="mt-2 line-clamp-2 rounded-md bg-danger-soft/50 px-2 py-1.5 text-[10px] leading-4 text-danger"
        >
          {{ album.reviewRejectReason }}
        </p>

        <div v-if="album.tags.length" class="mt-2 flex flex-wrap gap-1">
          <span v-for="tag in album.tags" :key="tag.id" class="rounded-full bg-paper px-2 py-0.5 text-[10px] text-muted">
            {{ tag.name }}
          </span>
        </div>

        <div class="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-3">
          <button type="button" class="btn btn-ghost btn-sm h-7 px-2 text-[11px]" @click="openPicker(album)">
            添加图片
          </button>
          <button type="button" class="btn btn-ghost btn-sm h-7 px-2 text-[11px]" @click="openEdit(album)">
            <PhPencilSimple :size="12" />
            编辑
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-sm h-7 px-2 text-[11px]"
            @click="openCover(album)"
          >
            <PhImageSquare :size="12" />
            封面
          </button>
          <button
            v-if="album.reviewStatus === 'rejected'"
            type="button"
            class="btn btn-ghost btn-sm h-7 px-2 text-[11px] text-warning hover:bg-warning-soft"
            :disabled="submittingId === album.id"
            @click="handleResubmit(album)"
          >
            <PhSpinnerGap v-if="submittingId === album.id" :size="12" class="animate-spin" />
            重新提交
          </button>
          <RouterLink
            :to="{ name: 'album-detail', params: { id: album.id } }"
            class="btn btn-ghost btn-sm ml-auto h-7 px-2 text-[11px]"
          >
            查看
            <PhArrowUpRight :size="12" />
          </RouterLink>
          <button
            type="button"
            class="btn btn-ghost btn-sm h-7 px-2 text-[11px] text-danger hover:bg-danger-soft"
            title="删除图库"
            @click="handleDelete(album)"
          >
            <PhTrash :size="12" />
          </button>
        </div>
      </article>
    </div>

    <AlbumFormModal v-model:show="formShow" :album="editing" @saved="handleSaved" />
    <ImagePickerModal v-model:show="pickerShow" :album-id="pickerAlbumId" @saved="handleSaved" />
    <AlbumCoverModal v-model:show="coverShow" :album-id="coverAlbumId" @saved="handleSaved" />
  </section>
</template>
