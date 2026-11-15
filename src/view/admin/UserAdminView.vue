<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useMessage } from 'naive-ui'
import { PhPencilSimple, PhSpinnerGap, PhTrash, PhUsers } from '@phosphor-icons/vue'
import { deleteUser, listUsers, updateUserRole } from '@/api/users'
import type { UserListItem } from '@/api/types'
import { Role, ROLE_LABEL, ROLE_RANK, hasRole } from '@/enums/role'
import { useUserStore } from '@/stores/user'
import { formatDate, getErrorMessage } from '@/utils/format'
import { verifyCurrentPassword } from '@/utils/reauth'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import LoadingBlock from '@/components/ui/LoadingBlock.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'

const message = useMessage()
const userStore = useUserStore()

const users = ref<UserListItem[]>([])
const loading = ref(true)
const error = ref('')
const page = ref(1)
const pageSize = 20
const total = ref(0)

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))

const roleModalOpen = ref(false)
const roleTarget = ref<UserListItem | null>(null)
const selectedRole = ref<Role | null>(null)
const deleteModalOpen = ref(false)
const deleteTarget = ref<UserListItem | null>(null)
const password = ref('')
const busy = ref(false)

const roleOptions = computed<{ label: string; value: Role }[]>(() => {
  if (!userStore.role) return []
  if (userStore.role === Role.SUPER_ADMIN) {
    return [Role.ADMIN, Role.MODERATOR, Role.USER, Role.GUEST].map((role) => ({
      label: ROLE_LABEL[role],
      value: role
    }))
  }
  if (userStore.role === Role.ADMIN) {
    return [Role.MODERATOR, Role.USER, Role.GUEST].map((role) => ({
      label: ROLE_LABEL[role],
      value: role
    }))
  }
  return [Role.USER, Role.GUEST].map((role) => ({ label: ROLE_LABEL[role], value: role }))
})

function canManage(user: UserListItem): boolean {
  if (user.id === userStore.userId) return false
  if (user.role === Role.SUPER_ADMIN) return false
  if (!userStore.role) return false
  if (userStore.role === Role.SUPER_ADMIN) return true
  // MODERATOR 也能管理 USER/GUEST，只要层级严格更低。
  return hasRole(userStore.role, Role.MODERATOR) && ROLE_RANK[user.role] < ROLE_RANK[userStore.role]
}

async function load(nextPage = page.value) {
  loading.value = true
  error.value = ''
  try {
    const result = await listUsers({ page: nextPage, limit: pageSize })
    users.value = result.data
    total.value = result.total
    page.value = result.page
  } catch (err) {
    error.value = getErrorMessage(err, '加载用户列表失败')
  } finally {
    loading.value = false
  }
}

function openRoleModal(user: UserListItem) {
  roleTarget.value = user
  selectedRole.value = user.role
  password.value = ''
  roleModalOpen.value = true
}

function openDeleteModal(user: UserListItem) {
  deleteTarget.value = user
  password.value = ''
  deleteModalOpen.value = true
}

async function submitRoleChange() {
  const user = roleTarget.value
  if (!user || !selectedRole.value) return
  if (selectedRole.value === user.role) {
    message.info('角色没有变化')
    return
  }
  await runSensitiveAction(async (token) => {
    await updateUserRole(user.id, { role: selectedRole.value as Role }, token)
    const index = users.value.findIndex((item) => item.id === user.id)
    if (index >= 0) {
      const current = users.value[index]
      if (current) {
        users.value[index] = { ...current, role: selectedRole.value as Role }
      }
    }
    message.success(`已将 ${user.username} 调整为${ROLE_LABEL[selectedRole.value as Role]}`)
    roleModalOpen.value = false
    roleTarget.value = null
  })
}

async function submitDelete() {
  const user = deleteTarget.value
  if (!user) return
  await runSensitiveAction(async (token) => {
    await deleteUser(user.id, token)
    message.success(`已删除用户 ${user.username}`)
    deleteModalOpen.value = false
    deleteTarget.value = null
    await load()
  })
}

async function runSensitiveAction(action: (token: string) => Promise<void>) {
  if (!password.value.trim()) {
    message.warning('请输入当前管理员密码')
    return
  }
  busy.value = true
  try {
    const token = await verifyCurrentPassword(password.value)
    await action(token)
    password.value = ''
  } catch (err) {
    message.error(getErrorMessage(err, '操作失败'))
  } finally {
    busy.value = false
  }
}

function roleTone(role: Role) {
  if (role === Role.SUPER_ADMIN) return 'accent'
  if (role === Role.ADMIN) return 'accent'
  if (role === Role.MODERATOR) return 'warning'
  if (role === Role.GUEST) return 'neutral'
  return 'success'
}

onMounted(() => load())
</script>

