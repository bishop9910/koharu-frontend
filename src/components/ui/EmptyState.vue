<script setup lang="ts">
import phoebe from '@/assets/phoebe.png'

withDefaults(
  defineProps<{
    title: string
    description?: string
    compact?: boolean
  }>(),
  { description: '', compact: false }
)
</script>

<template>
  <div class="flex flex-col items-center justify-center text-center">
    <img
      :src="phoebe"
      alt=""
      :class="compact ? 'size-16' : 'size-[88px]'"
      class="object-contain opacity-90"
    />
    <p class="mt-4 text-[15px] font-medium text-ink">{{ title }}</p>
    <p v-if="description" class="mt-1.5 max-w-sm text-sm leading-6 text-muted">
      {{ description }}
    </p>
    <div v-if="$slots.default" class="mt-5 flex flex-wrap items-center justify-center gap-2">
      <slot />
    </div>
  </div>
</template>
