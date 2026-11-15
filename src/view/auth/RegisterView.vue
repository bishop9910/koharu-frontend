<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import {
  PhCheckCircle,
  PhEnvelopeSimple,
  PhLockSimple,
  PhSpinnerGap,
  PhUser
} from '@phosphor-icons/vue'
import AuthLayout from '@/components/layout/AuthLayout.vue'
import { getPublicKey } from '@/api/auth'
import { createUser } from '@/api/users'
import { encryptPassword } from '@/utils/crypto'
import { getErrorMessage } from '@/utils/format'

const router = useRouter()
const message = useMessage()

const username = ref('')
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const bio = ref('')
const loading = ref(false)
const errorText = ref('')

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const strength = computed(() => {
  const value = password.value
  if (!value) return { score: 0, label: '', tone: '' }
  let score = 0
  if (value.length >= 8) score++
  if (value.length >= 12) score++
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++
  if (/\d/.test(value)) score++
  if (/[^a-zA-Z0-9]/.test(value)) score++
  if (score <= 2) return { score: 1, label: '较弱', tone: 'bg-danger' }
  if (score <= 3) return { score: 2, label: '一般', tone: 'bg-warning' }
  return { score: 3, label: '较强', tone: 'bg-success' }
})

const passwordMismatch = computed(
  () => confirmPassword.value.length > 0 && confirmPassword.value !== password.value
)

function validate() {
  errorText.value = ''
  const name = username.value.trim()
  if (name.length < 3 || name.length > 50) {
    errorText.value = '用户名长度为 3 到 50 个字符'
    return false
  }
  if (!emailPattern.test(email.value.trim())) {
    errorText.value = '请输入正确的邮箱地址'
    return false
  }
  if (password.value.length < 6 || password.value.length > 100) {
    errorText.value = '密码长度为 6 到 100 个字符'
    return false
  }
  if (password.value !== confirmPassword.value) {
    errorText.value = '两次输入的密码不一致'
    return false
  }
  return true
}

async function handleSubmit() {
  if (loading.value || !validate()) return
  loading.value = true

  try {
    const { publicKey } = await getPublicKey()
    await createUser({
      username: username.value.trim(),
      email: email.value.trim(),
      password: encryptPassword(password.value, publicKey),
      bio: bio.value.trim() || undefined,
      encrypted: true
    })

    message.success('注册成功，请登录')
    await router.replace({ name: 'login', query: { username: username.value.trim() } })
  } catch (err) {
    errorText.value = getErrorMessage(err, '注册失败')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <AuthLayout title="创建账号" subtitle="注册后即可上传图片、创建图库并参与社区互动。">
    <form class="space-y-3" @submit.prevent="handleSubmit">
      <div>
        <label class="field-label" for="register-username">用户名</label>
        <n-input
          id="register-username"
          v-model:value="username"
          placeholder="3-50 个字符"
          size="large"
          :maxlength="50"
          class="mt-1"
        >
          <template #prefix>
            <PhUser :size="16" class="text-muted" />
          </template>
        </n-input>
      </div>

      <div>
        <label class="field-label" for="register-email">邮箱</label>
        <n-input
          id="register-email"
          v-model:value="email"
          placeholder="用于账号找回与通知"
          size="large"
          :maxlength="254"
          class="mt-1"
        >
          <template #prefix>
            <PhEnvelopeSimple :size="16" class="text-muted" />
          </template>
        </n-input>
      </div>

      <div>
        <label class="field-label" for="register-password">密码</label>
        <n-input
          id="register-password"
          v-model:value="password"
          type="password"
          show-password-on="click"
          placeholder="6-100 个字符"
          size="large"
          :maxlength="100"
          class="mt-1"
        >
          <template #prefix>
            <PhLockSimple :size="16" class="text-muted" />
          </template>
        </n-input>
        <div v-if="password" class="mt-1.5 flex items-center gap-2">
          <div class="flex flex-1 gap-1">
            <span
              v-for="index in 3"
              :key="index"
              class="h-1 flex-1 rounded-full"
              :class="index <= strength.score ? strength.tone : 'bg-line'"
            />
          </div>
          <span class="w-6 text-right text-[10px] text-muted">{{ strength.label }}</span>
        </div>
      </div>

      <div>
        <label class="field-label" for="register-confirm">确认密码</label>
        <n-input
          id="register-confirm"
          v-model:value="confirmPassword"
          type="password"
          show-password-on="click"
          placeholder="再输入一次密码"
          size="large"
          :maxlength="100"
          class="mt-1"
        >
          <template #prefix>
            <PhCheckCircle :size="16" class="text-muted" />
          </template>
        </n-input>
        <p v-if="passwordMismatch" class="mt-1 text-[11px] text-danger">两次输入的密码不一致</p>
      </div>

      <div>
        <label class="field-label" for="register-bio">自我介绍（可选）</label>
        <n-input
          id="register-bio"
          v-model:value="bio"
          type="textarea"
          placeholder="介绍一下自己，最多 500 字"
          :maxlength="500"
          show-count
          :autosize="{ minRows: 2, maxRows: 4 }"
          class="mt-1"
        />
      </div>

      <p v-if="errorText" class="rounded-lg border border-danger/25 bg-danger-soft/50 px-3 py-2 text-[11px] leading-5 text-danger">
        {{ errorText }}
      </p>

      <button type="submit" class="btn btn-accent btn-lg w-full" :disabled="loading">
        <PhSpinnerGap v-if="loading" :size="15" class="animate-spin" />
        创建账号
      </button>

      <p class="text-center text-[10px] leading-4 text-muted">
        注册即表示你同意合理使用图片，并遵守社区内容规范。
      </p>
    </form>

    <template #footer>
      已经有账号？
      <RouterLink to="/login" class="font-medium text-accent hover:underline">去登录</RouterLink>
    </template>
  </AuthLayout>
</template>
