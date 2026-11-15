<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import {
  PhMagnifyingGlass,
  PhPlus,
  PhX
} from '@phosphor-icons/vue'
import {
  favoriteAlbum,
  getAlbums,
  getFavoriteAlbums,
  getLikedAlbums,
  likeAlbum,
  searchAlbums,
  unfavoriteAlbum,
  unlikeAlbum
} from '@/api/albums'
import { getTags } from '@/api/tags'
import type { AlbumSummary, AlbumTag, Paginated } from '@/api/types'
import AlbumCard from '@/components/album/AlbumCard.vue'
import AlbumFormModal from '@/components/album/AlbumFormModal.vue'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useUserStore } from '@/stores/user'
import { getErrorMessage } from '@/utils/format'

type Mode = 'all' | 'favorites' | 'liked'

const route = useRoute()
const router = useRouter()
const message = useMessage()
const userStore = useUserStore()

const PAGE_SIZE = 24

const albums = ref<AlbumSummary[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const loadingMore = ref(false)
const error = ref('')
const keyword = ref('')
const activeTag = ref('')
const tags = ref<AlbumTag[]>([])
const tagPanelOpen = ref(false)
const showCreate = ref(false)
const busyKey = ref('')
let searchTimer: ReturnType<typeof setTimeout> | undefined

const mode = computed<Mode>(() => {
  if (route.name === 'favorites') return 'favorites'
  if (route.name === 'liked') return 'liked'
  return 'all'
})

const copy = computed(() => {
  if (mode.value === 'favorites') {
    return { title: '我的收藏', lede: '把想反复看的图集收在这里，按收藏时间排序。' }
  }
  if (mode.value === 'liked') {
    return { title: '我点赞的', lede: '留下过喜欢的图集都会出现在这里。' }
  }
  return { title: '图库', lede: '浏览公开作品，按标签、标题或作者描述检索。' }
})

const hasMore = computed(() => albums.value.length < total.value)
const isFiltering = computed(() => Boolean(keyword.value.trim()))
const tagFragment = computed(() => {
  const value = keyword.value.trim()
  if (!value.startsWith('#') || value.includes(' ')) return ''
  return value.slice(1)
})
const tagSuggestions = computed(() => {
  const fragment = tagFragment.value.toLowerCase()
  if (!fragment) return tags.value.slice(0, 8)
  return tags.value.filter((tag) => tag.name.toLowerCase().includes(fragment)).slice(0, 8)
})

function errorText(err: unknown): string {
  return getErrorMessage(err, '加载图库失败，请稍后重试')
}

async function fetchPage(reset = false) {
  if (reset) {
    page.value = 1
    loading.value = true
    error.value = ''
  } else {
    loadingMore.value = true
  }

  const query = { page: page.value, limit: PAGE_SIZE }
  const trimmed = keyword.value.trim()

  try {
    let result: Paginated<AlbumSummary>
    if (mode.value === 'favorites') {
      result = await getFavoriteAlbums(query)
    } else if (mode.value === 'liked') {
      result = await getLikedAlbums(query)
    } else if (trimmed.startsWith('#')) {
      const tag = trimmed.slice(1).split(/\s+/)[0] ?? ''
      result = tag
        ? await searchAlbums({ ...query, tags: [tag] })
        : await getAlbums(query)
    } else if (trimmed) {
      result = await searchAlbums({ ...query, q: trimmed })
    } else {
      result = await getAlbums(query)
    }

    total.value = result.total
    albums.value = reset ? result.data : [...albums.value, ...result.data]
  } catch (err) {
    error.value = errorText(err)
    if (reset) {
      albums.value = []
      total.value = 0
    }
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

function resetAndFetch() {
  activeTag.value = ''
  void fetchPage(true)
}

function loadMore() {
  if (loadingMore.value || loading.value || !hasMore.value) return
  page.value += 1
  void fetchPage(false)
}

function scheduleSearch() {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    void fetchPage(true)
  }, 380)
}

function clearKeyword() {
  keyword.value = ''
  activeTag.value = ''
  void fetchPage(true)
}

function pickTag(tag: AlbumTag) {
  keyword.value = `#${tag.name}`
  activeTag.value = tag.name
  tagPanelOpen.value = false
  void fetchPage(true)
}

function onKeywordInput() {
  activeTag.value = ''
  if (tagFragment.value) tagPanelOpen.value = true
  scheduleSearch()
}

function openCreate() {
  if (!userStore.isLoggedIn) {
    void router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  showCreate.value = true
}

function onCreated(album: { id: string }) {
  message.success('图集已创建，接下来可以添加图片')
  void router.push({ name: 'album-detail', params: { id: album.id } })
}

function requireLogin(): boolean {
  if (userStore.isLoggedIn) return false
  message.info('登录后即可点赞或收藏')
  void router.push({ name: 'login', query: { redirect: route.fullPath } })
  return true
}

function applyReaction(album: AlbumSummary, reaction: {
  likeCount: number
  favoriteCount: number
  likedByMe: boolean
  favoritedByMe: boolean
}) {
  album.likeCount = reaction.likeCount
  album.favoriteCount = reaction.favoriteCount
  album.likedByMe = reaction.likedByMe
  album.favoritedByMe = reaction.favoritedByMe
}

async function toggleLike(album: AlbumSummary) {
  if (requireLogin()) return
  const key = `${album.id}:like`
  if (busyKey.value === key) return
  busyKey.value = key
  try {
    const reaction = album.likedByMe ? await unlikeAlbum(album.id) : await likeAlbum(album.id)
    applyReaction(album, reaction)
    if (mode.value === 'liked' && !reaction.likedByMe) {
      albums.value = albums.value.filter((item) => item.id !== album.id)
      total.value = Math.max(0, total.value - 1)
    }
  } catch (err) {
    message.error(getErrorMessage(err, '操作失败'))
  } finally {
    busyKey.value = ''
  }
}

async function toggleFavorite(album: AlbumSummary) {
  if (requireLogin()) return
  const key = `${album.id}:favorite`
  if (busyKey.value === key) return
  busyKey.value = key
  try {
    const reaction = album.favoritedByMe
      ? await unfavoriteAlbum(album.id)
      : await favoriteAlbum(album.id)
    applyReaction(album, reaction)
    message.success(reaction.favoritedByMe ? '已加入收藏' : '已取消收藏')
    if (mode.value === 'favorites' && !reaction.favoritedByMe) {
      albums.value = albums.value.filter((item) => item.id !== album.id)
      total.value = Math.max(0, total.value - 1)
    }
  } catch (err) {
    message.error(getErrorMessage(err, '操作失败'))
  } finally {
    busyKey.value = ''
  }
}

async function loadTags() {
  try {
    tags.value = await getTags()
  } catch {
    tags.value = []
  }
}

watch(
  () => mode.value,
  () => {
    const tag = mode.value === 'all' && typeof route.query.tag === 'string' ? route.query.tag : ''
    keyword.value = tag ? `#${tag}` : ''
    activeTag.value = tag
    albums.value = []
    void fetchPage(true)
  },
  { immediate: true }
)

watch(
  () => route.query.tag,
  (tag) => {
    if (mode.value !== 'all') return
    const value = typeof tag === 'string' ? tag : ''
    keyword.value = value ? `#${value}` : ''
    activeTag.value = value
    void fetchPage(true)
  }
)

void loadTags()

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer)
})
</script>

