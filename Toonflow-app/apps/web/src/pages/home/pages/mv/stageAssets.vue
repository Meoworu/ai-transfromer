<template>
  <section class="stage">
    <header class="stageHeader">
      <div>
        <h2>3. 资产提取生成</h2>
        <p class="stageHint">从剧本提取人物角色、场景与道具，统一生图后将直接作为后续分镜的视觉参考。</p>
      </div>
      <div class="headerActions">
        <el-button @click="addAsset">新增资产</el-button>
        <el-button @click="importDialog = true">从资产库引入</el-button>
      </div>
    </header>

    <div class="toolbar">
      <div class="toolGroup">
        <span class="groupLabel">① 提取清单</span>
        <mvModelSelect v-model:providerId="textProvider" v-model:modelId="textModel" :options="models.text" placeholder="选择文本模型" />
        <el-button :loading="extracting" :disabled="!textProvider || !textModel" @click="extract">提取资产</el-button>
      </div>
      <div class="toolGroup">
        <span class="groupLabel">② 批量生图</span>
        <mvModelSelect v-model:providerId="providerId" v-model:modelId="modelId" :options="models.image" placeholder="选择图像模型" />
        <el-button type="primary" :loading="submittingMode === 'pending' || hasRunningAsset" :disabled="!providerId || !modelId" @click="generate('pending')">批量生成</el-button>
        <el-button v-if="hasFailedAsset" :loading="submittingMode === 'failed'" :disabled="!providerId || !modelId" @click="generate('failed')">仅重试失败项</el-button>
      </div>
    </div>

    <div class="filterTabs" role="tablist" aria-label="资产分类">
      <button
        v-for="tab in categoryTabs"
        :key="tab.value"
        type="button"
        role="tab"
        class="filterTab"
        :class="{ active: activeCategory === tab.value }"
        :aria-selected="activeCategory === tab.value"
        @click="activeCategory = tab.value">
        <span>{{ tab.label }}</span>
        <span class="count">{{ tab.count }}</span>
      </button>
    </div>

    <div v-if="!localAssets.length" class="emptyState">
      <p>还没有资产清单，点击上方「提取资产」由 AI 自动识别，或手动新增角色、场景与道具。</p>
      <div class="emptyActions">
        <el-button type="primary" :loading="extracting" :disabled="!textProvider || !textModel" @click="extract">立即提取资产</el-button>
        <el-button @click="addAsset">手动新增</el-button>
      </div>
    </div>

    <div v-else class="assetGallery">
      <article v-for="asset in filteredAssets" :key="asset.id" class="assetCard">
        <div class="assetPreview">
          <img v-if="asset.imagePath" :src="mvMedia(project.id, asset.imagePath)" :alt="asset.name" />
          <div v-else class="previewPlaceholder">
            <icon-photo :size="28" aria-hidden="true" />
            <span>待生成参考图</span>
          </div>
          <span class="categoryBadge">{{ categoryLabels[asset.category] }}</span>
          <span class="statusBadge" :class="`is-${asset.status}`">{{ statusLabels[asset.status] || asset.status }}</span>
        </div>

        <div class="assetBody">
          <div class="assetRow">
            <el-input v-model="asset.name" placeholder="资产名称" @input="dirty = true" />
            <el-select v-model="asset.category" class="categorySelect" @change="dirty = true">
              <el-option label="人物角色" value="character" />
              <el-option label="场景" value="scene" />
              <el-option label="道具" value="prop" />
            </el-select>
          </div>
          <el-input v-model="asset.description" type="textarea" :rows="3" placeholder="视觉外观/服装/光影描述" @input="dirty = true" />
          <p v-if="asset.error" class="errorText">{{ asset.error }}</p>
        </div>

        <footer class="assetFooter">
          <el-button size="small" :loading="submittingId === asset.id || asset.status === 'running' || asset.status === 'queued'" :disabled="!providerId || !modelId" @click="generate('single', asset.id)">
            {{ asset.imagePath ? "重绘" : "生成" }}
          </el-button>
          <el-button size="small" :disabled="!asset.imagePath || asset.status !== 'completed'" :loading="savingLibraryId === asset.id" @click="saveLibrary(asset.id)">存入资产库</el-button>
          <el-button size="small" type="danger" text @click="removeAsset(asset.id)">删除</el-button>
        </footer>
      </article>
    </div>

    <div class="footerActions">
      <el-button type="primary" :loading="saving" @click="save(true)">保存并下一步</el-button>
    </div>

    <el-dialog v-model="importDialog" title="从全局资产库引入" width="460px">
      <div class="importForm">
        <el-input v-model="globalPath" placeholder="资产库相对路径（如 imageCreation/xxx.png）" />
        <el-input v-model="importName" placeholder="资产名称" />
        <el-select v-model="importCategory">
          <el-option label="人物角色" value="character" />
          <el-option label="场景" value="scene" />
          <el-option label="道具" value="prop" />
        </el-select>
      </div>
      <template #footer>
        <el-button @click="importDialog = false">取消</el-button>
        <el-button type="primary" :loading="importing" @click="doImport">引入</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { IconPhoto } from "@tabler/icons-vue";
