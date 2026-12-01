<template>
  <availableModels kind="language" :visible="visible" />
</template>

<script setup lang="ts">
import availableModels from "../../availableModels.vue";

withDefaults(defineProps<{ visible?: boolean }>(), { visible: true });
</script>
