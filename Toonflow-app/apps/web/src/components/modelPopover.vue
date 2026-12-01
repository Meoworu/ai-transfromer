<template>
  <el-select
    ref="selectRef"
    class="modelPopover"
    :modelValue="selectedModelChoice ? selectedModel : ''"
    filterable
    :disabled="disabled || !active"
    placeholder="选择模型"
    aria-label="选择模型"
    noDataText="当前没有可用模型"
    @update:modelValue="selectedModel = $event"
    @visibleChange="onVisibleChange">
    <template #label="{ label }"><modelLabel :label="label" /></template>
    <template v-if="showLoginGuide || newApiModelNotice" #[noticeSlot]>
      <el-alert v-if="newApiModelNotice" type="warning" :closable="false" showIcon :title="`New API 模型暂不可用：${newApiModelNotice}`" description="可在“设置 → 账号”中检查 New API 登录与专属 API Key。" />
      <modelLoginGuide v-if="showLoginGuide" @login="selectRef?.blur()" />
    </template>
    <el-option v-for="model in flatModels" :key="model.value" :value="model.value" :label="model.displayLabel">
      <modelLabel :label="model.displayLabel" />
    </el-option>
  </el-select>
</template>

<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import type { ElSelect } from "element-plus";
import { filterNodeLanguageModels, formatFlatNodeModels, useNodeModelSelection } from "@toonflow/nodes-scaffold/nodeAi";
import modelLabel from "@toonflow/node-shared/modelLabel";
import { modelChoices, multiTenantEnabled, newApiAccountUser, newApiModelNotice, refreshModelChoices } from "@/stores/settings";
import modelLoginGuide from "./modelLoginGuide.vue";

const selectedModel = defineModel<string>({ default: "" });
const props = withDefaults(defineProps<{ active?: boolean; disabled?: boolean; requireVision?: boolean; requireTools?: boolean }>(), {
  active: true,
  disabled: false,
  requireVision: false,
  requireTools: true,
});
const selectRef = ref<InstanceType<typeof ElSelect>>();
const openSettingsPanel = inject<(id: string) => void>("openSettingsPanel");
const showLoginGuide = computed(() => !multiTenantEnabled.value && !newApiAccountUser.value && Boolean(openSettingsPanel));
const filteredChoices = computed(() => filterNodeLanguageModels(modelChoices.value, { vision: props.requireVision, tools: props.requireTools }));
const flatModels = computed(() => formatFlatNodeModels(filteredChoices.value));
const noticeSlot = computed(() => flatModels.value.length ? "header" : "empty");
const selectedModelChoice = useNodeModelSelection(filteredChoices, selectedModel);

function onVisibleChange(visible: boolean) {
  if (visible) void refreshModelChoices().catch(() => {});
}

watch(filteredChoices, items => {
  if (!selectedModel.value) selectedModel.value = items[0]?.value ?? "";
}, { immediate: true });
watch(() => !props.active || props.disabled, close => { if (close) selectRef.value?.blur(); });
</script>

<style scoped>
.modelPopover {
  width: 220px;
  max-width: 100%;
  min-width: 0;
  font-family: var(--loomora-font-mono, ui-monospace, monospace);
}
</style>
