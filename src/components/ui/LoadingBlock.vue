<script setup lang="ts">
withDefaults(
  defineProps<{
    label?: string
    compact?: boolean
  }>(),
  { label: '加载中…', compact: false }
)
</script>

<template>
  <div
    class="flex w-full flex-col items-center justify-center gap-3"
    :class="compact ? 'py-8' : 'py-20'"
  >
    <n-spin :size="compact ? 20 : 28" />
    <p class="text-xs text-muted">{{ label }}</p>
  </div>
</template>
