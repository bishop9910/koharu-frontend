<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue'
import {
  PhArrowLeft,
  PhArrowRight,
  PhDownloadSimple,
  PhFlag,
  PhX
} from '@phosphor-icons/vue'
import { imagePreviewUrl } from '@/utils/media'
import type { ImageStatus } from '@/enums/status'
import { IMAGE_STATUS_LABEL } from '@/enums/status'

export interface LightboxImage {
  id: string
  filename?: string
  status?: ImageStatus | string
  size?: number
}

const props = withDefaults(
  defineProps<{
    images: LightboxImage[]
    index: number | null
    downloadable?: boolean
    reportable?: boolean
  }>(),
  { downloadable: true, reportable: false }
)

const emit = defineEmits<{
  'update:index': [index: number | null]
  download: [image: LightboxImage]
  report: [image: LightboxImage]
  close: []
}>()

const current = computed(() => {
  if (props.index === null) return null
  return props.images[props.index] ?? null
})
const visible = computed(() => current.value !== null)
const hasPrev = computed(() => props.index !== null && props.index > 0)
const hasNext = computed(
  () => props.index !== null && props.index < props.images.length - 1
)

const statusLabel = computed(() => {
  const status = current.value?.status
  if (!status) return ''
  return IMAGE_STATUS_LABEL[status as ImageStatus] ?? status
})

function close() {
  emit('update:index', null)
  emit('close')
}

function step(delta: number) {
  if (props.index === null) return
  const next = props.index + delta
  if (next >= 0 && next < props.images.length) emit('update:index', next)
}

function onKeydown(event: KeyboardEvent) {
  if (!visible.value) return
  if (event.key === 'Escape') close()
  if (event.key === 'ArrowLeft') step(-1)
  if (event.key === 'ArrowRight') step(1)
}

watch(
  () => visible.value,
  (open) => {
    if (open) {
      window.addEventListener('keydown', onKeydown)
      document.body.style.overflow = 'hidden'
    } else {
      window.removeEventListener('keydown', onKeydown)
      document.body.style.overflow = ''
    }
  }
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <Transition name="lightbox">
      <div
        v-if="visible && current"
        class="fixed inset-0 z-[100] flex flex-col bg-[#141310]/95 text-paper backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label="图片预览"
        @click.self="close"
      >
        <header class="flex h-16 shrink-0 items-center gap-4 px-4 sm:px-6">
          <p class="min-w-0 flex-1 truncate text-sm text-paper/85">
            {{ current.filename || '未命名图片' }}
            <span class="ml-2 text-xs text-paper/45">
              {{ (index ?? 0) + 1 }} / {{ images.length }}
            </span>
          </p>
          <span
            v-if="statusLabel"
            class="hidden rounded-md border border-paper/20 px-2 py-1 text-[11px] text-paper/70 sm:inline"
          >
            {{ statusLabel }}
          </span>
          <button
            v-if="reportable"
            type="button"
            class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-paper/20 px-3 text-sm text-paper/90 transition hover:bg-paper/10"
            @click="emit('report', current)"
          >
            <PhFlag :size="16" />
            <span class="hidden sm:inline">举报</span>
          </button>
          <button
            v-if="downloadable"
            type="button"
            class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-paper/20 px-3 text-sm text-paper/90 transition hover:bg-paper/10"
            @click="emit('download', current)"
          >
            <PhDownloadSimple :size="17" weight="bold" />
            <span class="hidden sm:inline">下载原图</span>
          </button>
          <button
            type="button"
            class="grid size-9 place-items-center rounded-lg text-paper/80 transition hover:bg-paper/10 hover:text-paper"
            aria-label="关闭预览"
            @click="close"
          >
            <PhX :size="22" />
          </button>
        </header>

        <div
          class="relative flex min-h-0 flex-1 items-center justify-center px-3 pb-6 sm:px-16"
          @click.self="close"
        >
          <button
            v-if="hasPrev"
            type="button"
            class="absolute left-2 top-1/2 z-10 grid size-10 -translate-y-1/2 place-items-center rounded-full border border-paper/15 bg-black/20 text-paper/80 transition hover:bg-paper/10 sm:left-5"
            aria-label="上一张"
            @click="step(-1)"
          >
            <PhArrowLeft :size="20" />
          </button>

          <img
            :key="current.id"
            :src="imagePreviewUrl(current.id)"
            :alt="current.filename || '图片预览'"
            class="max-h-full max-w-full select-none object-contain shadow-2xl"
            @click.stop
          />

          <button
            v-if="hasNext"
            type="button"
            class="absolute right-2 top-1/2 z-10 grid size-10 -translate-y-1/2 place-items-center rounded-full border border-paper/15 bg-black/20 text-paper/80 transition hover:bg-paper/10 sm:right-5"
            aria-label="下一张"
            @click="step(1)"
          >
            <PhArrowRight :size="20" />
          </button>

          <p class="absolute bottom-1 left-1/2 -translate-x-1/2 text-[11px] text-paper/35">
            预览为缩略图，下载为原图 · 使用 ← → 切换
          </p>
        </div>

      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.lightbox-enter-active,
.lightbox-leave-active {
  transition: opacity 0.18s ease;
}
.lightbox-enter-from,
.lightbox-leave-to {
  opacity: 0;
}
</style>
