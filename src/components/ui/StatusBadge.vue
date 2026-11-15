<script setup lang="ts">
import { computed } from 'vue'

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger'

const props = withDefaults(
  defineProps<{
    label: string
    tone?: Tone
    dot?: boolean
  }>(),
  { tone: 'neutral', dot: false }
)

const toneClass = computed(() => {
  const map: Record<Tone, string> = {
    neutral: 'border-line bg-ink/[0.04] text-ink-soft',
    accent: 'border-accent/20 bg-accent-soft text-accent-ink',
    success: 'border-success/20 bg-success-soft text-success',
    warning: 'border-warning/20 bg-warning-soft text-warning',
    danger: 'border-danger/20 bg-danger-soft text-danger'
  }
  return map[props.tone]
})

const dotClass = computed(() => {
  const map: Record<Tone, string> = {
    neutral: 'bg-muted',
    accent: 'bg-accent',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger'
  }
  return map[props.tone]
})
</script>

<template>
  <span
    class="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium leading-none"
    :class="toneClass"
  >
    <span v-if="dot" class="size-1.5 rounded-full" :class="dotClass" />
    {{ label }}
  </span>
</template>
