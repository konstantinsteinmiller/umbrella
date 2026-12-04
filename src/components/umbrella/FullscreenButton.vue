<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useFullscreen } from '@/use/useFullscreen'

const { t } = useI18n()
const { available, active, toggle } = useFullscreen()
</script>

<template>
  <button
    v-if="available"
    class="hud-btn"
    :aria-label="t(active ? 'umbrella.fullscreenExit' : 'umbrella.fullscreenEnter')"
    :title="t(active ? 'umbrella.fullscreenExit' : 'umbrella.fullscreenEnter')"
    :aria-pressed="active"
    @click="toggle"
  >
    <svg class="fs-ico" viewBox="0 0 18 18" aria-hidden="true">
      <path v-if="!active" d="M2 7V2h5M11 2h5v5M16 11v5h-5M7 16H2v-5" />
      <path v-else d="M7 2v5H2M16 7h-5V2M11 16v-5h5M2 11h5v5" />
    </svg>
  </button>
</template>

<style scoped>
/* A block in the middle of the button, like the level-grid icon: inline it sat on the text baseline, off centre. */
.fs-ico {
  display: block;
  margin: auto;
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
