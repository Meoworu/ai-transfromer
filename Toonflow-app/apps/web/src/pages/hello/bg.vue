<template>
  <div class="bgArt" aria-hidden="true">
    <signalGrid class="backgroundCanvas" intensity="normal" />
  </div>
</template>

<script setup lang="ts">
import signalGrid from "@/pages/home/bg.vue";
</script>

<style lang="scss" scoped>
.bgArt {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;

  .backgroundCanvas { width: 100%; height: 100%; }
}
</style>
