<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { PhBookmarkSimple, PhHeart, PhImages, PhLockSimple } from '@phosphor-icons/vue'
import type { AlbumSummary } from '@/api/types'
import { ALBUM_REVIEW_STATUS_LABEL } from '@/enums/album'
import { imagePreviewUrl } from '@/utils/media'
import StatusBadge from '@/components/ui/StatusBadge.vue'

const props = defineProps<{
  album: AlbumSummary
}>()

const emit = defineEmits<{
  like: [album: AlbumSummary]
  favorite: [album: AlbumSummary]
}>()

const palettes = [
  { cover: 'bg-[#ece6d6]', ink: 'text-[#7c6a45]' },
  { cover: 'bg-[#e2e9e1]', ink: 'text-[#4a6350]' },
  { cover: 'bg-[#eee2db]', ink: 'text-[#8a5d4c]' },
  { cover: 'bg-[#e4e5e7]', ink: 'text-[#565d66]' },
  { cover: 'bg-[#eee8dc]', ink: 'text-[#7a6647]' }
]

/** 缩略图加载失败（未过审图片对游客 403 等）时回退到纸感占位，不留破图 */
const coverFailed = ref(false)
const coverSrc = computed(() =>
  props.album.coverImageId ? imagePreviewUrl(props.album.coverImageId) : null
)
watch(
  () => props.album.coverImageId,
  () => {
    coverFailed.value = false
  }
)
const hasCover = computed(() => Boolean(coverSrc.value) && !coverFailed.value)

const palette = computed(() => {
  let sum = 0
  for (const char of props.album.id) sum += char.charCodeAt(0)
  return palettes[sum % palettes.length] ?? palettes[0]!
})

const initial = computed(() => props.album.title.trim().slice(0, 1) || '影')
const reviewTone = computed(() => {
  switch (props.album.reviewStatus) {
    case 'pending':
      return 'warning' as const
    case 'rejected':
      return 'danger' as const
    default:
      return 'neutral' as const
  }
})
const reviewLabel = computed(() => ALBUM_REVIEW_STATUS_LABEL[props.album.reviewStatus])
const pending = computed(
  () => props.album.reviewStatus === 'pending' || props.album.reviewStatus === 'rejected'
)
</script>

<template>
  <article
    class="group relative flex h-full flex-col overflow-hidden rounded-[14px] border border-line bg-surface transition duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_16px_32px_-26px_rgba(33,31,28,0.55)]"
  >
    <RouterLink
      :to="{ name: 'album-detail', params: { id: album.id } }"
      class="flex h-full flex-col focus-visible:outline-offset-[-2px]"
      :aria-label="`查看图集 ${album.title}`"
    >
      <div class="relative h-[136px] overflow-hidden border-b border-line/70" :class="palette.cover">
        <img
          v-if="hasCover"
          :src="coverSrc ?? undefined"
          alt=""
          loading="lazy"
          class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
          @error="coverFailed = true"
        />
        <span
          v-if="!hasCover"
          class="pointer-events-none absolute -right-2 -top-3 select-none text-[86px] font-semibold leading-none tracking-[-0.06em] opacity-[0.16]"
          :class="palette.ink"
          aria-hidden="true"
        >
          {{ initial }}
        </span>

        <div v-if="!hasCover" class="absolute bottom-4 left-4 h-[74px] w-[100px]" aria-hidden="true">
          <span
            class="absolute inset-0 rotate-[-7deg] rounded-[3px] border border-ink/10 bg-white/45 transition duration-300 group-hover:rotate-[-10deg]"
          />
          <span
            class="absolute inset-0 rotate-[4deg] rounded-[3px] border border-ink/10 bg-white/60 transition duration-300 group-hover:rotate-[7deg]"
          />
          <span class="absolute inset-0 rounded-[3px] border border-ink/15 bg-surface p-1.5 shadow-sm">
            <span class="grid h-full w-full place-items-center rounded-[1px] border border-dashed border-ink/15">
              <PhImages :size="22" class="text-ink/30" />
            </span>
          </span>
        </div>

        <div
          class="absolute left-3 top-3 flex flex-wrap items-center gap-1.5"
          :class="hasCover ? 'rounded-md bg-paper/85 px-1 py-0.5 backdrop-blur-sm' : ''"
        >
          <StatusBadge v-if="pending" :label="reviewLabel" :tone="reviewTone" dot />
          <StatusBadge v-else-if="album.locked" label="已锁定" tone="warning" />
          <StatusBadge v-else-if="album.visibility === 'private'" label="私密" tone="neutral" />
        </div>

        <span
          class="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-md bg-ink/70 px-1.5 py-1 text-[11px] font-medium leading-none text-paper backdrop-blur-sm"
        >
          <PhImages :size="12" weight="bold" />
          {{ album.imageCount }} 张
        </span>
      </div>

      <div class="flex flex-1 flex-col p-4">
        <div class="flex items-start gap-2">
          <h3 class="line-clamp-1 flex-1 text-[15px] font-semibold tracking-[-0.01em] text-ink">
            {{ album.title }}
          </h3>
          <PhLockSimple
            v-if="album.visibility === 'private'"
            :size="14"
            class="mt-0.5 shrink-0 text-muted"
            aria-label="私密图集"
          />
        </div>

        <p class="mt-1.5 line-clamp-2 min-h-10 text-[13px] leading-5 text-muted">
          {{ album.description || '这个图集还没有写下简介。' }}
        </p>

        <div v-if="album.tags.length" class="mt-3 flex flex-wrap gap-1.5">
          <span
            v-for="tag in album.tags.slice(0, 3)"
            :key="tag.id"
            class="rounded border border-line bg-paper px-1.5 py-0.5 text-[11px] leading-4 text-ink-soft"
          >
            #{{ tag.name }}
          </span>
          <span v-if="album.tags.length > 3" class="self-center text-[11px] text-muted">
            +{{ album.tags.length - 3 }}
          </span>
        </div>

        <div class="mt-auto flex items-center justify-between gap-2 border-t border-line/70 pt-3">
          <span class="min-w-0 truncate text-xs text-muted">
            {{ album.owner?.username ?? '未知作者' }}
          </span>

          <div class="flex items-center gap-0.5">
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs transition"
              :class="album.likedByMe ? 'text-danger' : 'text-muted hover:text-ink'"
              :aria-pressed="album.likedByMe"
              :aria-label="album.likedByMe ? '取消点赞' : '点赞'"
              @click.prevent.stop="emit('like', album)"
            >
              <PhHeart :size="15" :weight="album.likedByMe ? 'fill' : 'regular'" />
              {{ album.likeCount }}
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs transition"
              :class="album.favoritedByMe ? 'text-accent' : 'text-muted hover:text-ink'"
              :aria-pressed="album.favoritedByMe"
              :aria-label="album.favoritedByMe ? '取消收藏' : '收藏'"
              @click.prevent.stop="emit('favorite', album)"
            >
              <PhBookmarkSimple :size="15" :weight="album.favoritedByMe ? 'fill' : 'regular'" />
              {{ album.favoriteCount }}
            </button>
          </div>
        </div>
      </div>
    </RouterLink>
  </article>
</template>
