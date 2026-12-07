<template>
  <section class="workflow">
    <header class="workflowHeader">
      <div class="headerLeft">
        <el-button class="backButton" @click="router.push('/mv')">
          <icon-arrow-left :size="16" aria-hidden="true" />
          <span>返回项目</span>
        </el-button>
        <div class="titleBlock">
          <h1>{{ project?.songName || "MV 工作流" }}</h1>
          <div v-if="project" class="specPills">
            <span>{{ project.style }}</span>
            <span>{{ project.aspectRatio }}</span>
            <span>{{ project.resolution }}</span>
            <span>{{ project.durationSeconds }}s</span>
          </div>
        </div>
      </div>
    </header>

    <el-alert v-if="staleStages.length" class="staleAlert" title="上游内容已修改，标记为「待更新」的阶段建议检查后按需重新生成。" type="warning" :closable="false" showIcon />

    <nav class="stepTrack" aria-label="MV 制作阶段">
      <button
        v-for="(stage, index) in stages"
        :key="stage.id"
        type="button"
        class="stepNode"
        :class="[
          { active: activeStep === index },
          `status-${project?.stages?.[stage.id]?.status || 'idle'}`,
        ]"
        :aria-current="activeStep === index ? 'step' : undefined"
        @click="setStage(index)">
        <span class="stepIndex">{{ String(index + 1).padStart(2, "0") }}</span>
        <span class="stepMeta">
          <span class="stepTitle">{{ stage.label }}</span>
          <span class="stepStatus">{{ statusLabel(project?.stages?.[stage.id]?.status) }}</span>
        </span>
      </button>
    </nav>

    <div v-if="project" class="stagePanel">
      <stageLyrics v-if="activeStep === 0" :project="project" @refresh="load" @next="goNext" />
      <stageScript v-else-if="activeStep === 1" :project="project" :models="models" @refresh="load" @next="goNext" />
      <stageAssets v-else-if="activeStep === 2" :project="project" :models="models" @refresh="load" @next="goNext" />
      <stageVideo v-else-if="activeStep === 3" :project="project" :models="models" @refresh="load" @next="goNext" />
      <stageAssemble v-else :project="project" @refresh="load" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import { IconArrowLeft } from "@tabler/icons-vue";
import { subscribeNodeModels } from "@toonflow/nodes-scaffold/nodeAi";
import { listMvModels, mvGet, type MvModelCatalog, type MvProject, type MvStageId } from "@/lib/mvApi";
import stageLyrics from "./stageLyrics.vue";
import stageScript from "./stageScript.vue";
import stageAssets from "./stageAssets.vue";
import stageVideo from "./stageVideo.vue";
import stageAssemble from "./stageAssemble.vue";

const route = useRoute();
const router = useRouter();
const project = ref<MvProject>();
const activeStep = ref(0);
const initializedId = ref("");
const timer = ref<ReturnType<typeof setInterval>>();
let unsubscribeModels: (() => void) | undefined;
const models = ref<MvModelCatalog>({ text: [], image: [], video: [] });

const stages: { id: MvStageId; label: string }[] = [
  { id: "lyrics", label: "原始歌词" },
  { id: "script", label: "MV剧本生成" },
  { id: "assets", label: "资产提取生成" },
  { id: "video", label: "视频制作" },
  { id: "assemble", label: "合成MV" },
];

const staleStages = computed(() => stages.filter(stage => project.value?.stages?.[stage.id]?.status === "stale"));
const isRunning = computed(() => !!project.value && (
  Object.values(project.value.stages).some(stage => stage.status === "running")
  || project.value.assets.some(item => ["running", "queued"].includes(item.status))
  || project.value.shots.some(item => [item.keyframeStatus, item.videoStatus].some(status => ["running", "queued"].includes(status)))
  || ["running", "queued"].includes(project.value.assemble.status)
));

function statusLabel(status?: string) {
  return ({ idle: "未开始", running: "进行中", completed: "已完成", failed: "需重试", stale: "待更新" } as Record<string, string>)[status || "idle"];
}

async function loadModels() {
  try { models.value = await listMvModels(); } catch { /* keep previous catalog */ }
}

