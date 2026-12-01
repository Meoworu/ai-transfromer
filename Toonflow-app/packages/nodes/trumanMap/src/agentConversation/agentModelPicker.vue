<template>
  <modelSelect ref="picker" class="agentModelPicker" :modelValue="selected ? modelValue : ''" :empty="!flatModels.length" filterable automaticDropdown :disabled="disabled" :loading="loading" placeholder="选择模型" aria-label="选择模型" noDataText="当前没有可用模型" @update:modelValue="modelValue = $event" @visibleChange="onVisibleChange">
    <template #label="{ label }"><modelLabel :label="label" /></template>
    <el-option v-for="model in flatModels" :key="model.key" :label="model.displayLabel" :value="model.key">
      <modelLabel :label="model.displayLabel" />
    </el-option>
  </modelSelect>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { ElOption } from "element-plus";
import { filterNodeLanguageModels, formatFlatNodeModels, type NodeLanguageCapability } from "@toonflow/nodes-scaffold/nodeAi";
import modelLabel from "@toonflow/node-shared/modelLabel";
import modelSelect from "@toonflow/node-shared/modelSelect";

type PickerModel = { providerId: string; providerLabel?: string; modelId: string; routeId?: string; label: string; capabilities?: NodeLanguageCapability[] };
const props = withDefaults(defineProps<{ models: readonly PickerModel[]; loading?: boolean; disabled?: boolean; requireVision?: boolean }>(), {
  requireVision: false,
});
const emit = defineEmits<{ open: [] }>();
const modelValue = defineModel<string>({ default: "" });
const picker = ref<InstanceType<typeof modelSelect>>();
const filteredModels = computed(() => filterNodeLanguageModels(props.models, { tools: true, vision: props.requireVision }));
const flatModels = computed(() => formatFlatNodeModels(filteredModels.value));
const selected = computed(() => flatModels.value.find(model => model.key === modelValue.value));

function onVisibleChange(visible: boolean) {
  if (visible) emit("open");
}

function open() {
  if (!props.disabled) picker.value?.focus();
}
defineExpose({ open });
</script>

<style scoped>
.agentModelPicker {
  width: 220px;
  max-width: 100%;
  min-width: 0;
}
</style>