import { mvMedia, mvPost, mvPut, type MvAsset, type MvModelCatalog, type MvProject } from "@/lib/mvApi";
import mvModelSelect from "./mvModelSelect.vue";

const props = defineProps<{ project: MvProject; models: MvModelCatalog }>();
const emit = defineEmits<{ refresh: []; next: [] }>();
const textProvider = ref(props.project.models.textProviderId || "");
const textModel = ref(props.project.models.textModelId || "");
const providerId = ref(props.project.models.imageProviderId || "");
const modelId = ref(props.project.models.imageModelId || "");
const localAssets = ref<MvAsset[]>(props.project.assets.map(item => ({ ...item })));
const dirty = ref(false);
const activeCategory = ref<"all" | MvAsset["category"]>("all");
const extracting = ref(false);
const saving = ref(false);
const importing = ref(false);
const submittingMode = ref("");
const submittingId = ref("");
const savingLibraryId = ref("");
const importDialog = ref(false);
const globalPath = ref("");
const importName = ref("");
const importCategory = ref<MvAsset["category"]>("character");

const categoryLabels: Record<string, string> = { character: "人物角色", scene: "场景", prop: "道具" };
const statusLabels: Record<string, string> = { idle: "未生成", queued: "排队中", running: "生成中", completed: "已完成", failed: "失败" };

const hasRunningAsset = computed(() => props.project.assets.some(item => item.status === "running" || item.status === "queued"));
const hasFailedAsset = computed(() => localAssets.value.some(item => item.status === "failed"));
const categoryTabs = computed(() => [
  { value: "all" as const, label: "全部", count: localAssets.value.length },
  { value: "character" as const, label: "人物角色", count: localAssets.value.filter(item => item.category === "character").length },
  { value: "scene" as const, label: "场景", count: localAssets.value.filter(item => item.category === "scene").length },
  { value: "prop" as const, label: "道具", count: localAssets.value.filter(item => item.category === "prop").length },
]);
const filteredAssets = computed(() => activeCategory.value === "all" ? localAssets.value : localAssets.value.filter(item => item.category === activeCategory.value));

watch(() => props.project.assets, next => {
  if (!dirty.value) { localAssets.value = next.map(item => ({ ...item })); return; }
  const remoteMap = new Map(next.map(item => [item.id, item]));
  localAssets.value = localAssets.value.map(item => {
    const remote = remoteMap.get(item.id);
    return remote ? { ...item, status: remote.status, error: remote.error, imagePath: remote.imagePath, globalAssetPath: remote.globalAssetPath } : item;
  });
}, { deep: true });

async function extract() {
  extracting.value = true;
  try {
    await mvPost("extractAssets", { projectId: props.project.id, providerId: textProvider.value, modelId: textModel.value });
    dirty.value = false;
    emit("refresh");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "提取失败");
  } finally {
    extracting.value = false;
  }
}

async function generate(mode: string, assetId?: string) {
  if (assetId) submittingId.value = assetId; else submittingMode.value = mode;
  try {
    if (dirty.value) await save(false);
    await mvPost("generateAssets", { projectId: props.project.id, providerId: providerId.value, modelId: modelId.value, mode, ...(assetId ? { assetIds: [assetId] } : {}) });
    emit("refresh");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "生成失败");
  } finally {
    submittingId.value = "";
    submittingMode.value = "";
  }
}

async function save(advance = false) {
  saving.value = true;
  try {
    await mvPut("saveAssets", { projectId: props.project.id, assets: localAssets.value });
    dirty.value = false;
    emit("refresh");
    ElMessage.success("资产已保存");
    if (advance) emit("next");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "保存失败");
  } finally {
    saving.value = false;
  }
}