async function load() {
  try {
    const result = await mvGet<{ project: MvProject }>(`get?projectId=${encodeURIComponent(String(route.params.projectId))}`);
    project.value = result.project;
    if (initializedId.value !== result.project.id) {
      initializedId.value = result.project.id;
      const index = stages.findIndex(stage => stage.id === result.project.currentStage);
      activeStep.value = index >= 0 ? index : 0;
    }
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "项目加载失败");
  }
}

function setStage(index: number) {
  activeStep.value = index;
  if (project.value) project.value.currentStage = stages[index]!.id;
}

function goNext() {
  if (activeStep.value < stages.length - 1) setStage(activeStep.value + 1);
}

function refreshTimer() {
  if (isRunning.value && !timer.value) timer.value = setInterval(() => void load(), 2000);
  if (!isRunning.value && timer.value) { clearInterval(timer.value); timer.value = undefined; }
}

watch(isRunning, refreshTimer);
watch(() => route.params.projectId, () => { initializedId.value = ""; void load(); });
onMounted(() => {
  void load();
  void loadModels();
  unsubscribeModels = subscribeNodeModels(() => { void loadModels(); });
});
onUnmounted(() => {
  if (timer.value) clearInterval(timer.value);
  unsubscribeModels?.();
});
</script>

<style scoped lang="scss">
.workflow {
  max-width: 1280px;
  margin: 0 auto;

  .workflowHeader {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 16px;
    margin-bottom: 18px;

    .headerLeft {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 14px;
      min-width: 0;
    }

    .backButton {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .titleBlock {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      min-width: 0;

      h1 {
        margin: 0;
        font-size: 22px;
        font-weight: 600;
        line-height: 1.3;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 480px;
      }

      .specPills {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;

        span {
          padding: 3px 9px;
          border: 1px solid var(--loomora-border);
          border-radius: 6px;
          background: var(--loomora-surface-raised);
          color: var(--loomora-text-muted);
          font-family: var(--loomora-font-mono);
          font-size: 12px;
          font-variant-numeric: tabular-nums;
        }
      }
    }
  }

  .staleAlert {
    margin-bottom: 16px;
  }

  .stepTrack {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 22px;

    .stepNode {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px 14px;
      border: 1px solid var(--loomora-border);
      border-radius: 12px;
      background: var(--loomora-surface-raised);
      color: var(--loomora-text);
      font: inherit;
      text-align: start;
      cursor: pointer;
      transition: border-color 0.16s, background-color 0.16s;

      &:hover {
        background: var(--loomora-surface-hover);
        border-color: var(--loomora-border-strong);
      }

      &.active {
        background: var(--loomora-ember-muted);
        border-color: var(--el-color-primary);
      }

      .stepIndex {
        display: grid;
        place-items: center;
        flex-shrink: 0;
        width: 28px;
        height: 28px;
        border-radius: 8px;
        background: var(--loomora-canvas);
        color: var(--loomora-text-muted);
        font-family: var(--loomora-font-mono);
        font-size: 12px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }

      &.active .stepIndex {
        background: var(--el-color-primary);
        color: #f2f3f5;
      }

      .stepMeta {
        display: flex;
        flex-direction: column;
        min-width: 0;
        gap: 2px;

        .stepTitle {
          font-size: 13px;
          font-weight: 600;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .stepStatus {
          font-size: 11px;
          color: var(--loomora-text-muted);
        }
      }

      &.status-completed .stepStatus { color: var(--el-color-success); }
      &.status-running .stepStatus { color: var(--el-color-primary); }
      &.status-stale .stepStatus { color: var(--el-color-warning); }
      &.status-failed .stepStatus { color: var(--el-color-danger); }
    }
  }

  .stagePanel {
    padding: 24px;
    border: 1px solid var(--loomora-border);
    border-radius: 16px;
    background: var(--loomora-surface-raised);
  }

  @media (max-width: 1024px) {
    .stepTrack {
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    }
  }

  @media (max-width: 768px) {
    .stagePanel {
      padding: 16px;
    }
  }
}
</style>
