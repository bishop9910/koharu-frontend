<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useDialog, useMessage } from 'naive-ui'
import type { UploadCustomRequestOptions } from 'naive-ui/es/upload'
import {
  PhArrowUpRight,
  PhCheckCircle,
  PhClockCounterClockwise,
  PhImage,
  PhSpinnerGap,
  PhWarningCircle,
  PhXCircle
} from '@phosphor-icons/vue'
import { deleteAvatar, getAvatarSubmission, uploadAvatar } from '@/api/avatars'
import { getCurrentUser } from '@/api/users'
import type { AvatarSubmissionInfo, User } from '@/api/types'
import { Role, hasRole } from '@/enums/role'
import { useUserStore } from '@/stores/user'
import { avatarImageUrl, withAccessToken } from '@/utils/media'
import { formatDateTime, getErrorMessage } from '@/utils/format'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'
import LoadingBlock from '@/components/ui/LoadingBlock.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'

const message = useMessage()
const dialog = useDialog()
const userStore = useUserStore()

const loading = ref(true)
const busy = ref(false)
const profile = ref<User | null>(null)
const submission = ref<AvatarSubmissionInfo | null>(null)
const version = ref(0)
const previewFailed = ref(false)

const isStaff = computed(() => hasRole(userStore.role, Role.MODERATOR))
const hasAvatar = computed(() => Boolean(profile.value?.avatar))
const pending = computed(() => submission.value?.status === 'pending')
const rejected = computed(() => submission.value?.status === 'rejected')

const pendingSrc = computed(() => {
  if (!userStore.userId || !pending.value) return ''
  const url = withAccessToken(avatarImageUrl(userStore.userId, true, version.value))
  return url
})

async function loadSubmission(userId: string) {
  try {
    submission.value = await getAvatarSubmission(userId)
  } catch {
    submission.value = null
  }
}

async function load() {
  loading.value = true
  previewFailed.value = false
  try {
    const user = await getCurrentUser()
    profile.value = user
    version.value++
    userStore.setUserInfo({ id: user.id, username: user.username, role: user.role })
    await loadSubmission(user.id)
  } catch (err) {
    message.error(getErrorMessage(err, '加载头像信息失败'))
  } finally {
    loading.value = false
  }
}

function validate(file: File): string | null {
  if (!file.type.startsWith('image/')) return '请选择图片文件'
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
    return '仅支持 JPG、PNG、WebP、GIF'
  }
  if (file.size > 20 * 1024 * 1024) return '图片不能超过 20MB'
  return null
}

async function handleUpload(options: UploadCustomRequestOptions) {
  const { file, onFinish, onError } = options
  if (!userStore.userId || !file.file) {
    onError?.()
    return
  }
  const raw = file.file as File
  const invalid = validate(raw)
  if (invalid) {
    message.warning(invalid)
    onError?.()
    return
  }

  busy.value = true
  try {
    await uploadAvatar(userStore.userId, raw)
    message.success('头像已提交，审核通过后自动生效')
    previewFailed.value = false
    await load()
    onFinish?.()
  } catch (err) {
    message.error(getErrorMessage(err, '头像上传失败'))
    onError?.()
  } finally {
    busy.value = false
  }
}

function handleDelete() {
  if (!userStore.userId || busy.value) return
  dialog.warning({
    title: '删除头像',
    content: '删除后头像会恢复为默认状态；如果正在审核，待审投稿也会一并作废。',
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      busy.value = true
      try {
        await deleteAvatar(userStore.userId)
        message.success('头像已删除')
        await load()
      } catch (err) {
        message.error(getErrorMessage(err, '删除头像失败'))
      } finally {
        busy.value = false
      }
    }
  })
}

onMounted(load)
</script>