<template>
  <div>
    <AppPageHeader title="用户管理" description="管理员可以调整下级角色或删除账号；超级管理员与自身账号受额外保护。">
      <template #meta>
        <p class="mt-2 text-xs text-muted">共 {{ total }} 位用户 · 角色变更与删除需要重新验证密码</p>
      </template>
    </AppPageHeader>

    <LoadingBlock v-if="loading" compact />

    <div v-else-if="error" class="surface px-6 py-12 text-center">
      <p class="text-sm text-ink">{{ error }}</p>
      <button type="button" class="btn btn-outline btn-sm mt-4" @click="load()">重试</button>
    </div>

    <EmptyState v-else-if="users.length === 0" title="没有用户" description="注册用户会出现在这里。" />

    <div v-else class="surface overflow-hidden">
      <div class="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.6fr)_100px_120px_130px] gap-3 border-b border-line bg-paper/60 px-4 py-2.5 text-[11px] font-medium uppercase tracking-wider text-muted md:grid">
        <span>用户</span>
        <span>邮箱</span>
        <span>角色</span>
        <span>注册时间</span>
        <span class="text-right">操作</span>
      </div>

      <div
        v-for="user in users"
        :key="user.id"
        class="grid gap-3 border-b border-line/70 px-4 py-3 last:border-b-0 md:grid-cols-[minmax(0,2fr)_minmax(0,1.6fr)_100px_120px_130px] md:items-center"
      >
        <div class="flex min-w-0 items-center gap-2.5">
          <UserAvatar :user-id="user.id" :name="user.username" :size="34" />
          <div class="min-w-0">
            <p class="truncate text-sm font-medium text-ink">
              {{ user.username }}
              <span v-if="user.id === userStore.userId" class="ml-1 text-[10px] text-muted">(你)</span>
            </p>
            <p class="truncate text-[11px] text-muted">
              {{ user.bio || '这个人很安静，没有留下简介。' }}
            </p>
          </div>
        </div>

        <p class="truncate text-xs text-ink-soft">{{ user.email || '未填写邮箱' }}</p>

        <div>
          <StatusBadge :label="ROLE_LABEL[user.role]" :tone="roleTone(user.role)" />
        </div>

        <p class="text-[11px] text-muted">{{ formatDate(user.createdAt) }}</p>

        <div class="flex items-center gap-1 md:justify-end">
          <button
            type="button"
            class="btn btn-ghost btn-sm h-7 px-2 text-[11px]"
            :disabled="!canManage(user)"
            @click="openRoleModal(user)"
          >
            <PhPencilSimple :size="12" />
            角色
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-sm h-7 px-2 text-[11px] text-danger hover:bg-danger-soft"
            :disabled="!canManage(user)"
            @click="openDeleteModal(user)"
          >
            <PhTrash :size="12" />
            删除
          </button>
        </div>
      </div>
    </div>

    <div v-if="total > pageSize" class="mt-5 flex justify-center">
      <n-pagination :page="page" :page-count="pageCount" :page-size="pageSize" @update:page="load" />
    </div>

    <n-modal v-model:show="roleModalOpen" preset="card" title="调整角色" class="w-[min(92vw,420px)]" :bordered="false">
      <div v-if="roleTarget">
        <p class="text-xs text-muted">
          {{ roleTarget.username }} · 当前{{ ROLE_LABEL[roleTarget.role] }}
        </p>
        <div class="mt-3 space-y-1.5">
          <label
            v-for="option in roleOptions"
            :key="option.value"
            class="flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 text-sm transition"
            :class="selectedRole === option.value ? 'border-accent bg-accent-soft/60 text-accent-ink' : 'border-line text-ink-soft hover:border-line-strong'"
          >
            <span>{{ option.label }}</span>
            <input v-model="selectedRole" type="radio" :value="option.value" class="accent-[#2f5d50]" />
          </label>
        </div>
        <label class="field-label mt-4 block" for="role-password">当前管理员密码</label>
        <n-input
          id="role-password"
          v-model:value="password"
          type="password"
          show-password-on="click"
          placeholder="用于签发 5 分钟再认证票据"
          class="mt-1"
          @keydown.enter="submitRoleChange"
        />
      </div>
      <template #footer>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn btn-ghost btn-sm" @click="roleModalOpen = false">取消</button>
          <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="submitRoleChange">
            <PhSpinnerGap v-if="busy" :size="13" class="animate-spin" />
            确认调整
          </button>
        </div>
      </template>
    </n-modal>

    <n-modal v-model:show="deleteModalOpen" preset="card" title="删除用户" class="w-[min(92vw,420px)]" :bordered="false">
      <div v-if="deleteTarget">
        <p class="text-sm text-ink">
          确认删除 <strong>{{ deleteTarget.username }}</strong>？这是软删除，账号将无法登录。
        </p>
        <p class="mt-1 text-xs text-muted">该操作需要当前管理员密码。</p>
        <label class="field-label mt-4 block" for="delete-password">当前管理员密码</label>
        <n-input
          id="delete-password"
          v-model:value="password"
          type="password"
          show-password-on="click"
          placeholder="输入密码"
          class="mt-1"
          @keydown.enter="submitDelete"
        />
      </div>
      <template #footer>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn btn-ghost btn-sm" @click="deleteModalOpen = false">取消</button>
          <button type="button" class="btn btn-danger btn-sm" :disabled="busy" @click="submitDelete">
            <PhSpinnerGap v-if="busy" :size="13" class="animate-spin" />
            确认删除
          </button>
        </div>
      </template>
    </n-modal>

    <div class="mt-6 flex items-start gap-2 rounded-lg border border-line bg-surface px-4 py-3 text-[11px] leading-5 text-muted">
      <PhUsers :size="15" class="mt-0.5 shrink-0 text-accent" />
      <p>管理员只能管理低于自己层级的账号；不能修改自己的角色，超级管理员不可被删除或降级。</p>
    </div>
  </div>
</template>