<template>
  <div>
    <AppPageHeader :title="copy.title" :description="copy.lede">
      <template #meta>
        <p class="mt-2 text-xs text-muted">
          共 {{ total }} 个图集<span v-if="isFiltering"> · 筛选结果</span>
        </p>
      </template>
      <template #actions>
        <button type="button" class="btn btn-primary btn-md" @click="openCreate">
          <PhPlus :size="16" weight="bold" />
          新建图集
        </button>
      </template>
    </AppPageHeader>

    <div v-if="mode === 'all'" class="relative mb-5 flex flex-wrap items-center gap-3">
      <div class="input-shell flex h-10 w-full items-center gap-2 px-3 sm:max-w-[360px]">
        <PhMagnifyingGlass :size="17" class="shrink-0 text-muted" />
        <input
          v-model="keyword"
          type="search"
          class="h-full w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted"
          placeholder="搜索标题、简介，或输入 #标签"
          aria-label="搜索图集"
          @input="onKeywordInput"
          @focus="tagPanelOpen = Boolean(tagFragment)"
          @blur="tagPanelOpen = false"
          @keydown.enter="fetchPage(true)"
        />
        <button
          v-if="keyword"
          type="button"
          class="grid size-5 shrink-0 place-items-center rounded text-muted hover:text-ink"
          aria-label="清除搜索"
          @click="clearKeyword"
        >
          <PhX :size="14" />
        </button>
      </div>

      <div
        v-if="tagPanelOpen && tagSuggestions.length"
        class="absolute left-0 top-11 z-20 w-full max-w-[360px] overflow-hidden rounded-xl border border-line bg-surface shadow-lg"
      >
        <p class="border-b border-line/70 px-3 py-2 text-[11px] text-muted">按标签筛选</p>
        <button
          v-for="tag in tagSuggestions"
          :key="tag.id"
          type="button"
          class="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-accent-soft/60"
          @mousedown.prevent="pickTag(tag)"
        >
          <span>#{{ tag.name }}</span>
          <span class="text-[11px] text-muted">标签</span>
        </button>
      </div>

      <span
        v-if="activeTag"
        class="inline-flex h-8 items-center gap-1.5 rounded-md border border-accent/20 bg-accent-soft px-2.5 text-xs text-accent-ink"
      >
        标签：#{{ activeTag }}
        <button type="button" aria-label="移除标签筛选" @click="clearKeyword">
          <PhX :size="13" />
        </button>
      </span>
    </div>

    <div v-if="loading" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <div
        v-for="i in 8"
        :key="i"
        class="overflow-hidden rounded-[14px] border border-line bg-surface"
      >
        <div class="h-[136px] animate-pulse bg-line/50" />
        <div class="space-y-2 p-4">
          <div class="h-4 w-2/3 animate-pulse rounded bg-line/60" />
          <div class="h-3 w-full animate-pulse rounded bg-line/40" />
          <div class="h-3 w-4/5 animate-pulse rounded bg-line/40" />
        </div>
      </div>
    </div>

    <div
      v-else-if="error"
      class="surface flex flex-col items-center gap-3 px-6 py-14 text-center"
    >
      <p class="text-sm text-ink">{{ error }}</p>
      <button type="button" class="btn btn-outline btn-sm" @click="fetchPage(true)">
        重新加载
      </button>
    </div>

    <EmptyState
      v-else-if="albums.length === 0"
      :title="isFiltering ? '没有找到匹配的图集' : mode === 'all' ? '图库还是空的' : '这里还没有内容'"
      :description="
        isFiltering
          ? '换个关键词，或者清除筛选后再看看。'
          : mode === 'all'
            ? '创建第一个图集，把通过审核的作品归档起来。'
            : '去图库逛逛，点赞或收藏喜欢的图集。'
      "
    >
      <button v-if="isFiltering" type="button" class="btn btn-outline btn-sm" @click="clearKeyword">
        清除筛选
      </button>
      <button v-else-if="mode === 'all'" type="button" class="btn btn-primary btn-sm" @click="openCreate">
        新建图集
      </button>
      <RouterLink v-else :to="{ name: 'albums' }" class="btn btn-primary btn-sm">
        去图库看看
      </RouterLink>
    </EmptyState>

    <template v-else>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <AlbumCard
          v-for="album in albums"
          :key="album.id"
          :album="album"
          @like="toggleLike"
          @favorite="toggleFavorite"
        />
      </div>

      <div class="mt-8 flex justify-center">
        <button
          v-if="hasMore"
          type="button"
          class="btn btn-outline btn-md min-w-36"
          :disabled="loadingMore"
          @click="loadMore"
        >
          {{ loadingMore ? '加载中…' : `加载更多（${albums.length}/${total}）` }}
        </button>
        <p v-else class="text-xs text-muted">已经到底了</p>
      </div>
    </template>

    <AlbumFormModal v-model:show="showCreate" @saved="onCreated" />
  </div>
</template>
