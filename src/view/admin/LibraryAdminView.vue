<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMessage } from 'naive-ui'
import {
  PhArrowClockwise,
  PhArrowCounterClockwise,
  PhCopy,
  PhKey,
  PhLockSimple,
  PhLockSimpleOpen,
  PhShieldCheck,
  PhSpinnerGap,
  PhWarningCircle,
  PhWarningOctagon
} from '@phosphor-icons/vue'
import {
  changeLibraryPassword,
  forceChangeLibraryPassword,
  getLibraryStatus,
  recoverLibrary,
  resetLibrary,
  rotateRecoveryKey,
  unlockLibrary
} from '@/api/library'
import { Role } from '@/enums/role'
import { useLibraryStore } from '@/stores/library'
import { useUserStore } from '@/stores/user'
import { formatDateTime, getErrorMessage } from '@/utils/format'
import { verifyCurrentPassword } from '@/utils/reauth'
import AppPageHeader from '@/components/ui/AppPageHeader.vue'
import LoadingBlock from '@/components/ui/LoadingBlock.vue'
import StatusBadge from '@/components/ui/StatusBadge.vue'

const message = useMessage()
const libraryStore = useLibraryStore()
const userStore = useUserStore()

const loading = ref(true)
const error = ref('')
const oldPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const unlockPassword = ref('')
const changing = ref(false)
const unlocking = ref(false)
const rotationLoading = ref(false)

const status = computed(() => libraryStore.status)
const bootstrapped = computed(() => Boolean(status.value?.bootstrapped))
const unlocked = computed(() => Boolean(status.value?.unlocked))
const rotation = computed(() => status.value?.rotation)
const recoveryConfigured = computed(() => Boolean(status.value?.recoveryKeyConfigured))
const isSuperAdmin = computed(() => userStore.role === Role.SUPER_ADMIN)

/** 状态最近一次成功读取的时间，用于页脚提示数据新鲜度。 */
const loadedAt = ref('')
watch(status, (value) => {
  if (value) loadedAt.value = new Date().toISOString()
})

/* ---------- 恢复密钥轮换 ---------- */
const rotateModalOpen = ref(false)
const rotating = ref(false)
const rotatePassword = ref('')
const freshRecoveryKey = ref('')
const recoveryKeyPath = ref('')
const keySaved = ref(false)

/* ---------- 应急改密：锁定态用恢复密钥，已解锁时强制改密 ---------- */
const emergencyRecoveryKey = ref('')
const emergencyNewPassword = ref('')
const emergencyConfirmPassword = ref('')
const emergencyAdminPassword = ref('')
const emergencyBusy = ref(false)

/* ---------- 破坏性重置 ---------- */
const resetModalOpen = ref(false)
const resetting = ref(false)
const resetConfirmText = ref('')
const resetNewPassword = ref('')
const resetConfirmPassword = ref('')
const resetForce = ref(false)
const resetAdminPassword = ref('')

const canReset = computed(
  () =>
    resetConfirmText.value.trim() === 'RESET LIBRARY' &&
    resetNewPassword.value.length >= 8 &&
    resetNewPassword.value.length <= 128 &&
    resetNewPassword.value === resetConfirmPassword.value &&
    Boolean(resetAdminPassword.value) &&
    (!unlocked.value || resetForce.value)
)

let pollTimer: ReturnType<typeof setInterval> | null = null

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

/** 直接读状态接口：失败要能冒泡给页面，store.ensure 会静默吞掉错误。 */
async function syncStatus() {
  const next = await getLibraryStatus()
  libraryStore.setStatus(next)
  if (next.rotation.status === 'running') startPolling()
  else stopPolling()
}

/** 操作已经成功后的状态同步，失败不回滚也不打扰用户。 */
async function syncStatusQuiet() {
  try {
    await syncStatus()
  } catch {
    /* 操作本身已成功，状态刷新失败可以忽略 */
  }
}

function startPolling() {
  if (pollTimer) return
  pollTimer = setInterval(async () => {
    try {
      const next = await getLibraryStatus()
      libraryStore.setStatus(next)
      if (next.rotation.status !== 'running') stopPolling()
    } catch {
      /* 轮询失败保持静默，下一次再试 */
    }
  }, 2500)
}

