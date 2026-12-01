<template>
  <teleport to="body">
    <div v-if="visible" class="loadingPage" role="status" aria-live="polite">
      <div class="loadingContent">
        <span class="loadingMark" v-html="logoSvg" aria-hidden="true" />
        <p>正在打开画布</p>
      </div>
    </div>
  </teleport>
</template>

<script setup lang="ts">
import { watch } from "vue";
import logoSvg from "@toonflow/assets/loomora.svg?raw";

const props = defineProps<{ active: boolean }>();
const visible = defineModel<boolean>("visible", { default: false });

// 加载层的生命期只由项目与画布就绪状态决定，不等待 SVG 动画事件。
watch(() => props.active, active => { visible.value = active; }, { immediate: true, flush: "sync" });
</script>

<style lang="scss" scoped>
.loadingPage {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: grid;
  place-items: center;
  background: var(--loomora-surface);
  color: var(--loomora-text);

  &::before {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    background-image: radial-gradient(circle, var(--loomora-background-ink) 0.8px, transparent 1px);
    background-size: 24px 24px;
    opacity: 0.12;
    mask-image: radial-gradient(ellipse at center, #000, transparent 60%);
  }

  .loadingContent {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 20px;

    .loadingMark {
      display: block;
      width: 76px;
      height: 76px;
      line-height: 0;
      animation: markBreathe 1.8s ease-in-out 0.7s infinite;

      :deep(svg) { display: block; width: 100%; height: 100%; }
      :deep(path) {
        stroke-dasharray: 1;
        stroke-dashoffset: 1;
        animation: markDraw 0.55s cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
      }
      :deep(path:nth-child(2)) { animation-delay: 0.12s; }
      :deep(circle) { transform-origin: center; animation: markCenter 0.3s ease-out 0.5s both; }
    }

    p { margin: 0; color: var(--loomora-text-muted); font-size: 14px; letter-spacing: 0.04em; }
  }
}

@keyframes markDraw { to { stroke-dashoffset: 0; } }
@keyframes markCenter { from { opacity: 0; transform: scale(0.4); } to { opacity: 1; transform: scale(1); } }
@keyframes markBreathe { 0%, 100% { opacity: 1; } 50% { opacity: 0.65; } }

@media (prefers-reduced-motion: reduce) {
  .loadingPage .loadingContent .loadingMark {
    animation: none;
    :deep(path) { animation: none; stroke-dashoffset: 0; }
    :deep(circle) { animation: none; }
  }
}
</style>
