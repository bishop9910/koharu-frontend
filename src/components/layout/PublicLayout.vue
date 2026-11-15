<script setup lang="ts">
import AppHeader from '@/components/layout/AppHeader.vue'
import LibraryBanner from '@/components/ui/LibraryBanner.vue'

const year = new Date().getFullYear()
</script>

<template>
  <div class="flex min-h-screen flex-col bg-paper">
    <AppHeader />

    <main class="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <LibraryBanner />
      <RouterView />
    </main>

    <footer class="mt-10 border-t border-line/80">
      <div
        class="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-7 text-xs text-muted sm:px-6 lg:px-8"
      >
        <p>Koharu · 个人影像档案</p>
        <p>所有公开作品均经人工审核 · {{ year }}</p>
      </div>
    </footer>
  </div>
</template>