async function loadStatus() {
  loading.value = true
  error.value = ''
  try {
    await syncStatus()
  } catch (err) {
    error.value = getErrorMessage(err, '读取图库状态失败')
  } finally {
    loading.value = false
  }
}

async function refreshRotation() {
  rotationLoading.value = true
  try {
    await syncStatus()
  } catch (err) {
    message.error(getErrorMessage(err, '刷新轮换状态失败'))
  } finally {
    rotationLoading.value = false
  }
}

async function submitChange() {
  if (!bootstrapped.value && newPassword.value.length < 8) {
    message.warning('图库密码至少 8 位')
    return
  }
  if (bootstrapped.value && !oldPassword.value) {
    message.warning('请输入原图库密码')
    return
  }
  if (newPassword.value.length < 8 || newPassword.value.length > 128) {
    message.warning('新密码长度需为 8-128 位')
    return
  }
  if (newPassword.value !== confirmPassword.value) {
    message.warning('两次输入的新密码不一致')
    return
  }
  if (bootstrapped.value && oldPassword.value === newPassword.value) {
    message.warning('新密码不能与原密码相同')
    return
  }

  changing.value = true
  try {
    const result = await changeLibraryPassword({
      oldPassword: bootstrapped.value ? oldPassword.value : '',
      newPassword: newPassword.value
    })
    message.success(
      result.rotationTotal > 0
        ? `密码已更新，正在后台轮换 ${result.rotationTotal} 张图片的密文`
        : '图库密码已更新'
    )
    oldPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    await syncStatusQuiet()
  } catch (err) {
    message.error(getErrorMessage(err, '更新图库密码失败'))
  } finally {
    changing.value = false
  }
}

async function submitUnlock() {
  if (!unlockPassword.value) {
    message.warning('请输入图库密码')
    return
  }
  unlocking.value = true
  try {
    const result = await unlockLibrary({ password: unlockPassword.value })
    libraryStore.setStatus(result)
    unlockPassword.value = ''
    message.success('图库已解锁，访客现在可以浏览缩略图')
  } catch (err) {
    message.error(getErrorMessage(err, '解锁失败，请检查密码'))
  } finally {
    unlocking.value = false
  }
}

function openRotate() {
  if (!unlocked.value) {
    message.warning('请先解锁图库，再生成恢复密钥')
    return
  }
  rotatePassword.value = ''
  freshRecoveryKey.value = ''
  recoveryKeyPath.value = ''
  keySaved.value = false
  rotateModalOpen.value = true
}

async function submitRotate() {
  if (!rotatePassword.value) {
    message.warning('请输入当前管理员密码')
    return
  }
  rotating.value = true
  try {
    const token = await verifyCurrentPassword(rotatePassword.value)
    const result = await rotateRecoveryKey(token)
    freshRecoveryKey.value = result.recoveryKey
    recoveryKeyPath.value = result.path
    rotatePassword.value = ''
    message.success(result.message || '恢复密钥已更新，旧恢复密钥立即失效')
    await syncStatusQuiet()
  } catch (err) {
    message.error(getErrorMessage(err, '生成恢复密钥失败'))
  } finally {
    rotating.value = false
  }
}

function finishRotate() {
  rotateModalOpen.value = false
  freshRecoveryKey.value = ''
  recoveryKeyPath.value = ''
  keySaved.value = false
}

async function copyRecoveryKey() {
  try {
    await navigator.clipboard.writeText(freshRecoveryKey.value)
    message.success('恢复密钥已复制')
  } catch {
    message.warning('复制失败，请手动选择文本复制')
  }
}

