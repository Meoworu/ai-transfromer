<template>
  <canvas ref="backgroundCanvas" class="signalGrid" aria-hidden="true" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";

const props = defineProps<{ intensity: "soft" | "normal" }>();
const backgroundCanvas = ref<HTMLCanvasElement>();
let resizeObserver: ResizeObserver | undefined;
let themeObserver: MutationObserver | undefined;

function draw() {
  const canvas = backgroundCanvas.value;
  const context = canvas?.getContext("2d");
  if (!canvas || !context) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  // ACT: 固定 CSS 像素点距，DPR 上限为 2，窗口和主题变化时才绘制。
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, width, height);

  const rootStyle = getComputedStyle(document.documentElement);
  const ink = rootStyle.getPropertyValue("--loomora-background-ink").trim() || "#b85c3b";
  const dark = document.documentElement.classList.contains("dark");
  const strength = props.intensity === "soft" ? 0.45 : 1;
  const step = 24;
  const rightCenterX = width * 0.76;
  const rightCenterY = height * 0.49;
  const leftCenterX = width * 0.16;
  const leftCenterY = height * 0.83;
  for (let x = step / 2; x < width; x += step) {
    for (let y = step / 2; y < height; y += step) {
      const rightDistance = Math.hypot((x - rightCenterX) / (width * 0.55), (y - rightCenterY) / (height * 0.68));
      const leftDistance = Math.hypot((x - leftCenterX) / (width * 0.36), (y - leftCenterY) / (height * 0.42));
      const signal = Math.max(0, 1 - rightDistance) * 0.8 + Math.max(0, 1 - leftDistance) * 0.35;
      const rhythm = Math.sin(x * 0.06 + y * 0.025) * 0.09;
      const opacity = (dark ? 0.1 : 0.16) * strength * Math.max(0, signal + rhythm);
      if (opacity < 0.008) continue;
      context.globalAlpha = opacity;
      context.fillStyle = ink;
      context.beginPath();
      context.arc(x, y, signal > 0.45 ? 1.15 : 0.85, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.globalAlpha = 1;
}

watch(() => props.intensity, draw);
onMounted(() => {
  resizeObserver = new ResizeObserver(draw);
  resizeObserver.observe(backgroundCanvas.value!);
  themeObserver = new MutationObserver(draw);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
  window.addEventListener("resize", draw);
  draw();
});
onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  themeObserver?.disconnect();
  window.removeEventListener("resize", draw);
});
</script>

<style lang="scss" scoped>
.signalGrid {
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