function addAsset() {
  dirty.value = true;
  localAssets.value.push({ id: crypto.randomUUID(), category: activeCategory.value === "all" ? "character" : activeCategory.value, name: "", description: "", status: "idle", updatedAt: Date.now() });
}

function removeAsset(id: string) {
  const index = localAssets.value.findIndex(item => item.id === id);
  if (index >= 0) { dirty.value = true; localAssets.value.splice(index, 1); }
}

async function saveLibrary(assetId: string) {
  savingLibraryId.value = assetId;
  try {
    await mvPost("saveAssetToLibrary", { projectId: props.project.id, assetId });
    ElMessage.success("已存入全局资产库");
    emit("refresh");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "保存失败");
  } finally {
    savingLibraryId.value = "";
  }
}

async function doImport() {
  importing.value = true;
  try {
    await mvPost("importAssetFromLibrary", { projectId: props.project.id, globalAssetPath: globalPath.value, category: importCategory.value, name: importName.value });
    importDialog.value = false;
    dirty.value = false;
    emit("refresh");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "引入失败");
  } finally {
    importing.value = false;
  }
}
</script>

<style scoped lang="scss">
.stage {
  .stageHeader {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 12px;
    margin-bottom: 16px;

    h2 { margin: 0; font-size: 18px; }
    .stageHint { margin: 4px 0 0; font-size: 13px; color: var(--loomora-text-muted); }
    .headerActions { display: flex; gap: 8px; }
  }

  .toolbar {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
    gap: 12px;
    margin-bottom: 16px;

    .toolGroup {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 12px 14px;
      border: 1px solid var(--loomora-border);
      border-radius: 12px;
      background: var(--loomora-canvas);

      .groupLabel {
        font-size: 12px;
        font-weight: 600;
        color: var(--loomora-text-muted);
        margin-inline-end: 4px;
      }
    }
  }

  .filterTabs {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 18px;

    .filterTab {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border: 1px solid var(--loomora-border);
      border-radius: 999px;
      background: var(--loomora-canvas);
      color: var(--loomora-text-muted);
      font-size: 13px;
      cursor: pointer;

      &.active {
        background: var(--loomora-ember-muted);
        border-color: var(--el-color-primary);
        color: var(--loomora-text);
        font-weight: 600;
      }

      .count {
        font-family: var(--loomora-font-mono);
        font-size: 12px;
        font-variant-numeric: tabular-nums;
      }
    }
  }

  .emptyState {
    padding: 48px 20px;
    text-align: center;
    border: 1px dashed var(--loomora-border);
    border-radius: 14px;
    background: var(--loomora-canvas);
    color: var(--loomora-text-muted);

    .emptyActions {
      display: flex;
      justify-content: center;
      gap: 10px;
      margin-top: 14px;
    }
  }

  .assetGallery {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
    gap: 16px;
    margin-bottom: 20px;
  }

  .assetCard {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--loomora-border);
    border-radius: 14px;
    background: var(--loomora-canvas);
    overflow: hidden;

    .assetPreview {
      position: relative;
      aspect-ratio: 16 / 10;
      background: #08090b;
      overflow: hidden;

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }

      .previewPlaceholder {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        height: 100%;
        color: var(--loomora-text-subtle);
        font-size: 12px;
      }

      .categoryBadge, .statusBadge {
        position: absolute;
        top: 10px;
        padding: 3px 8px;
        border-radius: 6px;
        background: rgb(13 14 17 / 82%);
        font-size: 11px;
        color: #f2f3f5;
      }

      .categoryBadge { left: 10px; }
      .statusBadge { right: 10px; }
      .statusBadge.is-completed { color: var(--el-color-success); }
      .statusBadge.is-running, .statusBadge.is-queued { color: var(--el-color-primary); }
      .statusBadge.is-failed { color: var(--el-color-danger); }
    }

    .assetBody {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px;

      .assetRow {
        display: grid;
        grid-template-columns: 1fr 110px;
        gap: 8px;
      }

      .errorText {
        margin: 0;
        font-size: 12px;
        color: var(--el-color-danger);
      }
    }

    .assetFooter {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: auto;
      padding: 10px 12px;
      border-top: 1px solid var(--loomora-border);
    }
  }

  .importForm {
    display: grid;
    gap: 12px;
  }

  .footerActions {
    display: flex;
    justify-content: flex-end;
  }
}
</style>