async function submitEmergency() {
  if (!unlocked.value && !recoveryConfigured.value) {
    message.warning('当前没有可用的恢复密钥，请改用重置图库')
    return
  }
  if (!unlocked.value && !emergencyRecoveryKey.value.trim()) {
    message.warning('请输入恢复密钥')
    return
  }
  if (emergencyNewPassword.value.length < 8 || emergencyNewPassword.value.length > 128) {
    message.warning('新图库密码长度需为 8-128 位')
    return
  }
  if (emergencyNewPassword.value !== emergencyConfirmPassword.value) {
    message.warning('两次输入的新密码不一致')
    return
  }
  if (!emergencyAdminPassword.value) {
    message.warning('请输入当前管理员密码')
    return
  }

  emergencyBusy.value = true
  try {
    const token = await verifyCurrentPassword(emergencyAdminPassword.value)
    if (unlocked.value) {
      const result = await forceChangeLibraryPassword({ newPassword: emergencyNewPassword.value }, token)
      message.success(result.message || '图库密码已强制更新，旧密码立即失效')
    } else {
      const result = await recoverLibrary(
        {
          recoveryKey: emergencyRecoveryKey.value.trim(),
          newPassword: emergencyNewPassword.value
        },
        token
      )
      message.success(result.message || '图库已通过恢复密钥解锁，密码已更新')
    }
    emergencyRecoveryKey.value = ''
    emergencyNewPassword.value = ''
    emergencyConfirmPassword.value = ''
    emergencyAdminPassword.value = ''
    await syncStatusQuiet()
  } catch (err) {
    message.error(getErrorMessage(err, unlocked.value ? '强制修改图库密码失败' : '用恢复密钥解锁失败'))
  } finally {
    emergencyBusy.value = false
  }
}

function openReset() {
  resetConfirmText.value = ''
  resetNewPassword.value = ''
  resetConfirmPassword.value = ''
  resetForce.value = false
  resetAdminPassword.value = ''
  resetModalOpen.value = true
}

async function submitReset() {
  if (!canReset.value) {
    message.warning('请完整填写确认字符串、新密码与管理员密码')
    return
  }

  resetting.value = true
  try {
    const token = await verifyCurrentPassword(resetAdminPassword.value)
    const result = await resetLibrary(
      {
        confirm: resetConfirmText.value.trim(),
        newPassword: resetNewPassword.value,
        force: unlocked.value ? true : undefined
      },
      token
    )
    message.success(
      result.resetImages
        ? '图库已重置：旧图片已标记为不可用，新恢复密钥已写入 adminInfo/library-recovery.key，请立即与 adminInfo 分开备份'
        : result.message || '图库已重置'
    )
    resetModalOpen.value = false
    await syncStatusQuiet()
  } catch (err) {
    message.error(getErrorMessage(err, '重置图库失败'))
  } finally {
    resetting.value = false
  }
}

onMounted(loadStatus)
onBeforeUnmount(stopPolling)
</script>

