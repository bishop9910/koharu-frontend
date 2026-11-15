<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import {
  PhCheck,
  PhEye,
  PhEyeSlash,
  PhLockSimple,
  PhShieldCheck,
  PhSpinnerGap,
  PhWarningCircle
} from '@phosphor-icons/vue'
import { getPublicKey } from '@/api/auth'
import { changePassword } from '@/api/users'
import { encryptPassword } from '@/utils/crypto'
import { verifyCurrentPassword } from '@/utils/reauth'
import { getErrorMessage } from '@/utils/format'
import { useUserStore } from '@/stores/user'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'

const router = useRouter()
const message = useMessage()
const userStore = useUserStore()

const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const loading = ref(false)
const errorText = ref('')
const showCurrent = ref(false)
const showNew = ref(false)

const rules = computed(() => [
  { label: '至少 8 个字符', ok: newPassword.value.length >= 8 },
  { label: '包含字母和数字', ok: /[a-zA-Z]/.test(newPassword.value) && /\d/.test(newPassword.value) },
  { label: '两次输入一致', ok: Boolean(newPassword.value) && newPassword.value === confirmPassword.value }
])

function validate() {
  errorText.value = ''
  if (!currentPassword.value) {
    errorText.value = '请输入当前密码'
    return false
  }
  if (newPassword.value.length < 6 || newPassword.value.length > 100) {
    errorText.value = '新密码长度为 6 到 100 个字符'
    return false
  }
  if (newPassword.value !== confirmPassword.value) {
    errorText.value = '两次输入的新密码不一致'
    return false
  }
  if (currentPassword.value === newPassword.value) {
    errorText.value = '新密码不能与当前密码相同'
    return false
  }
  return true
}

async function handleSubmit() {
  if (loading.value || !validate()) return
  loading.value = true

  try {
    const reauthToken = await verifyCurrentPassword(currentPassword.value)
    const { publicKey } = await getPublicKey()
    await changePassword(
      {
        newPassword: encryptPassword(newPassword.value, publicKey),
        encrypted: true
      },
      reauthToken
    )

    message.success('密码已修改，所有登录设备已退出，请重新登录')
    userStore.logout()
    await router.replace({ name: 'login' })
  } catch (err) {
    errorText.value = getErrorMessage(err, '修改密码失败')
  } finally {
    loading.value = false
  }
}

onBeforeUnmount(() => {
  currentPassword.value = ''
  newPassword.value = ''
  confirmPassword.value = ''
})
</script>

<template>
  <div class="max-w-xl">
    <AppPageHeader
      title="修改密码"
      description="修改密码前需要验证当前密码。成功后所有登录会话都会失效，需要重新登录。"
    />

    <form class="surface p-5" @submit.prevent="handleSubmit">
      <div class="space-y-4">
        <div>
          <label class="field-label" for="current-password">当前密码</label>
          <n-input
            id="current-password"
            v-model:value="currentPassword"
            :type="showCurrent ? 'text' : 'password'"
            placeholder="请输入当前密码"
            size="large"
            :maxlength="100"
            class="mt-1"
          >
            <template #prefix>
              <PhLockSimple :size="16" class="text-muted" />
            </template>
            <template #suffix>
              <button type="button" class="text-muted transition hover:text-ink" @click="showCurrent = !showCurrent">
                <PhEyeSlash v-if="showCurrent" :size="16" />
                <PhEye v-else :size="16" />
              </button>
            </template>
          </n-input>
        </div>

        <div>
          <label class="field-label" for="new-password">新密码</label>
          <n-input
            id="new-password"
            v-model:value="newPassword"
            :type="showNew ? 'text' : 'password'"
            placeholder="6-100 个字符，建议更长一些"
            size="large"
            :maxlength="100"
            class="mt-1"
          >
            <template #prefix>
              <PhShieldCheck :size="16" class="text-muted" />
            </template>
            <template #suffix>
              <button type="button" class="text-muted transition hover:text-ink" @click="showNew = !showNew">
                <PhEyeSlash v-if="showNew" :size="16" />
                <PhEye v-else :size="16" />
              </button>
            </template>
          </n-input>
        </div>

        <div>
          <label class="field-label" for="confirm-new-password">确认新密码</label>
          <n-input
            id="confirm-new-password"
            v-model:value="confirmPassword"
            type="password"
            show-password-on="click"
            placeholder="再次输入新密码"
            size="large"
            :maxlength="100"
            class="mt-1"
            @keyup.enter="handleSubmit"
          />
        </div>

        <ul class="space-y-1.5 rounded-lg bg-paper px-3 py-2.5">
          <li
            v-for="rule in rules"
            :key="rule.label"
            class="flex items-center gap-2 text-[11px]"
            :class="rule.ok ? 'text-success' : 'text-muted'"
          >
            <PhCheck v-if="rule.ok" :size="12" weight="bold" />
            <span v-else class="size-3 rounded-full border border-line" />
            {{ rule.label }}
          </li>
        </ul>

        <p v-if="errorText" class="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft/50 px-3 py-2 text-[11px] leading-5 text-danger">
          <PhWarningCircle :size="14" class="mt-0.5 shrink-0" />
          {{ errorText }}
        </p>
      </div>

      <div class="mt-5 flex items-center gap-2 border-t border-line pt-4">
        <button
          type="submit"
          class="btn btn-accent btn-sm"
          :disabled="loading || !currentPassword || !newPassword || !confirmPassword"
        >
          <PhSpinnerGap v-if="loading" :size="13" class="animate-spin" />
          更新密码
        </button>
        <RouterLink :to="{ name: 'sessions' }" class="btn btn-ghost btn-sm">查看登录设备</RouterLink>
      </div>
    </form>
  </div>
</template>
