<template><section class="stage"><h2>2. AI改写</h2><div class="modelRow"><mvModelSelect v-model:providerId="providerId" v-model:modelId="modelId" :options="models.text" placeholder="选择文本模型" /><el-input v-model="instruction" placeholder="附加指令（可选）" /></div><el-button type="primary" :disabled="!providerId || !modelId" @click="rewrite">AI改写剧本</el-button><el-input v-model="script" type="textarea" :rows="16" placeholder="视觉剧本" /><el-button @click="save">保存剧本</el-button></section></template>
<script setup lang="ts">
import { ref, watch } from "vue"; import { ElMessage } from "element-plus"; import { mvPost, mvPut, type MvModelCatalog, type MvProject } from "@/lib/mvApi";
import mvModelSelect from "./mvModelSelect.vue";
const props = defineProps<{ project: MvProject; models: MvModelCatalog }>(); const emit = defineEmits<{ refresh: [] }>(); const providerId = ref(props.project.models.textProviderId || ""), modelId = ref(props.project.models.textModelId || ""), instruction = ref(""), script = ref(props.project.script); watch(() => props.project.script, value => script.value = value);
async function rewrite() { try { await mvPost("rewriteScript", { projectId: props.project.id, providerId: providerId.value, modelId: modelId.value, instruction: instruction.value }); emit("refresh"); } catch (error) { ElMessage.error(error instanceof Error ? error.message : "改写失败"); } }
async function save() { try { await mvPut("saveScript", { projectId: props.project.id, script: script.value }); emit("refresh"); ElMessage.success("剧本已保存"); } catch (error) { ElMessage.error(error instanceof Error ? error.message : "保存失败"); } }
</script>
<style scoped lang="scss">.stage { max-width: 900px; }.modelRow { display: flex; gap: 8px; margin-bottom: 12px; }.stage > .el-input { margin: 16px 0; }</style>
