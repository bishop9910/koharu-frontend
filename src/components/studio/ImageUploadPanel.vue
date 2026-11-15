<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import {
  PhArrowRight,
  PhCheckCircle,
  PhImages,
  PhSpinnerGap,
  PhUploadSimple,
  PhWarningCircle,
  PhX
} from '@phosphor-icons/vue'
import { uploadImage } from '@/api/image'
import { formatBytes, getErrorMessage } from '@/utils/format'

interface PickedFile {
  key: string
  file: File
  url: string
}

const router = useRouter()
const message = useMessage()

const files = ref<PickedFile[]>([])
const uploading = ref(false)
const progress = ref({ done: 0, total: 0 })
const result = ref<{ success: number; failed: number } | null>(null)
const dragging = ref(false)
const inputRef = ref<HTMLInputElement | null>(null)

const totalSize = computed(() => files.value.reduce((sum, item) => sum + item.file.size, 0))
const canUpload = computed(() => files.value.length > 0 && !uploading.value)

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

function validate(file: File): string | null {
  if (!ACCEPTED.includes(file.type)) return `${file.name}：仅支持 JPG、PNG、WebP、GIF`
  if (file.size > 20 * 1024 * 1024) return `${file.name}：超过 20MB`
  return null
}

function addFiles(list: FileList | File[]) {
  result.value = null
  const incoming = Array.from(list)
  for (const file of incoming) {
    if (files.value.length >= 20) {
      message.warning('一次最多选择 20 张图片')
      break
    }
    const invalid = validate(file)
    if (invalid) {
      message.warning(invalid)
      continue
    }
    files.value.push({
      key: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      url: URL.createObjectURL(file)
    })
  }
}

function onInputChange(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.files) addFiles(input.files)
  input.value = ''
}

function onDrop(event: DragEvent) {
  dragging.value = false
  if (event.dataTransfer?.files) addFiles(event.dataTransfer.files)
}

function removeFile(key: string) {
  const target = files.value.find((item) => item.key === key)
  if (target) URL.revokeObjectURL(target.url)
  files.value = files.value.filter((item) => item.key !== key)
}

function clearAll() {
  for (const item of files.value) URL.revokeObjectURL(item.url)
  files.value = []
}

async function uploadAll() {
  if (!canUpload.value) return
  uploading.value = true
  progress.value = { done: 0, total: files.value.length }
  result.value = null

  let success = 0
  let failed = 0
  let lastError: unknown

  const snapshot = [...files.value]
  for (const item of snapshot) {
    const formData = new FormData()
    formData.append('file', item.file)
    try {
      await uploadImage(formData)
      success++
      removeFile(item.key)
    } catch (error) {
      failed++
      lastError = error
    } finally {
      progress.value = { done: success + failed, total: snapshot.length }
    }
  }

  uploading.value = false
  result.value = { success, failed }
  clearAll()

  if (success > 0 && failed === 0) {
    message.success(`已提交 ${success} 张图片，等待审核`)
  } else if (success > 0) {
    message.warning(`成功 ${success} 张，${failed} 张失败：${getErrorMessage(lastError, '上传失败')}`)
  } else {
    message.error(getErrorMessage(lastError, '图片上传失败'))
  }
}

onBeforeUnmount(clearAll)
</script>

<template>
  <section class="surface p-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 class="text-sm font-semibold text-ink">上传图片</h3>
        <p class="mt-1 text-xs leading-5 text-muted">
          支持 JPG、PNG、WebP、GIF，单张最大 20MB，一次最多 20 张。提交后进入待审核队列。
        </p>
      </div>
      <RouterLink :to="{ name: 'my-images-pending' }" class="btn btn-ghost btn-sm">
        查看待审核
        <PhArrowRight :size="13" />
      </RouterLink>
    </div>

    <div
      class="mt-4 rounded-xl border border-dashed p-4 text-center transition"
      :class="dragging ? 'border-accent bg-accent-soft/60' : 'border-line-strong bg-paper/40'"
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="onDrop"
    >
      <input
        ref="inputRef"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        class="sr-only"
        @change="onInputChange"
      />
      <PhUploadSimple :size="26" class="mx-auto text-muted" />
      <p class="mt-2 text-xs text-ink-soft">把图片拖到这里，或</p>
      <button type="button" class="btn btn-outline btn-sm mt-2" @click="inputRef?.click()">
        选择图片
      </button>
      <p class="mt-2 text-[10px] text-muted">已选择 {{ files.length }} / 20 张 · {{ formatBytes(totalSize) }}</p>
    </div>

    <div v-if="files.length" class="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
      <div v-for="item in files" :key="item.key" class="group relative aspect-square overflow-hidden rounded-lg border border-line bg-paper">
        <img :src="item.url" :alt="item.file.name" class="size-full object-cover" />
        <button
          type="button"
          class="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-black/55 text-white opacity-0 transition group-hover:opacity-100"
          :disabled="uploading"
          title="移除"
          @click="removeFile(item.key)"
        >
          <PhX :size="11" weight="bold" />
        </button>
      </div>
    </div>

    <div class="mt-4 flex flex-wrap items-center gap-2">
      <button type="button" class="btn btn-accent btn-sm" :disabled="!canUpload" @click="uploadAll">
        <PhSpinnerGap v-if="uploading" :size="13" class="animate-spin" />
        <PhUploadSimple v-else :size="13" />
        {{ uploading ? `上传中 ${progress.done}/${progress.total}` : files.length ? `上传 ${files.length} 张` : '上传' }}
      </button>
      <button
        v-if="files.length && !uploading"
        type="button"
        class="btn btn-ghost btn-sm"
        @click="clearAll"
      >
        清空
      </button>
    </div>

    <div
      v-if="result"
      class="mt-4 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2.5 text-xs"
      :class="result.failed ? 'border-warning/30 bg-warning-soft/50 text-warning' : 'border-success/25 bg-success-soft/60 text-success'"
    >
      <PhWarningCircle v-if="result.failed" :size="15" />
      <PhCheckCircle v-else :size="15" />
      <span>
        本次提交 {{ result.success }} 张{{ result.failed ? `，${result.failed} 张失败` : '，等待审核' }}
      </span>
      <button
        type="button"
        class="ml-auto inline-flex items-center gap-1 text-[11px] underline-offset-2 hover:underline"
        @click="router.push({ name: 'my-images-pending' })"
      >
        <PhImages :size="12" />
        去待审核查看
      </button>
    </div>
  </section>
</template>
