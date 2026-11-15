<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useMessage } from 'naive-ui'
import {
  PhArrowUpRight,
  PhCheckCircle,
  PhEnvelopeSimple,
  PhImage,
  PhSpinnerGap,
  PhUserCircle
} from '@phosphor-icons/vue'
import { getCurrentUser, updateUser } from '@/api/users'
import type { User } from '@/api/types'
import { useUserStore } from '@/stores/user'
import { ROLE_LABEL, Role } from '@/enums/role'
import { formatDate, getErrorMessage } from '@/utils/format'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'
import LoadingBlock from '@/components/ui/LoadingBlock.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'

const message = useMessage()
const userStore = useUserStore()

const loading = ref(true)
const saving = ref(false)
const profile = ref<User | null>(null)

const form = reactive({
  username: '',
  email: '',
  bio: ''
})

const isSuperAdmin = computed(() => profile.value?.role === Role.SUPER_ADMIN)

const dirty = computed(() => {
  if (!profile.value) return false
  return (
    form.username !== profile.value.username ||
    form.email !== profile.value.email ||
    form.bio !== (profile.value.bio ?? '')
  )
})

const avatarVersion = ref(0)

function syncForm(user: User) {
  profile.value = user
  form.username = user.username
  form.email = user.email
  form.bio = user.bio ?? ''
  userStore.setUserInfo({
    id: user.id,
    username: user.username,
    role: user.role,
    reviewExempt: user.reviewExempt
  })
}

async function loadProfile() {
  loading.value = true
  try {
    const user = await getCurrentUser()
    syncForm(user)
    avatarVersion.value++
  } catch (err) {
    message.error(getErrorMessage(err, '加载个人资料失败'))
  } finally {
    loading.value = false
  }
}

async function handleSave() {
  if (!profile.value || saving.value || !dirty.value) return

  const username = form.username.trim()
  const email = form.email.trim()
  if (username.length < 3 || username.length > 50) {
    message.warning('用户名长度为 3 到 50 个字符')
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    message.warning('请输入正确的邮箱地址')
    return
  }

  saving.value = true
  try {
    const updated = await updateUser(profile.value.id, {
      username,
      email,
      bio: form.bio.trim()
    })
    syncForm(updated)
    message.success('资料已保存')
  } catch (err) {
    message.error(getErrorMessage(err, '保存失败'))
  } finally {
    saving.value = false
  }
}

function reset() {
  if (profile.value) syncForm(profile.value)
}

onMounted(loadProfile)
</script>

