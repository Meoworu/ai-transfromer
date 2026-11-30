<template>
  <span class="modelLabel">
    <span class="labelText">{{ label }}</span>
  </span>
</template>

<script setup lang="ts">
defineProps<{ label: string; providerId?: string; modelId?: string }>();
</script>

<style scoped lang="scss">
.modelLabel {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  vertical-align: middle;

  .labelText {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
</style>
