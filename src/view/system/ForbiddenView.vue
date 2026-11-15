<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { PhArrowLeft, PhHouse, PhShieldCheck } from '@phosphor-icons/vue'

const route = useRoute()
const router = useRouter()

const from = typeof route.query.from === 'string' ? route.query.from : ''
</script>

<template>
  <div class="grid min-h-screen place-items-center bg-paper px-6 py-12">
    <div class="w-full max-w-md text-center">
      <div class="mx-auto grid size-14 place-items-center rounded-2xl border border-line bg-surface text-accent">
        <PhShieldCheck :size="26" weight="duotone" />
      </div>
      <p class="mt-6 text-[11px] uppercase tracking-[0.18em] text-muted">403 · Forbidden</p>
      <h1 class="mt-2 text-2xl font-semibold tracking-tight text-ink">这里需要更高的权限</h1>
      <p class="mt-2 text-sm leading-6 text-muted">
        当前账号无法访问这个页面。如果这是误判，请联系管理员确认你的角色。
      </p>
      <p v-if="from" class="mt-3 truncate rounded-lg border border-line bg-surface px-3 py-2 text-[11px] text-muted">
        受限地址：{{ from }}
      </p>

      <div class="mt-6 flex flex-wrap justify-center gap-2">
        <RouterLink :to="{ name: 'albums' }" class="btn btn-primary btn-sm">
          <PhHouse :size="15" />
          回到图库
        </RouterLink>
        <button type="button" class="btn btn-outline btn-sm" @click="router.back()">
          <PhArrowLeft :size="15" />
          返回上一页
        </button>
      </div>

      <img
        src="@/assets/phoebe.png"
        alt="菲比"
        class="mx-auto mt-10 h-32 w-auto object-contain opacity-80"
      />
    </div>
  </div>
</template>
