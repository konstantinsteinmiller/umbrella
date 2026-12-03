<script setup lang="ts">
/** A common coin as a small icon (the wallet counter): the same black and white coin picture renderer.ts drawCoin draws. */
import { prependBaseUrl } from '@/utils/function'
import { COMMON_COIN_SRC } from '@/umbrella/renderer'

withDefaults(defineProps<{ size?: number }>(), { size: 20 })
const src = prependBaseUrl(COMMON_COIN_SRC)
</script>

<template>
  <img class="coin-icon" :src="src" :width="size" :height="size" alt="" aria-hidden="true" draggable="false" />
</template>
