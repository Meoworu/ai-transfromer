<template>
  <el-select ref="selectRef" v-bind="$attrs">
    <template v-for="(_, slotName) in $slots" #[slotName]="slotProps">
      <slot :name="slotName" v-bind="slotProps ?? {}" />
    </template>
    <template v-if="!empty && !$attrs.loading && (catalogNotice || loginGuide) && !$slots.header" #header>
      <div v-if="catalogNotice" class="modelCatalogHeader" role="status">
        <span>New API 模型暂不可用：{{ catalogNotice }}</span>
        <el-button v-if="openSettingsPanel" type="primary" link size="small" @click.stop="openAccountSettings">账号设置</el-button>
      </div>
      <component :is="loginGuide" v-else @login="handleLogin" />
    </template>
    <template v-if="empty && !$attrs.loading && (catalogNotice || loginGuide) && !$slots.empty" #empty>
      <div v-if="catalogNotice" class="modelCatalogEmpty" role="alert">
        <span>New API 模型暂不可用：{{ catalogNotice }}</span>
        <el-button v-if="openSettingsPanel" type="primary" size="small" @click.stop="openAccountSettings">前往账号设置</el-button>
      </div>
      <component :is="loginGuide" v-else @login="handleLogin" />
    </template>
  </el-select>
</template>

<script setup lang="ts">
import { computed, inject, onScopeDispose, ref, useAttrs, watch, type Component, type ComputedRef } from "vue";
import { ElButton, ElSelect } from "element-plus";
import { readNodeModelsNotice, subscribeNodeModels } from "@toonflow/nodes-scaffold/nodeAi";

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{ empty: boolean; modelType?: "language" | "media" }>(), { modelType: "language" });
const emit = defineEmits<{ login: [] }>();
defineSlots<InstanceType<typeof ElSelect>["$slots"]>();
const attrs = useAttrs();
const selectRef = ref<InstanceType<typeof ElSelect>>();
const modelLoginGuide = inject<ComputedRef<Component | undefined> | undefined>("modelLoginGuide", undefined);
const loginGuide = computed(() => modelLoginGuide?.value);
const openSettingsPanel = inject<((id: string) => void) | undefined>("openSettingsPanel", undefined);
const catalogNotice = ref(readNodeModelsNotice(props.modelType));

watch(() => [props.modelType, props.empty, attrs.loading], () => {
  catalogNotice.value = readNodeModelsNotice(props.modelType);
});

onScopeDispose(subscribeNodeModels(type => {
  if (type === props.modelType) catalogNotice.value = readNodeModelsNotice(props.modelType);
}));

function focus() { selectRef.value?.focus(); }
defineExpose({ focus });

function handleLogin() {
  selectRef.value?.blur();
  emit("login");
}

function openAccountSettings() {
  selectRef.value?.blur();
  emit("login");
  openSettingsPanel?.("account");
}
</script>

<style lang="scss" scoped>
:deep(.el-select__wrapper) {
  font-family: var(--loomora-font-mono, ui-monospace, monospace);
}

.modelCatalogHeader {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  max-width: 300px;
  color: var(--el-color-warning);
  font-size: 12px;
  line-height: 1.5;
  white-space: normal;
}

.modelCatalogEmpty {
  display: grid;
  justify-items: center;
  gap: 12px;
  max-width: 280px;
  margin: 0 auto;
  padding: 16px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.5;
  text-align: center;
  white-space: normal;
}
</style>