<template>
  <div>
    <AppPageHeader
      title="个人资料"
      description="管理公开显示的用户名、邮箱与自我介绍。用户名在站内唯一。"
    />

    <LoadingBlock v-if="loading" compact />

    <div v-else-if="profile" class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div class="space-y-4">
        <section class="surface p-5">
          <div class="flex items-center gap-4">
            <UserAvatar
              :user-id="profile.id"
              :name="profile.username"
              :size="64"
              :version="avatarVersion"
            />
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="truncate text-base font-semibold text-ink">{{ profile.username }}</h3>
                <StatusBadge :label="ROLE_LABEL[profile.role]" tone="accent" />
                <StatusBadge
                  v-if="profile.emailVerified"
                  label="邮箱已验证"
                  tone="success"
                  dot
                />
              </div>
              <p class="mt-1 line-clamp-2 text-xs leading-5 text-muted">
                {{ profile.bio || '还没有填写自我介绍。' }}
              </p>
            </div>
          </div>

          <div class="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
            <RouterLink :to="{ name: 'avatar' }" class="btn btn-outline btn-sm">
              <PhImage :size="14" />
              管理头像
            </RouterLink>
            <RouterLink :to="{ name: 'sessions' }" class="btn btn-ghost btn-sm">
              登录设备
            </RouterLink>
          </div>
        </section>

        <section class="surface p-5">
          <h3 class="text-sm font-semibold text-ink">基本资料</h3>
          <p class="mt-1 text-xs text-muted">资料修改会立即生效。</p>

          <div class="mt-4 space-y-4">
            <div>
              <label class="field-label" for="profile-username">用户名</label>
              <n-input
                id="profile-username"
                v-model:value="form.username"
                :maxlength="50"
                :disabled="isSuperAdmin"
                placeholder="用户名"
                class="mt-1"
              />
              <p v-if="isSuperAdmin" class="mt-1 text-[11px] text-muted">超级管理员的用户名不可修改。</p>
            </div>

            <div>
              <label class="field-label" for="profile-email">邮箱</label>
              <n-input
                id="profile-email"
                v-model:value="form.email"
                :maxlength="254"
                placeholder="邮箱"
                class="mt-1"
              />
              <p class="mt-1 flex items-center gap-1 text-[11px] text-muted">
                <PhEnvelopeSimple :size="12" />
                {{ profile.emailVerified ? '邮箱已验证。' : '邮箱尚未验证。' }}
              </p>
            </div>

            <div>
              <label class="field-label" for="profile-bio">自我介绍</label>
              <n-input
                id="profile-bio"
                v-model:value="form.bio"
                type="textarea"
                :maxlength="500"
                :autosize="{ minRows: 3, maxRows: 6 }"
                placeholder="介绍一下自己，最多 500 字"
                class="mt-1"
              />
              <p class="mt-1 text-right text-[10px] text-muted">{{ form.bio.length }} / 500</p>
            </div>
          </div>

          <div class="mt-4 flex items-center gap-2 border-t border-line pt-4">
            <button type="button" class="btn btn-accent btn-sm" :disabled="saving || !dirty" @click="handleSave">
              <PhSpinnerGap v-if="saving" :size="13" class="animate-spin" />
              保存修改
            </button>
            <button type="button" class="btn btn-ghost btn-sm" :disabled="!dirty" @click="reset">重置</button>
            <span v-if="dirty" class="ml-auto text-[11px] text-warning">有未保存的修改</span>
          </div>
        </section>
      </div>

      <aside class="space-y-4">
        <section class="surface p-5">
          <h3 class="flex items-center gap-2 text-sm font-semibold text-ink">
            <PhUserCircle :size="16" class="text-accent" />
            账号信息
          </h3>
          <dl class="mt-4 space-y-3 text-xs">
            <div>
              <dt class="text-muted">用户 ID</dt>
              <dd class="mt-0.5 break-all font-mono text-[11px] text-ink-soft">{{ profile.id }}</dd>
            </div>
            <div>
              <dt class="text-muted">角色</dt>
              <dd class="mt-1 flex flex-wrap gap-1.5">
                <StatusBadge :label="ROLE_LABEL[profile.role]" tone="accent" />
                <StatusBadge v-if="profile.reviewExempt" label="自审豁免" tone="success" />
              </dd>
            </div>
            <div class="flex justify-between gap-3">
              <dt class="text-muted">注册时间</dt>
              <dd class="text-ink">{{ formatDate(profile.createdAt) }}</dd>
            </div>
          </dl>
        </section>

        <section class="surface-flat p-5">
          <h3 class="flex items-center gap-2 text-sm font-semibold text-ink">
            <PhCheckCircle :size="16" class="text-accent" />
            账号安全
          </h3>
          <p class="mt-2 text-xs leading-5 text-muted">定期更换密码，并检查登录设备是否都是本人操作。</p>
          <div class="mt-3 space-y-2">
            <RouterLink :to="{ name: 'password' }" class="flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink transition hover:border-line-strong">
              修改密码
              <PhArrowUpRight :size="13" class="text-muted" />
            </RouterLink>
            <RouterLink :to="{ name: 'sessions' }" class="flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink transition hover:border-line-strong">
              登录设备
              <PhArrowUpRight :size="13" class="text-muted" />
            </RouterLink>
          </div>
        </section>
      </aside>
    </div>
  </div>
</template>
