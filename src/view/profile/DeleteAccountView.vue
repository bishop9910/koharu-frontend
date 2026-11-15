<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { PhSpinnerGap, PhTrash, PhWarningCircle } from '@phosphor-icons/vue'
import { deleteUser } from '@/api/users'
import { useUserStore } from '@/stores/user'
import { verifyCurrentPassword } from '@/utils/reauth'
import { getErrorMessage } from '@/utils/format'
import { Role } from '@/enums/role'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'

const router = useRouter()
const message = useMessage()
const userStore = useUserStore()

const confirmed = ref(false)
const password = ref('')
const confirmName = ref('')
const loading = ref(false)
const errorText = ref('')

const isSuperAdmin = computed(() => userStore.role === Role.SUPER_ADMIN)
const canSubmit = computed(
  () =>
    !isSuperAdmin.value &&
    confirmed.value &&
    Boolean(password.value) &&
    confirmName.value.trim() === userStore.username
)

async function handleDelete() {
  if (loading.value || !canSubmit.value) return
  if (!userStore.userId) return
  errorText.value = ''
  loading.value = true

  try {
    const reauthToken = await verifyCurrentPassword(password.value)
    await deleteUser(userStore.userId, reauthToken)
    userStore.logout()
    message.success('账号已删除')
    await router.replace({ name: 'login' })
  } catch (err) {
    errorText.value = getErrorMessage(err, '删除账号失败')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="max-w-2xl">
    <AppPageHeader
      title="删除账号"
      description="删除后账号将无法登录，相关个人数据会按后端清理策略处理。"
    />

    <div class="mb-4 flex items-start gap-2.5 rounded-xl border border-danger/25 bg-danger-soft/45 px-4 py-3 text-xs leading-5 text-danger">
      <PhWarningCircle :size="16" class="mt-0.5 shrink-0" />
      <p>此操作不可撤销。你上传的图片是否保留取决于站点策略；图集与收藏等个人数据会被移除。</p>
    </div>

    <div v-if="isSuperAdmin" class="surface border-danger/30 p-5">
      <h3 class="flex items-center gap-2 text-sm font-semibold text-danger">
        <PhWarningCircle :size="16" />
        超级管理员账号不允许删除
      </h3>
      <p class="mt-2 text-xs leading-5 text-muted">
        如需停用，请先把权限移交给另一位管理员，再由对方处理。
      </p>
    </div>

    <div v-else class="surface p-5">
      <h3 class="text-sm font-semibold text-ink">确认删除</h3>
      <p class="mt-1 text-xs leading-5 text-muted">
        为了确认是你本人操作，请输入当前密码，并输入用户名
        <span class="font-medium text-ink">{{ userStore.username }}</span>。
      </p>

      <div class="mt-4 space-y-3">
        <div>
          <label class="field-label" for="delete-password">当前密码</label>
          <n-input
            id="delete-password"
            v-model:value="password"
            type="password"
            show-password-on="click"
            placeholder="输入当前密码"
            class="mt-1"
            :maxlength="100"
          />
        </div>

        <div>
          <label class="field-label" for="delete-confirm-name">确认用户名</label>
          <n-input
            id="delete-confirm-name"
            v-model:value="confirmName"
            :placeholder="`输入 ${userStore.username}`"
            class="mt-1"
            :maxlength="50"
          />
        </div>

        <n-checkbox v-model:checked="confirmed">
          我确认了解删除后果，并且不再需要这个账号
        </n-checkbox>
      </div>

      <p v-if="errorText" class="mt-3 rounded-lg border border-danger/25 bg-danger-soft/50 px-3 py-2 text-[11px] text-danger">
        {{ errorText }}
      </p>

      <div class="mt-5 flex items-center gap-2 border-t border-line pt-4">
        <button type="button" class="btn btn-danger btn-sm" :disabled="loading || !canSubmit" @click="handleDelete">
          <PhSpinnerGap v-if="loading" :size="13" class="animate-spin" />
          <PhTrash v-else :size="13" />
          永久删除账号
        </button>
        <RouterLink :to="{ name: 'profile' }" class="btn btn-ghost btn-sm">返回个人资料</RouterLink>
      </div>
    </div>
  </div>
</template>
