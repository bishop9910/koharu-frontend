<script setup lang="ts">
import { PhAperture, PhImages, PhShieldCheck } from '@phosphor-icons/vue'

defineProps<{
  title: string
  subtitle: string
}>()
</script>

<template>
  <div class="grid min-h-screen bg-paper lg:grid-cols-[minmax(0,1fr)_minmax(0,540px)]">
    <aside class="relative hidden overflow-hidden bg-ink p-12 text-paper lg:flex lg:flex-col">
      <div class="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full border border-paper/10" />
      <div class="pointer-events-none absolute -bottom-32 -left-20 size-[28rem] rounded-full border border-paper/10" />
      <div class="pointer-events-none absolute right-16 top-1/3 size-40 rounded-full bg-accent/20 blur-2xl" />

      <RouterLink to="/" class="relative inline-flex items-center gap-2.5">
        <span class="grid size-9 place-items-center rounded-lg bg-paper/10 text-paper">
          <PhAperture :size="20" weight="duotone" />
        </span>
        <span class="text-lg font-semibold tracking-tight">Koharu</span>
      </RouterLink>

      <div class="relative mt-auto max-w-md">
        <p class="text-[11px] uppercase tracking-[0.22em] text-paper/45">Private photo archive</p>
        <h2 class="mt-3 text-3xl font-semibold leading-snug tracking-tight text-paper">
          把每一次快门，<br />整理成可以翻阅的档案。
        </h2>
        <p class="mt-4 text-sm leading-6 text-paper/55">
          上传、审核、归档与分享，都在同一个安静的空间里完成。
        </p>

        <ul class="mt-8 space-y-3 text-xs text-paper/60">
          <li class="flex items-center gap-2.5">
            <PhImages :size="15" class="text-paper/80" />
            图集归档，按主题整理图片
          </li>
          <li class="flex items-center gap-2.5">
            <PhShieldCheck :size="15" class="text-paper/80" />
            审核与举报闭环，保持内容干净
          </li>
          <li class="flex items-center gap-2.5">
            <PhAperture :size="15" class="text-paper/80" />
            原图下载与整包导出
          </li>
        </ul>
      </div>

      <p class="relative mt-10 text-[10px] tracking-wider text-paper/30">KOHARU · 私人摄影档案</p>
    </aside>

    <main class="flex items-center justify-center px-4 py-10 sm:px-8">
      <div class="w-full max-w-md">
        <RouterLink to="/" class="mb-7 inline-flex items-center gap-2 lg:hidden">
          <span class="grid size-8 place-items-center rounded-lg bg-ink text-paper">
            <PhAperture :size="18" weight="duotone" />
          </span>
          <span class="text-base font-semibold tracking-tight text-ink">Koharu</span>
        </RouterLink>

        <div class="surface p-6 sm:p-7">
          <h1 class="text-xl font-semibold tracking-tight text-ink">{{ title }}</h1>
          <p class="mt-1.5 text-xs leading-5 text-muted">{{ subtitle }}</p>

          <div class="mt-6">
            <slot />
          </div>
        </div>

        <div class="mt-5 text-center text-xs text-muted">
          <slot name="footer" />
        </div>
      </div>
    </main>
  </div>
</template>
