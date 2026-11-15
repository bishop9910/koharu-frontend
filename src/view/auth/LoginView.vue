<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { PhLockSimple, PhSpinnerGap, PhUser } from '@phosphor-icons/vue'
import AuthLayout from '@/components/layout/AuthLayout.vue'
import { getPublicKey, login } from '@/api/auth'
import { useAuthStore } from '@/stores/auth'
import { useUserStore } from '@/stores/user'
import { encryptPassword } from '@/utils/crypto'
import { getErrorMessage, getErrorStatus } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const message = useMessage()
const authStore = useAuthStore()
const userStore = useUserStore()

const username = ref(
  typeof route.query.username === 'string' ? route.query.username : ''
)
const password = ref('')
const loading = ref(false)
const cooldown = ref(0)
const errorText = ref('')

let timer: ReturnType<typeof setInterval> | null = null

function startCooldown(seconds: number) {
  cooldown.value = Math.max(0, Math.ceil(seconds))
  if (timer) clearInterval(timer)
  if (cooldown.value <= 0) return
  timer = setInterval(() => {
    cooldown.value = Math.max(0, cooldown.value - 1)
    if (cooldown.value === 0 && timer) {
      clearInterval(timer)
      timer = null
    }
  }, 1000)
}

function validate() {
  errorText.value = ''
  if (!username.value.trim()) {
    errorText.value = '请输入账号'
    return false
  }
  if (username.value.trim().length < 2 || username.value.trim().length > 50) {
    errorText.value = '账号长度为 2 到 50 个字符'
    return false
  }
  if (password.value.length < 6 || password.value.length > 100) {
    errorText.value = '密码长度为 6 到 100 个字符'
    return false
  }
  return true
}

async function handleSubmit() {
  if (loading.value || cooldown.value > 0 || !validate()) return
  loading.value = true

  try {
    const { publicKey } = await getPublicKey()
    const encryptedPassword = encryptPassword(password.value, publicKey)
    const result = await login({
      username: username.value.trim(),
      password: encryptedPassword,
      encrypted: true
    })

    authStore.setTokens({
      accessToken: result.accessToken,
      refreshToken: result.refreshToken
    })
    userStore.setUserInfo(result.user)

    const redirect = route.query.redirect
    const target =
      typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//')
        ? redirect
        : '/gallery'
    message.success('登录成功')
    await router.replace(target)
  } catch (err) {
    if (getErrorStatus(err) === 401) {
      errorText.value = '账号或密码错误'
    } else {
      errorText.value = getErrorMessage(err, '登录失败，请稍后重试')
    }
    const body = (err as { body?: { retryAfterMs?: number } }).body
    if (getErrorStatus(err) === 429 && body?.retryAfterMs) {
      startCooldown(body.retryAfterMs / 1000)
    }
  } finally {
    loading.value = false
  }
}

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <AuthLayout title="欢迎回来" subtitle="使用账号密码登录 Koharu，继续整理你的摄影档案。">
    <form class="space-y-3" @submit.prevent="handleSubmit">
      <div>
        <label class="field-label" for="login-username">账号</label>
        <n-input
          id="login-username"
          v-model:value="username"
          placeholder="用户名或邮箱"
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
        <label class="field-label" for="login-password">密码</label>
        <n-input
          id="login-password"
          v-model:value="password"
          type="password"
          show-password-on="click"
          placeholder="请输入密码"
          size="large"
          :maxlength="100"
          class="mt-1"
          @keyup.enter="handleSubmit"
        >
          <template #prefix>
            <PhLockSimple :size="16" class="text-muted" />
          </template>
        </n-input>
      </div>

      <p v-if="errorText" class="rounded-lg border border-danger/25 bg-danger-soft/50 px-3 py-2 text-[11px] leading-5 text-danger">
        {{ errorText }}
        <span v-if="cooldown > 0">（{{ cooldown }} 秒后可重试）</span>
      </p>

      <button
        type="submit"
        class="btn btn-accent btn-lg w-full"
        :disabled="loading || cooldown > 0"
        @click.prevent="handleSubmit"
      >
        <PhSpinnerGap v-if="loading" :size="15" class="animate-spin" />
        {{ cooldown > 0 ? `请等待 ${cooldown}s` : '登录' }}
      </button>
    </form>

    <template #footer>
      还没有账号？
      <RouterLink to="/register" class="font-medium text-accent hover:underline">创建账号</RouterLink>
    </template>
  </AuthLayout>
</template>