<template>
  <div>
    <AppPageHeader title="我的头像" description="头像会展示在个人主页、图集作者和审核列表里。提交后需要审核。">
      <template #actions>
        <RouterLink
          v-if="isStaff"
          :to="{ name: 'admin-review', query: { tab: 'avatars' } }"
          class="btn btn-outline btn-sm"
        >
          头像审核
          <PhArrowUpRight :size="13" />
        </RouterLink>
      </template>
    </AppPageHeader>

    <LoadingBlock v-if="loading" compact />

    <div v-else-if="profile" class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section class="surface p-5">
        <div class="flex flex-col gap-5 sm:flex-row sm:items-center">
          <UserAvatar
            :user-id="profile.id"
            :name="profile.username"
            :size="96"
            :version="version"
          />

          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-base font-semibold text-ink">当前头像</h3>
              <StatusBadge v-if="pending" label="审核中" tone="warning" dot />
              <StatusBadge v-else-if="rejected" label="上次未通过" tone="danger" />
            </div>
            <p class="mt-1 text-xs leading-5 text-muted">
              支持 JPG、PNG、WebP、GIF，最大 20MB。建议使用正方形图片，展示效果更好。
            </p>

            <div class="mt-3 flex flex-wrap gap-2">
              <n-upload
                accept="image/jpeg,image/png,image/webp,image/gif"
                :show-file-list="false"
                :custom-request="handleUpload"
                :disabled="busy || pending"
              >
                <button type="button" class="btn btn-accent btn-sm" :disabled="busy || pending">
                  <PhSpinnerGap v-if="busy" :size="13" class="animate-spin" />
                  <PhImage v-else :size="14" />
                  {{ pending ? '等待审核中' : hasAvatar ? '更换头像' : '上传头像' }}
                </button>
              </n-upload>

              <button
                type="button"
                class="btn btn-ghost btn-sm text-danger hover:bg-danger-soft"
                :disabled="busy || (!hasAvatar && !pending)"
                @click="handleDelete"
              >
                删除头像
              </button>
            </div>
          </div>
        </div>

        <div v-if="pending && pendingSrc && !previewFailed" class="mt-5 flex items-center gap-4 border-t border-line pt-5">
          <div class="size-20 shrink-0 overflow-hidden rounded-full border border-line bg-paper">
            <img
              :src="pendingSrc"
              alt="待审核头像"
              class="size-full object-cover"
              @error="previewFailed = true"
            />
          </div>
          <div class="min-w-0">
            <p class="flex items-center gap-1.5 text-xs font-medium text-ink">
              <PhClockCounterClockwise :size="14" class="text-warning" />
              待审核投稿
            </p>
            <p v-if="submission" class="mt-1 text-[11px] text-muted">
              提交于 {{ formatDateTime(submission.createdAt) }}
            </p>
            <p class="mt-1 text-[11px] leading-5 text-muted">
              审核通过后会自动替换当前头像；等待期间可以继续浏览站点。
            </p>
          </div>
        </div>

        <div v-if="rejected && submission?.rejectReason" class="mt-5 flex gap-2 border-t border-line pt-5">
          <PhXCircle :size="16" class="mt-0.5 shrink-0 text-danger" />
          <div>
            <p class="text-xs font-medium text-ink">上次提交未通过</p>
            <p class="mt-1 text-[11px] leading-5 text-muted">{{ submission.rejectReason }}</p>
          </div>
        </div>
      </section>

      <aside class="space-y-4">
        <section class="surface-flat p-5">
          <h3 class="flex items-center gap-2 text-sm font-semibold text-ink">
            <PhCheckCircle :size="16" class="text-accent" />
            审核规则
          </h3>
          <ul class="mt-3 space-y-2 text-[11px] leading-5 text-muted">
            <li>· 同一时间只能有一条待审头像。</li>
            <li>· 审核通过后才会对外展示。</li>
            <li>· 未通过时旧头像保持不变，并会显示拒绝原因。</li>
            <li>· 删除头像会同时作废正在审核的投稿。</li>
          </ul>
        </section>

        <section class="surface-flat p-5">
          <h3 class="flex items-center gap-2 text-sm font-semibold text-ink">
            <PhWarningCircle :size="16" class="text-warning" />
            展示位置
          </h3>
          <p class="mt-2 text-[11px] leading-5 text-muted">
            头像会出现在顶部导航、图集作者、图片审核队列与公开主页。请避免使用侵权或不当图片。
          </p>
        </section>
      </aside>
    </div>
  </div>
</template>
