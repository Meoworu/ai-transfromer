<template>
  <div class="availableModels" aria-live="polite">
    <p v-if="state === 'loading'">正在读取模型…</p>
    <p v-else-if="state === 'signedOut'">请先登录以查看可用模型</p>
    <div v-else-if="state === 'error'">
      <p>{{ errorMessage }}</p>
      <el-button @click="load(true)">重试</el-button>
    </div>
    <p v-else-if="!groups.length">当前没有可用模型</p>
    <section v-for="group in groups" :key="group.title">
      <h3 v-if="group.title">{{ translate(group.title) }}</h3>
      <ul>
        <li v-for="model in group.models" :key="model.key">{{ model.displayLabel }}</li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { translate } from "@toonflow/i18n/vue";
import { onScopeDispose, ref, watch } from "vue";
import { filterNodeLanguageModels, formatFlatNodeModels, getMediaModelCapabilities, getNodeModelKey,
  readNodeModels, readNodeModelsAccountStatus, readNodeModelsNotice, subscribeNodeModels,
  type NodeAiModel, type NodeMediaCapability, type NodeMediaModel } from "@toonflow/nodes-scaffold/nodeAi";
import { multiTenantEnabled, newApiAccountUser } from "@/stores/settings";
import { currentUser, publicWeb } from "@/stores/multiTenant";

const props = defineProps<{ kind: "language" | "media"; visible: boolean }>();
const groups = ref<{ title: string; models: { key: string; displayLabel: string }[] }[]>([]);
const state = ref<"loading" | "signedOut" | "error" | "ready">("loading");
const errorMessage = ref("");
const categories: [NodeMediaCapability, string][] = [
  ["textToImage", "文生图"], ["imageToImage", "图生图"], ["imageInpainting", "图像局部重绘"],
  ["textToVideo", "文生视频"], ["imageToVideo", "图生视频"], ["firstLastFrameToVideo", "首尾帧生视频"],
  ["textToSpeech", "文字转语音"], ["textToAudio", "文字转音频"], ["speechToText", "语音转文字"],
];
let generation = 0;

function entries(models: (NodeAiModel | NodeMediaModel)[]) {
  return formatFlatNodeModels([...new Map(models.map(model => [getNodeModelKey(model), model])).values()]);
}

async function load(fresh = false) {
  const request = ++generation;
  groups.value = [];
  state.value = "loading";
  if (!props.visible) return;
  const gateway = publicWeb.value || multiTenantEnabled.value;
  if (publicWeb.value ? !currentUser.value : !gateway && !newApiAccountUser.value) {
    state.value = "signedOut";
    return;
  }
  try {
    const kind = props.kind;
    const models = await readNodeModels<NodeAiModel | NodeMediaModel>(kind, undefined, fresh);
    if (request !== generation) return;
    const status = readNodeModelsAccountStatus(kind);
    if (status === "signedOut") { state.value = "signedOut"; return; }
    if (status === "error") throw new Error(readNodeModelsNotice(kind) || "读取模型失败，请重试");
    const authorized = models.filter(model => model.providerId === (gateway ? "multiTenant" : "newApi"));
    if (kind === "language") {
      const language = entries(filterNodeLanguageModels(authorized as NodeAiModel[]));
      groups.value = language.length ? [{ title: "", models: language }] : [];
    } else {
      const media = authorized as NodeMediaModel[];
      groups.value = categories.map(([capability, title]) => ({
        title, models: entries(media.filter(model => getMediaModelCapabilities(model).includes(capability))),
      })).filter(group => group.models.length);
    }
    state.value = "ready";
  } catch (error) {
    if (request !== generation) return;
    errorMessage.value = error instanceof Error ? error.message : "读取模型失败，请重试";
    state.value = "error";
  }
}

watch([() => props.kind, () => props.visible, () => newApiAccountUser.value?.id,
  () => newApiAccountUser.value?.toonflowKeyStatus, publicWeb, multiTenantEnabled, () => currentUser.value?.id],
  () => { void load(); }, { immediate: true, flush: "sync" });
const unsubscribe = subscribeNodeModels(kind => { if (kind === props.kind && props.visible) void load(); });
onScopeDispose(() => { generation++; unsubscribe(); });
</script>

<style scoped lang="scss">
.availableModels {
  section + section { margin-top: 20px; }
  h3 { margin: 0 0 8px; font-size: 15px; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { padding: 8px 0; border-bottom: 1px solid var(--el-border-color-lighter); overflow-wrap: anywhere; }
}
</style>