<template>
  <div>
    <AppPageHeader
      title="图库密钥"
      description="图库密码用于服务端加密缩略图与下载文件。锁定状态下公开图片流会返回 503。"
    >
      <template #actions>
        <button type="button" class="btn btn-outline btn-sm" :disabled="loading" @click="loadStatus">
          <PhArrowClockwise :size="14" />
          刷新状态
        </button>
      </template>
    </AppPageHeader>

    <LoadingBlock v-if="loading" compact />

    <div v-else-if="error" class="surface px-6 py-12 text-center">
      <p class="text-sm text-ink">{{ error }}</p>
      <button type="button" class="btn btn-outline btn-sm mt-4" @click="loadStatus">重试</button>
    </div>

    <template v-else>
      <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section class="surface p-5">
          <div class="flex items-center justify-between">
            <h3 class="flex items-center gap-2 text-sm font-semibold text-ink">
              <PhKey :size="16" class="text-accent" />
              当前状态
            </h3>
            <StatusBadge :label="unlocked ? '已解锁' : '锁定中'" :tone="unlocked ? 'success' : 'danger'" />
          </div>

          <dl class="mt-4 space-y-2.5 text-xs">
            <div class="flex items-center justify-between">
              <dt class="text-muted">是否已初始化</dt>
              <dd class="font-medium text-ink">{{ bootstrapped ? '已设置图库密码' : '尚未初始化' }}</dd>
            </div>
            <div class="flex items-center justify-between">
              <dt class="text-muted">活动密钥版本</dt>
              <dd class="font-medium tabular-nums text-ink">v{{ status?.activeVersion ?? 0 }}</dd>
            </div>
            <div class="flex items-center justify-between">
              <dt class="text-muted">恢复密钥</dt>
              <dd class="font-medium text-ink">
                {{ recoveryConfigured ? '已配置' : bootstrapped ? '未配置' : '初始化后生成' }}
              </dd>
            </div>
            <div class="flex items-center justify-between">
              <dt class="text-muted">旋转状态</dt>
              <dd class="font-medium text-ink">
                {{
                  rotation?.status === 'running'
                    ? '进行中'
                    : rotation?.status === 'failed'
                      ? '失败'
                      : '空闲'
                }}
              </dd>
            </div>
          </dl>

          <div v-if="bootstrapped && !recoveryConfigured" class="mt-3 rounded-lg border border-warning/25 bg-warning-soft/60 px-3 py-2 text-[11px] leading-5 text-warning">
            当前没有可用的恢复密钥。旧版本升级后先正常解锁一次会自动补建；{{
              isSuperAdmin ? '超级管理员也可以在下方立即生成。' : '如长期为空请联系超级管理员处理。'
            }}
          </div>

          <div v-if="rotation?.status === 'running'" class="mt-4 rounded-lg border border-warning/25 bg-warning-soft/60 p-3">
            <div class="flex items-center justify-between text-[11px] text-warning">
              <span class="flex items-center gap-1.5 font-medium">
                <PhSpinnerGap :size="13" class="animate-spin" />
                正在轮换密文
              </span>
              <button type="button" class="underline-offset-2 hover:underline" :disabled="rotationLoading" @click="refreshRotation">
                刷新
              </button>
            </div>
            <p class="mt-1 text-[11px] text-warning/80">{{ rotation.done }} / {{ rotation.total }} 张</p>
            <n-progress
              class="mt-2"
              type="line"
              :percentage="rotation.total ? Math.round((rotation.done / rotation.total) * 100) : 0"
              :show-indicator="false"
              :height="5"
            />
          </div>

          <div v-if="rotation?.status === 'failed' && rotation.error" class="mt-3 flex gap-2 rounded-lg border border-danger/25 bg-danger-soft/50 p-3 text-[11px] text-danger">
            <PhWarningCircle :size="15" class="mt-0.5 shrink-0" />
            <p>{{ rotation.error }}</p>
          </div>

          <div class="mt-4 rounded-lg bg-paper px-3 py-2.5 text-[11px] leading-5 text-muted">
            <p class="flex items-center gap-1.5 font-medium text-ink-soft">
              <PhLockSimple v-if="!unlocked" :size="13" />
              <PhLockSimpleOpen v-else :size="13" />
              {{ unlocked ? '访客可以正常浏览与下载图片。' : '访客无法加载缩略图、上传或下载，需先解锁。' }}
            </p>
          </div>
        </section>

        <section class="space-y-4">
          <div v-if="!unlocked" class="surface p-5">
            <h3 class="text-sm font-semibold text-ink">解锁图库</h3>
            <p class="mt-1 text-xs leading-5 text-muted">解锁状态在服务端保持，重启后可能需要重新解锁。</p>
            <label class="field-label mt-3 block" for="unlock-password">图库密码</label>
            <n-input
              id="unlock-password"
              v-model:value="unlockPassword"
              type="password"
              show-password-on="click"
              placeholder="输入图库密码"
              class="mt-1"
              @keydown.enter="submitUnlock"
            />
            <button type="button" class="btn btn-accent btn-sm mt-3" :disabled="unlocking" @click="submitUnlock">
              <PhSpinnerGap v-if="unlocking" :size="13" class="animate-spin" />
              <PhLockSimpleOpen v-else :size="13" />
              解锁
            </button>
          </div>

          <div class="surface p-5">
            <h3 class="text-sm font-semibold text-ink">
              {{ bootstrapped ? '更换图库密码' : '初始化图库密码' }}
            </h3>
            <p class="mt-1 text-xs leading-5 text-muted">
              {{
                bootstrapped
                  ? '更换后旧密文会在后台逐步轮换，期间不要重复提交。'
                  : '首次设置会创建活动密钥；请妥善保存，忘记后需要管理员重新初始化。'
              }}
            </p>

            <div class="mt-3 space-y-2.5">
              <div v-if="bootstrapped">
                <label class="field-label" for="old-library-password">原密码</label>
                <n-input
                  id="old-library-password"
                  v-model:value="oldPassword"
                  type="password"
                  show-password-on="click"
                  placeholder="当前图库密码"
                  class="mt-1"
                />
              </div>
              <div>
                <label class="field-label" for="new-library-password">新密码</label>
                <n-input
                  id="new-library-password"
                  v-model:value="newPassword"
                  type="password"
                  show-password-on="click"
                  placeholder="8-128 位"
                  class="mt-1"
                />
              </div>
              <div>
                <label class="field-label" for="confirm-library-password">确认新密码</label>
                <n-input
                  id="confirm-library-password"
                  v-model:value="confirmPassword"
                  type="password"
                  show-password-on="click"
                  placeholder="再输入一次"
                  class="mt-1"
                  @keydown.enter="submitChange"
                />
              </div>
            </div>

            <button type="button" class="btn btn-primary btn-sm mt-3" :disabled="changing" @click="submitChange">
              <PhSpinnerGap v-if="changing" :size="13" class="animate-spin" />
              {{ bootstrapped ? '更新密码' : '初始化' }}
            </button>
          </div>
        </section>
      </div>

      <section v-if="isSuperAdmin && bootstrapped" class="mt-6">
        <div class="mb-3">
          <h2 class="text-sm font-semibold text-ink">恢复与重置</h2>
          <p class="mt-1 text-xs leading-5 text-muted">
            以下操作仅超级管理员可用，且需要再次验证管理员密码；恢复与强制改密都不会重新加密图片文件。
          </p>
        </div>

        <div class="grid gap-4 lg:grid-cols-2">
          <div class="surface p-5">
            <div class="flex items-start justify-between gap-3">
              <h3 class="flex items-center gap-2 text-sm font-semibold text-ink">
                <PhKey :size="16" class="text-accent" />
                恢复密钥
              </h3>
              <StatusBadge
                :label="recoveryConfigured ? '已配置' : '未配置'"
                :tone="recoveryConfigured ? 'success' : 'warning'"
              />
            </div>
            <p class="mt-1 text-xs leading-5 text-muted">
              恢复密钥用独立 KEK 再包一份数据密钥，是忘记图库密码时唯一的非破坏性后路。明文保存在
              <code class="rounded bg-paper px-1 py-0.5 font-mono text-[11px] text-ink-soft">adminInfo/library-recovery.key</code>。
            </p>
            <ul class="mt-3 space-y-1.5 rounded-lg bg-paper px-3 py-2.5 text-[11px] leading-5 text-muted">
              <li>恢复密钥必须与 adminInfo 目录分开异地备份，只备份该目录在换库时仍可能对不上。</li>
              <li>轮换后旧恢复密钥立即失效，新密钥只在生成后显示一次。</li>
              <li v-if="!unlocked">当前图库处于锁定状态，解锁后才能生成或轮换。</li>
            </ul>
            <button type="button" class="btn btn-outline btn-sm mt-3" :disabled="!unlocked" @click="openRotate">
              <PhArrowCounterClockwise :size="13" />
              {{ recoveryConfigured ? '轮换恢复密钥' : '生成恢复密钥' }}
            </button>
          </div>

          <div class="surface p-5">
            <div class="flex items-start justify-between gap-3">
              <h3 class="flex items-center gap-2 text-sm font-semibold text-ink">
                <PhShieldCheck :size="16" class="text-accent" />
                {{ unlocked ? '忘记原密码' : '用恢复密钥解锁' }}
              </h3>
              <StatusBadge
                :label="unlocked ? '可强制改密' : '锁定中'"
                :tone="unlocked ? 'success' : 'danger'"
              />
            </div>
            <p class="mt-1 text-xs leading-5 text-muted">
              {{
                unlocked
                  ? '图库已解锁，服务端内存中持有数据密钥：直接设置新密码即可，旧密码立即失效，图片不会重新加密。'
                  : '用 adminInfo/library-recovery.key 中的恢复密钥解包数据密钥并换上新密码，图片不会重新加密；成功后图库立即解锁。'
              }}
            </p>

            <div class="mt-3 space-y-2.5">
              <div v-if="!unlocked">
                <label class="field-label" for="emergency-recovery-key">恢复密钥</label>
                <n-input
                  id="emergency-recovery-key"
                  v-model:value="emergencyRecoveryKey"
                  type="textarea"
                  placeholder="粘贴 library-recovery.key 的完整内容"
                  :autosize="{ minRows: 2, maxRows: 3 }"
                  class="mt-1"
                />
              </div>
              <div>
                <label class="field-label" for="emergency-new-password">新图库密码</label>
                <n-input
                  id="emergency-new-password"
                  v-model:value="emergencyNewPassword"
                  type="password"
                  show-password-on="click"
                  placeholder="8-128 位"
                  class="mt-1"
                />
              </div>
              <div>
                <label class="field-label" for="emergency-confirm-password">确认新密码</label>
                <n-input
                  id="emergency-confirm-password"
                  v-model:value="emergencyConfirmPassword"
                  type="password"
                  show-password-on="click"
                  placeholder="再输入一次"
                  class="mt-1"
                />
              </div>
              <div>
                <label class="field-label" for="emergency-admin-password">当前管理员密码</label>
                <n-input
                  id="emergency-admin-password"
                  v-model:value="emergencyAdminPassword"
                  type="password"
                  show-password-on="click"
                  placeholder="用于签发 5 分钟再认证票据"
                  class="mt-1"
                  @keydown.enter="submitEmergency"
                />
              </div>
            </div>

            <div
              v-if="!unlocked && !recoveryConfigured"
              class="mt-3 flex items-start gap-2 rounded-lg border border-warning/25 bg-warning-soft/60 px-3 py-2 text-[11px] leading-5 text-warning"
            >
              <PhWarningCircle :size="14" class="mt-0.5 shrink-0" />
              <p>当前没有可用的恢复密钥，无法用它解锁；请使用下方的破坏性重置。</p>
            </div>

            <button
              type="button"
              class="btn btn-accent btn-sm mt-3"
              :disabled="emergencyBusy || (!unlocked && !recoveryConfigured)"
              @click="submitEmergency"
            >
              <PhSpinnerGap v-if="emergencyBusy" :size="13" class="animate-spin" />
              <PhLockSimpleOpen v-else-if="!unlocked" :size="13" />
              <PhShieldCheck v-else :size="13" />
              {{ unlocked ? '强制更新密码' : '用恢复密钥解锁' }}
            </button>
          </div>
        </div>

        <div class="surface mt-4 border-danger/30 p-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0">
              <h3 class="flex items-center gap-2 text-sm font-semibold text-danger">
                <PhWarningOctagon :size="16" />
                重置图库
              </h3>
              <p class="mt-1 max-w-2xl text-xs leading-5 text-muted">
                删除旧密钥材料并生成全新图库密码：全部图片会被标记为不通过、缩略图路径清空，磁盘上的密文文件保留但永远无法解密。只有在密码与恢复密钥都确认丢失时才使用。
              </p>
            </div>
            <button type="button" class="btn btn-danger btn-sm" @click="openReset">
              <PhWarningOctagon :size="13" />
              重置图库
            </button>
          </div>
        </div>
      </section>

      <div
        v-else-if="!isSuperAdmin && bootstrapped"
        class="mt-4 flex items-start gap-2 rounded-lg border border-line bg-surface px-4 py-3 text-[11px] leading-5 text-muted"
      >
        <PhShieldCheck :size="15" class="mt-0.5 shrink-0 text-accent" />
        <p>
          恢复密钥轮换、非破坏恢复与图库重置需要超级管理员操作；当前账号可以在知道原密码时更换图库密码，或直接解锁图库。
        </p>
      </div>
    </template>

    <p v-if="status && loadedAt" class="mt-4 text-[11px] text-muted">
      状态读取于 {{ formatDateTime(loadedAt) }}。密钥轮换由服务端后台执行，离开页面不会中断。
    </p>

    <n-modal
      v-model:show="rotateModalOpen"
      preset="card"
      :title="freshRecoveryKey ? '新的恢复密钥' : '轮换恢复密钥'"
      class="w-[min(94vw,480px)]"
      :bordered="false"
      :mask-closable="false"
      :closable="!freshRecoveryKey"
      :close-on-esc="false"
    >
      <div v-if="!freshRecoveryKey">
        <p class="text-xs leading-5 text-muted">
          新恢复密钥只在生成后显示一次，同时写入
          <code class="rounded bg-paper px-1 py-0.5 font-mono text-[11px] text-ink-soft">adminInfo/library-recovery.key</code>；旧恢复密钥立即失效。
        </p>
        <label class="field-label mt-4 block" for="rotate-admin-password">当前管理员密码</label>
        <n-input
          id="rotate-admin-password"
          v-model:value="rotatePassword"
          type="password"
          show-password-on="click"
          placeholder="用于签发 5 分钟再认证票据"
          class="mt-1"
          @keydown.enter="submitRotate"
        />
      </div>
      <div v-else>
        <p class="text-xs leading-5 text-muted">
          请立即把下面的恢复密钥保存到与 adminInfo 分离的安全位置，关闭弹窗后无法再次查看。
        </p>
        <div class="mt-3 flex items-start gap-2 rounded-lg border border-line bg-paper p-3">
          <code class="min-w-0 flex-1 break-all font-mono text-[11px] leading-5 text-ink">{{ freshRecoveryKey }}</code>
          <button type="button" class="icon-btn shrink-0" aria-label="复制恢复密钥" @click="copyRecoveryKey">
            <PhCopy :size="15" />
          </button>
        </div>
        <p v-if="recoveryKeyPath" class="mt-2 break-all text-[11px] leading-5 text-muted">
          已写入：{{ recoveryKeyPath }}
        </p>
        <n-checkbox v-model:checked="keySaved" class="mt-3">
          我已把恢复密钥保存到安全位置
        </n-checkbox>
      </div>
      <template #footer>
        <div class="flex justify-end gap-2">
          <template v-if="!freshRecoveryKey">
            <button type="button" class="btn btn-ghost btn-sm" @click="rotateModalOpen = false">取消</button>
            <button type="button" class="btn btn-primary btn-sm" :disabled="rotating" @click="submitRotate">
              <PhSpinnerGap v-if="rotating" :size="13" class="animate-spin" />
              生成恢复密钥
            </button>
          </template>
          <button v-else type="button" class="btn btn-primary btn-sm" :disabled="!keySaved" @click="finishRotate">
            完成
          </button>
        </div>
      </template>
    </n-modal>

    <n-modal
      v-model:show="resetModalOpen"
      preset="card"
      title="重置图库"
      class="w-[min(94vw,480px)]"
      :bordered="false"
      :mask-closable="false"
    >
      <div class="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft/45 px-3 py-2.5 text-[11px] leading-5 text-danger">
        <PhWarningCircle :size="15" class="mt-0.5 shrink-0" />
        <p>此操作不可撤销：旧密钥材料会被删除，全部图片标记为不通过并清空缩略图；旧密文文件保留但永远解不开。</p>
      </div>

      <div class="mt-3 space-y-2.5">
        <div>
          <label class="field-label" for="reset-confirm-text">确认字符串</label>
          <n-input
            id="reset-confirm-text"
            v-model:value="resetConfirmText"
            placeholder="输入 RESET LIBRARY"
            class="mt-1"
          />
        </div>
        <div>
          <label class="field-label" for="reset-new-password">新的图库密码</label>
          <n-input
            id="reset-new-password"
            v-model:value="resetNewPassword"
            type="password"
            show-password-on="click"
            placeholder="8-128 位"
            class="mt-1"
          />
        </div>
        <div>
          <label class="field-label" for="reset-confirm-password">确认新密码</label>
          <n-input
            id="reset-confirm-password"
            v-model:value="resetConfirmPassword"
            type="password"
            show-password-on="click"
            placeholder="再输入一次"
            class="mt-1"
          />
        </div>
        <n-checkbox v-if="unlocked" v-model:checked="resetForce">
          图库当前已解锁，我确认接受旧图片永久不可解密（force）
        </n-checkbox>
        <div>
          <label class="field-label" for="reset-admin-password">当前管理员密码</label>
          <n-input
            id="reset-admin-password"
            v-model:value="resetAdminPassword"
            type="password"
            show-password-on="click"
            placeholder="用于签发 5 分钟再认证票据"
            class="mt-1"
            @keydown.enter="submitReset"
          />
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2">
          <button type="button" class="btn btn-ghost btn-sm" @click="resetModalOpen = false">取消</button>
          <button type="button" class="btn btn-danger btn-sm" :disabled="resetting || !canReset" @click="submitReset">
            <PhSpinnerGap v-if="resetting" :size="13" class="animate-spin" />
            确认重置
          </button>
        </div>
      </template>
    </n-modal>
  </div>
</template>
