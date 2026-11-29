<script setup lang="ts">
/** The life counter's icon: a little carved totem, a winged head over a second face on a foot. */
withDefaults(defineProps<{ size?: number }>(), { size: 24 })
</script>

<template>
  <svg class="totem-icon" viewBox="0 0 32 32" :width="size" :height="size" aria-hidden="true">
    <g stroke="#2a1606" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">
      <!-- Wings behind the top head. -->
      <path d="M9 8 1 4.5l1.500 5L1.500 12l3 .800L5 15.500l4.500-2z" fill="#2fc4b2" />
      <path d="M23 8l8-3.500-1.500 5L30.500 12l-3 .800-.500 2.700-4.500-2z" fill="#2fc4b2" />
      <!-- The foot and the lower face. -->
      <rect x="8" y="27" width="16" height="4" rx="1.500" fill="#a8501f" />
      <rect x="9.500" y="17" width="13" height="10.500" rx="2" fill="#e8742c" />
      <!-- The top head and its crest. -->
      <path d="M11 4.500 13 1l3 2.500L19 1l2 3.500z" fill="#ef4a4a" />
      <rect x="7.500" y="4" width="17" height="14" rx="3.500" fill="#ffc43d" />
    </g>
    <!-- Faces: wide eyes, a beak, a toothy grin. -->
    <g fill="#fff" stroke="#2a1606" stroke-width="1">
      <circle cx="12.200" cy="9.500" r="2.500" />
      <circle cx="19.800" cy="9.500" r="2.500" />
      <rect x="12" y="23.200" width="8" height="2.600" rx=".800" />
    </g>
    <g fill="#2a1606">
      <circle cx="12.600" cy="9.900" r="1.200" />
      <circle cx="19.400" cy="9.900" r="1.200" />
      <circle cx="13" cy="20.200" r="1.100" />
      <circle cx="19" cy="20.200" r="1.100" />
      <path d="M15.600 23.200h.800v2.600h-.800z" />
    </g>
    <path d="M13.500 13.500h5L16 17z" fill="#e8742c" stroke="#2a1606" stroke-width="1" stroke-linejoin="round" />
  </svg>
</template>

<style scoped>
.totem-icon { display: block; flex: none; }
</style>
