<script setup lang="ts">
import { useRouter } from 'vue-router'
import { PhArrowLeft, PhHouse, PhMagnifyingGlass } from '@phosphor-icons/vue'

const router = useRouter()
</script>

<template>
  <div class="grid min-h-screen place-items-center bg-paper px-6 py-12">
    <div class="w-full max-w-md text-center">
      <div class="mx-auto grid size-14 place-items-center rounded-2xl border border-line bg-surface text-ink-soft">
        <PhMagnifyingGlass :size="26" weight="duotone" />
      </div>
      <p class="mt-6 text-[11px] uppercase tracking-[0.18em] text-muted">404 · Not Found</p>
      <h1 class="mt-2 text-2xl font-semibold tracking-tight text-ink">这页好像被收进暗房了</h1>
      <p class="mt-2 text-sm leading-6 text-muted">
        地址可能拼错，或者内容已经被删除。回图库看看别的作品吧。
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
