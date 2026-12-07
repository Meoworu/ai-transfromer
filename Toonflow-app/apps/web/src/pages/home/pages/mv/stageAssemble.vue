<template>
  <section class="stage">
    <header class="stageHeader">
      <div>
        <h2>5. 合成MV</h2>
        <p class="stageHint">所有分镜将先自动静音并统一比例分辨率后按序拼接，若已上传歌曲则自动合入音轨。</p>
      </div>
      <div class="summaryBadges">
        <span>分镜就绪 {{ readyCount }} / {{ project.shots.length }}</span>
        <span>{{ project.aspectRatio }} · {{ project.resolution }}</span>
        <span>{{ project.audio ? `音轨：${project.audio.fileName}` : "静音成片模式" }}</span>
      </div>
    </header>

    <div v-if="project.shots.length" class="shotStrip" aria-label="分镜就绪概览">
      <div v-for="shot in project.shots" :key="shot.id" class="stripItem" :class="{ ready: shot.videoStatus === 'completed' && shot.videoPath }">
        <img v-if="shot.keyframePath" :src="mvMedia(project.id, shot.keyframePath)" :alt="shot.title" />
        <div v-else class="stripBlank"></div>
        <span class="stripIndex">#{{ String(shot.order).padStart(2, "0") }}</span>
      </div>
    </div>

    <div class="monitorFrame">
      <video v-if="project.assemble.videoPath" class="monitorVideo" controls :src="mvMedia(project.id, project.assemble.videoPath)" />
      <div v-else class="monitorPlaceholder">
        <icon-movie :size="40" aria-hidden="true" />
        <strong>{{ readyCount ? "分镜已就绪，点击下方「合成 MV」生成完整成片" : "请先在第 4 环节生成至少 1 个分镜视频" }}</strong>
      </div>
    </div>

    <div class="assembleBar">
      <div class="progressWrap">
        <el-progress :percentage="project.assemble.progress" :status="project.assemble.status === 'failed' ? 'exception' : project.assemble.status === 'completed' ? 'success' : undefined" />
        <p class="statusLine">
          {{ statusText[project.assemble.status] || project.assemble.status }}
          <span v-if="project.assemble.error" class="errorDetail">· {{ project.assemble.error }}</span>
        </p>
      </div>
      <div class="assembleActions">
        <el-button type="primary" :loading="assembling" :disabled="!readyCount" @click="assemble(false)">合成 MV</el-button>
        <el-button v-if="readyCount > 0 && readyCount < project.shots.length" type="warning" :loading="assembling" @click="assemble(true)">仅合成已就绪分镜</el-button>
        <el-button v-if="project.assemble.videoPath" tag="a" :href="mvMedia(project.id, project.assemble.videoPath, true)">
          <icon-download :size="16" aria-hidden="true" />
          <span>下载成片</span>
        </el-button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { ElMessage } from "element-plus";
import { IconDownload, IconMovie } from "@tabler/icons-vue";
import { mvMedia, mvPost, type MvProject } from "@/lib/mvApi";

const props = defineProps<{ project: MvProject }>();
const emit = defineEmits<{ refresh: [] }>();
const submitting = ref(false);
const statusText: Record<string, string> = { idle: "待合成", queued: "排队中…", running: "正在合成成片…", completed: "合成完成，可在线预览或下载", failed: "合成失败，请检查后重试" };

const readyCount = computed(() => props.project.shots.filter(shot => shot.videoStatus === "completed" && shot.videoPath).length);
const assembling = computed(() => submitting.value || props.project.assemble.status === "running" || props.project.assemble.status === "queued");

async function assemble(allowPartial: boolean) {
  submitting.value = true;
  try {
    await mvPost("assembleMv", { projectId: props.project.id, allowPartial });
    emit("refresh");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "合成失败");
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped lang="scss">
.stage {
  max-width: 960px;

  .stageHeader {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 12px;
    margin-bottom: 16px;

    h2 { margin: 0; font-size: 18px; }
    .stageHint { margin: 4px 0 0; font-size: 13px; color: var(--loomora-text-muted); }

    .summaryBadges {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;

      span {
        padding: 4px 10px;
        border: 1px solid var(--loomora-border);
        border-radius: 6px;
        background: var(--loomora-canvas);
        font-family: var(--loomora-font-mono);
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        color: var(--loomora-text-muted);
      }
    }
  }

  .shotStrip {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    padding: 10px;
    margin-bottom: 16px;
    border: 1px solid var(--loomora-border);
    border-radius: 12px;
    background: var(--loomora-canvas);

    .stripItem {
      position: relative;
      flex-shrink: 0;
      width: 96px;
      aspect-ratio: 16 / 9;
      border-radius: 6px;
      border: 1px solid var(--loomora-border);
      background: #08090b;
      overflow: hidden;
      opacity: 0.45;

      &.ready {
        opacity: 1;
        border-color: var(--el-color-success);
      }

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }

      .stripBlank {
        width: 100%;
        height: 100%;
      }

      .stripIndex {
        position: absolute;
        bottom: 4px;
        left: 4px;
        padding: 1px 5px;
        border-radius: 4px;
        background: rgb(13 14 17 / 80%);
        color: #f2f3f5;
        font-family: var(--loomora-font-mono);
        font-size: 10px;
        font-variant-numeric: tabular-nums;
      }
    }
  }

  .monitorFrame {
    aspect-ratio: 16 / 9;
    border: 1px solid var(--loomora-border);
    border-radius: 14px;
    background: #08090b;
    overflow: hidden;
    margin-bottom: 18px;

    .monitorVideo {
      width: 100%;
      height: 100%;
      display: block;
    }

    .monitorPlaceholder {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      height: 100%;
      padding: 20px;
      text-align: center;
      color: var(--loomora-text-subtle);

      strong {
        font-size: 14px;
        font-weight: 500;
      }
    }
  }

  .assembleBar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 16px;
    padding: 14px 16px;
    border: 1px solid var(--loomora-border);
    border-radius: 12px;
    background: var(--loomora-canvas);

    .progressWrap {
      flex: 1;
      min-width: 240px;

      .statusLine {
        margin: 6px 0 0;
        font-size: 12px;
        color: var(--loomora-text-muted);

        .errorDetail {
          color: var(--el-color-danger);
        }
      }
    }

    .assembleActions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;

      :deep(.el-button > span) {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
    }
  }
}
</style>
