<template>
  <el-card class="projectLaunchCard" shadow="never" :bodyStyle="{ padding: '0', height: '100%' }">
    <button class="projectLaunch" type="button" :disabled="disabled || loading" :aria-busy="loading" title="选择空文件夹新建画布，或打开已有画布工作区" @click="emit('create')">
      <span class="launchIcon">
        <icon-loader-2 v-if="loading" class="isLoading" :size="24" aria-hidden="true" />
        <icon-plus v-else :size="24" aria-hidden="true" />
      </span>
      <span class="launchText">
        <span class="launchTitle">新建画布</span>
        <span class="launchDescription">或打开已有画布工作区</span>
      </span>
    </button>
  </el-card>
</template>

<script setup lang="ts">
defineProps<{ disabled: boolean; loading: boolean }>();
const emit = defineEmits<{ create: [] }>();
</script>

<style lang="scss" scoped>
.projectLaunchCard {
  position: relative;
  border-radius: 18px;
  border: 1px dashed color-mix(in srgb, var(--el-color-primary) 40%, var(--loomora-border));
  background: color-mix(in srgb, var(--el-color-primary) 5%, var(--loomora-surface-raised));
  box-shadow: none;
  transition: border-color 0.2s, background-color 0.2s;

  &:hover { border-color: var(--el-color-primary); background: color-mix(in srgb, var(--el-color-primary) 9%, var(--loomora-surface-raised)); }

  &:focus-within {
    border-color: var(--el-color-primary-light-5);
  }

  .projectLaunch {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 12px;
    width: 100%;
    height: 100%;
    min-height: 230px;
    padding: 24px;
    border: 0;
    border-radius: 18px;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;

    &:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: -2px; }
    &:disabled { cursor: wait; opacity: 0.6; }
    .launchIcon {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: var(--el-color-primary);
      color: var(--el-color-white);

      .isLoading { animation: launchSpin 1.5s linear infinite; }

      @media (prefers-reduced-motion: reduce) {
        .isLoading { animation: none; }
      }
    }

    .launchText {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: auto;

      .launchTitle { font-size: 1.125rem; font-weight: 600; line-height: 1.5; }
      .launchDescription { color: var(--el-text-color-regular); font-size: 13px; line-height: 1.6; }
    }
  }

  @media (prefers-reduced-motion: reduce) { transition: none; }
}
@keyframes launchSpin {
  to { transform: rotate(360deg); }
}
</style>
