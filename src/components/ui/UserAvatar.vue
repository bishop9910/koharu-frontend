<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { avatarImageUrl, withAccessToken } from '@/utils/media'

const props = withDefaults(
  defineProps<{
    userId?: string | null
    name?: string | null
    size?: number
    pending?: boolean
    version?: string | number
    ring?: boolean
  }>(),
  { userId: '', name: '', size: 36, pending: false, version: undefined, ring: false }
)

const failed = ref(false)
const src = computed(() => {
  if (!props.userId) return ''
  const url = avatarImageUrl(props.userId, props.pending, props.version)
  return withAccessToken(url)
})
const initial = computed(() => (props.name ?? '').slice(0, 1).toUpperCase() || '?')

watch(
  () => [props.userId, props.pending, props.version],
  () => {
    failed.value = false
  }
)
</script>

<template>
  <span
    class="relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-accent-soft text-accent-ink"
    :class="ring ? 'ring-2 ring-surface' : ''"
    :style="{ width: `${size}px`, height: `${size}px` }"
  >
    <img
      v-if="src && !failed"
      :src="src"
      :alt="name ? `${name} 的头像` : '头像'"
      class="size-full object-cover"
      loading="lazy"
      @error="failed = true"
    />
    <span v-else class="font-medium" :style="{ fontSize: `${Math.max(11, size * 0.36)}px` }">
      {{ initial }}
    </span>
  </span>
</template>
