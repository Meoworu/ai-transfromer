<template><section class="workflow"><header><el-button @click="router.push('/mv')">返回项目</el-button><h1>{{ project?.songName || 'MV 工作流' }}</h1></header><el-alert v-if="staleStages.length" title="部分下游内容已过期，建议检查并重新生成。" type="warning" :closable="false" /><el-steps :active="activeStep" finishStatus="success" class="steps"><el-step v-for="(stage, index) in stages" :key="stage.id" :title="`${index + 1}. ${stage.label}`" :description="statusLabel(project?.stages?.[stage.id]?.status)" @click="setStage(index)" /></el-steps><div v-if="project" class="stagePanel"><stageLyrics v-if="activeStep === 0" :project="project" @refresh="load" @next="goNext" /><stageScript v-else-if="activeStep === 1" :project="project" :models="models" @refresh="load" @next="goNext" /><stageAssets v-else-if="activeStep === 2" :project="project" :models="models" @refresh="load" @next="goNext" /><stageVideo v-else-if="activeStep === 3" :project="project" :models="models" @refresh="load" @next="goNext" /><stageAssemble v-else :project="project" @refresh="load" /></div></section></template>
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue"; import { useRoute, useRouter } from "vue-router"; import { ElMessage } from "element-plus"; import { subscribeNodeModels } from "@toonflow/nodes-scaffold/nodeAi"; import { listMvModels, mvGet, type MvModelCatalog, type MvProject, type MvStageId } from "@/lib/mvApi";
import stageLyrics from "./stageLyrics.vue"; import stageScript from "./stageScript.vue"; import stageAssets from "./stageAssets.vue"; import stageVideo from "./stageVideo.vue"; import stageAssemble from "./stageAssemble.vue";
const route = useRoute(), router = useRouter(), project = ref<MvProject>(), activeStep = ref(0), initializedId = ref(""), timer = ref<ReturnType<typeof setInterval>>();
let unsubscribeModels: (() => void) | undefined;
const models = ref<MvModelCatalog>({ text: [], image: [], video: [] });
const stages: { id: MvStageId; label: string }[] = [{ id: "lyrics", label: "原始歌词" }, { id: "script", label: "MV剧本生成" }, { id: "assets", label: "资产提取生成" }, { id: "video", label: "视频制作" }, { id: "assemble", label: "合成MV" }];
const staleStages = computed(() => stages.filter(stage => project.value?.stages?.[stage.id]?.status === "stale"));
const isRunning = computed(() => !!project.value && (Object.values(project.value.stages).some(stage => stage.status === "running") || project.value.assets.some(item => ["running", "queued"].includes(item.status)) || project.value.shots.some(item => [item.keyframeStatus, item.videoStatus].some(status => ["running", "queued"].includes(status))) || ["running", "queued"].includes(project.value.assemble.status)));
function statusLabel(status?: string) { return ({ idle: "未开始", running: "进行中", completed: "已完成", failed: "失败", stale: "待更新" } as Record<string, string>)[status || "idle"]; }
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
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "项目加载失败"); }
}
function setStage(index: number) { activeStep.value = index; if (project.value) project.value.currentStage = stages[index]!.id; }
function goNext() { if (activeStep.value < stages.length - 1) setStage(activeStep.value + 1); }
function refreshTimer() { if (isRunning.value && !timer.value) timer.value = setInterval(() => void load(), 2000); if (!isRunning.value && timer.value) { clearInterval(timer.value); timer.value = undefined; } }
watch(isRunning, refreshTimer); watch(() => route.params.projectId, () => { initializedId.value = ""; void load(); }); onMounted(() => { void load(); void loadModels(); unsubscribeModels = subscribeNodeModels(() => { void loadModels(); }); }); onUnmounted(() => { if (timer.value) clearInterval(timer.value); unsubscribeModels?.(); });
</script>
<style scoped lang="scss">.workflow { padding: 24px; }.workflow header { display: flex; gap: 18px; align-items: center; }.steps { margin: 28px 0; cursor: pointer; }.stagePanel { border-top: 1px solid var(--el-border-color); padding-top: 20px; }</style>
