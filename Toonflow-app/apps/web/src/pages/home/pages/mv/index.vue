<template>
  <section class="mvPage">
    <header class="pageHeader"><div><h1>MV制作</h1><p>从歌词到成片，分阶段完成你的 MV。</p></div><el-button type="primary" @click="dialogRef?.open()">新建项目</el-button></header>
    <div v-if="!projects.length" class="emptyState"><h2>开始制作你的 MV</h2><el-button type="primary" @click="dialogRef?.open()">新建项目</el-button></div>
    <div v-else class="projectGrid"><article v-for="project in projects" :key="project.id" class="projectCard" @click="router.push(`/mv/${project.id}`)"><div class="cover">♫</div><h3>{{ project.songName }}</h3><p>{{ project.style }} · {{ project.aspectRatio }} · {{ project.resolution }} · {{ project.durationSeconds }}s</p><p>当前阶段：{{ stageLabels[project.currentStage] }}</p><footer><small>{{ new Date(project.updatedAt).toLocaleString() }}</small><el-button text type="danger" @click.stop="remove(project.id)">删除</el-button></footer></article></div>
    <createProjectDialog ref="dialogRef" @created="router.push(`/mv/${$event}`)" />
  </section>
</template>
<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { ElMessage, ElMessageBox } from "element-plus";
import { mvGet, mvDelete } from "@/lib/mvApi";
import type { MvProject } from "@/lib/mvApi";
import createProjectDialog from "./createProjectDialog.vue";
const router = useRouter(); const projects = ref<any[]>([]); const dialogRef = ref<InstanceType<typeof createProjectDialog>>();
const stageLabels: Record<string, string> = { lyrics: "原始歌词", script: "AI改写", assets: "资产提取生成", video: "视频制作", assemble: "合成MV" };
async function load() { projects.value = (await mvGet<{ projects: any[] }>("list")).projects; }
async function remove(id: string) { try { await ElMessageBox.confirm("删除此 MV 项目？项目文件也会一并删除。", "确认删除", { type: "warning" }); await mvDelete(`remove?projectId=${encodeURIComponent(id)}`); await load(); } catch { } }
onMounted(() => void load().catch(error => ElMessage.error(error instanceof Error ? error.message : "加载项目失败")));
</script>
<style scoped lang="scss">
.mvPage { padding: 28px; color: var(--el-text-color-primary); }.pageHeader { display: flex; justify-content: space-between; align-items: center; }.pageHeader h1 { margin: 0; }.pageHeader p { color: var(--el-text-color-secondary); }.emptyState { min-height: 55vh; display: grid; place-content: center; justify-items: center; }.projectGrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 18px; margin-top: 24px; }.projectCard { border: 1px solid var(--el-border-color); border-radius: 12px; padding: 16px; cursor: pointer; }.projectCard p { color: var(--el-text-color-secondary); }.cover { height: 130px; display: grid; place-items: center; background: var(--el-fill-color-light); border-radius: 8px; font-size: 40px; }.projectCard footer { display: flex; justify-content: space-between; align-items: center; }
</style>
