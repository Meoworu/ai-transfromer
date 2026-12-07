<template><section class="stage"><h2>5. 合成MV</h2><p>可用分镜 {{ readyCount }} / {{ project.shots.length }}；{{ project.audio ? `背景音轨：${project.audio.fileName}` : "无歌曲音频，将导出静音成片" }}</p><el-button type="primary" :loading="assembling" @click="assemble(false)">合成 MV</el-button><el-button v-if="readyCount < project.shots.length" type="warning" :loading="assembling" @click="assemble(true)">仅合成已就绪分镜</el-button><el-progress :percentage="project.assemble.progress" /><p>{{ project.assemble.status }} {{ project.assemble.error }}</p><video v-if="project.assemble.videoPath" controls :src="mvMedia(project.id, project.assemble.videoPath)" /><el-button v-if="project.assemble.videoPath" tag="a" :href="mvMedia(project.id, project.assemble.videoPath, true)">下载成片</el-button></section></template>
<script setup lang="ts">
import { computed, ref } from "vue"; import { ElMessage } from "element-plus"; import { mvMedia, mvPost, type MvProject } from "@/lib/mvApi";
const props = defineProps<{ project: MvProject }>(); const emit = defineEmits<{ refresh: [] }>();
const submitting = ref(false);
const readyCount = computed(() => props.project.shots.filter(shot => shot.videoStatus === "completed" && shot.videoPath).length);
const assembling = computed(() => submitting.value || props.project.assemble.status === "running" || props.project.assemble.status === "queued");
async function assemble(allowPartial: boolean) { submitting.value = true; try { await mvPost("assembleMv", { projectId: props.project.id, allowPartial }); emit("refresh"); } catch (error) { ElMessage.error(error instanceof Error ? error.message : "合成失败"); } finally { submitting.value = false; } }
</script>
<style scoped lang="scss">.stage { max-width: 900px; }.stage video { display: block; width: min(100%, 720px); margin-top: 20px; }</style>
