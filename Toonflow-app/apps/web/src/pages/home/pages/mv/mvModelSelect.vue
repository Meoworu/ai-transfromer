<template>
  <el-select :modelValue="selectedKey" :placeholder="placeholder" filterable noDataText="暂无可用模型，请先在设置中登录或配置模型" class="mvModelSelect" @update:modelValue="selectModel">
    <el-option v-for="option in options" :key="optionKey(option)" :label="formatLabel(option)" :value="optionKey(option)" />
  </el-select>
</template>
<script setup lang="ts">
import { computed, watch } from "vue";
import type { MvModelOption } from "@/lib/mvApi";
const props = defineProps<{ options: MvModelOption[]; providerId: string; modelId: string; placeholder?: string }>();
const emit = defineEmits<{ "update:providerId": [value: string]; "update:modelId": [value: string] }>();
const separator = "\u0000";
const optionKey = (option: MvModelOption) => `${option.providerId}${separator}${option.modelId}`;
function formatLabel(option: MvModelOption) {
  const modelName = option.label || option.modelId;
  const provider = (option.providerLabel || option.providerId || "").trim();
  if (!provider || option.providerId === "newApi" || /new\s*api/i.test(provider)) return modelName;
  return `${provider} / ${modelName}`;
}
const selectedKey = computed(() => props.providerId && props.modelId ? `${props.providerId}${separator}${props.modelId}` : "");
function selectModel(value: string) {
  const [provider = "", model = ""] = String(value).split(separator);
  emit("update:providerId", provider);
  emit("update:modelId", model);
}
watch(() => [props.options, props.providerId, props.modelId] as const, ([list, provider, model]) => {
  if (!list.length) return;
  const matched = provider && model && list.some(item => item.providerId === provider && item.modelId === model);
  if (!matched) {
    emit("update:providerId", list[0]!.providerId);
    emit("update:modelId", list[0]!.modelId);
  }
}, { immediate: true });
</script>
<style scoped lang="scss">
.mvModelSelect { min-width: 240px; }
</style>
