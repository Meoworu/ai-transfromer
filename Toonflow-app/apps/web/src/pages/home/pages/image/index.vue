<template>
  <div class="imageCreationPage">
    <header class="pageHeader">
      <div>
        <h1>图片创作</h1>
        <p class="pageSubtitle">无需创建画布目录，直接描述画面或上传参考图即可快速出图。</p>
      </div>
      <el-button v-if="currentUser?.role !== 'user'" text @click="homeActions?.showSection('assets')">前往素材库</el-button>
    </header>

    <el-card class="composerCard" shadow="never">
      <div v-if="references.length" class="referenceList" role="list" aria-label="参考图片">
        <div v-for="(item, index) in references" :key="item.path" class="referenceItem" role="listitem">
          <img :src="assetReadUrl(item.path)" :alt="item.name" />
          <button type="button" class="removeReference" :disabled="generating" :aria-label="`移除参考图 ${item.name}`" @click="references.splice(index, 1)">
            <icon-x :size="12" aria-hidden="true" />
          </button>
        </div>
      </div>

      <el-input
        v-model="prompt"
        type="textarea"
        :autosize="{ minRows: 3, maxRows: 7 }"
        resize="none"
        :disabled="generating"
        placeholder="描述你想生成的画面、风格、光影或参考图修改要求…"
        aria-label="图片创作描述" />

      <div class="composerControls">
        <div class="controlGroup">
          <input ref="referenceInput" type="file" accept="image/*" multiple hidden :disabled="generating || uploading" @change="selectReferences" />
          <el-button class="controlButton" :icon="IconPhotoPlus" :loading="uploading" :disabled="generating" @click="referenceInput?.click()">
            参考图<span v-if="references.length">（{{ references.length }}）</span>
          </el-button>

          <el-select
            ref="modelSelectRef"
            v-model="selectedModelKey"
            class="modelSelect"
            filterable
            :loading="modelsLoading"
            :disabled="generating"
            placeholder="选择图片模型"
            aria-label="选择图片模型"
            :noDataText="modelNotice ? `账号模型暂不可用：${modelNotice}` : '暂无可用图片模型'">
            <template #label="{ label }"><modelLabel :label="label" /></template>
            <template v-if="flatModels.length && showLoginGuide" #header>
              <modelLoginGuide @login="modelSelectRef?.blur()" />
            </template>
            <template v-if="!flatModels.length && showLoginGuide" #empty>
              <modelLoginGuide @login="modelSelectRef?.blur()" />
            </template>
            <el-option v-for="item in flatModels" :key="item.key" :label="item.displayLabel" :value="item.key">
              <modelLabel :label="item.displayLabel" />
            </el-option>
          </el-select>

          <el-select v-model="ratio" class="paramSelect" :disabled="generating || !selectedModel" aria-label="图片比例">
            <el-option v-for="item in ratioOptions" :key="item" :label="`比例 ${item}`" :value="item" />
          </el-select>

          <el-select v-model="size" class="paramSelect" :disabled="generating || !selectedModel" aria-label="图片分辨率">
            <el-option v-for="item in sizeOptions" :key="item" :label="item" :value="item" />
          </el-select>
        </div>

        <el-button
          class="generateButton"
          type="primary"
          :icon="IconSparkles"
          :loading="generating"
          :disabled="generating || uploading || !prompt.trim() || !selectedModel"
          @click="generateImage">
          {{ generating ? "正在生成…" : "生成图片" }}
        </el-button>
      </div>

      <el-alert v-if="modelNotice" class="modelAlert" type="warning" :closable="false" showIcon :title="`账号模型暂不可用：${modelNotice}`" description="请在“设置 → 账号”检查 Loomora 登录状态。" />
    </el-card>

    <section class="historySection" aria-labelledby="imageHistoryTitle">
      <div class="sectionHeader">
        <h2 id="imageHistoryTitle">创作记录</h2>
        <span class="historyHint">生成图片已自动保存在素材库中，可直接用于画布创作</span>
      </div>

      <div v-if="historyLoading" class="emptyState">正在读取创作记录…</div>
      <div v-else-if="!history.length" class="emptyState">还没有图片创作记录，输入一段描述试试看。</div>
      <div v-else class="historyGrid">
        <article v-for="record in history" :key="record.id" class="historyCard">
          <button type="button" class="imagePreviewButton" aria-label="查看大图" @click="previewImages = record.images.map(item => assetReadUrl(item.path))">
            <img :src="assetReadUrl(record.images[0]?.path ?? '')" :alt="record.prompt" loading="lazy" />
          </button>
          <div class="cardBody">
            <p class="recordPrompt" :title="record.prompt">{{ record.prompt }}</p>
            <div class="recordMeta">
              <span>{{ record.modelLabel }}</span>
              <span>{{ record.ratio }} · {{ record.size }}</span>
            </div>
            <div class="cardActions">
              <el-button size="small" type="primary" plain :icon="IconLayoutGrid" @click="sendRecordToCanvas(record)">发送到画布</el-button>
              <el-button size="small" text :icon="IconDownload" @click="downloadImage(record)">下载</el-button>
              <el-button size="small" text type="danger" :icon="IconTrash" @click="removeRecord(record.id)">移除</el-button>
            </div>
          </div>
        </article>
      </div>
    </section>

    <el-image-viewer v-if="previewImages.length" :urlList="previewImages" teleported @close="previewImages = []" />
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onMounted, onScopeDispose, ref, shallowRef, watch } from "vue";
import axios from "axios";
import { ElMessage, type ElSelect } from "element-plus";
import { IconDownload, IconLayoutGrid, IconPhotoPlus, IconSparkles, IconTrash, IconX } from "@tabler/icons-vue";
import {
  filterNodeMediaModels,
  formatFlatNodeModels,
  getNodeModelIdentity,
  readNodeModels,
  readNodeModelsNotice,
  subscribeNodeModels,
  useNodeModelSelection,
  type NodeMediaModel,
} from "@toonflow/nodes-scaffold/nodeAi";
import modelLabel from "@toonflow/node-shared/modelLabel";
import modelLoginGuide from "@/components/modelLoginGuide.vue";
import { currentUser } from "@/stores/multiTenant";
import { formatAccountMessage, multiTenantEnabled, newApiAccountUser } from "@/stores/settings";
import { useWorkspaceStore } from "@/stores/workspace";
import http from "@/lib/http";

type ImageCreationRecord = {
  id: string;
  prompt: string;
  model: string;
  modelLabel: string;
  ratio: string;
  size: string;
  referenceCount: number;
  images: { path: string; mimeType: string }[];
  createdAt: number;
};

type HomeActions = {
  showSection: (section: string) => void;
  sendToCanvas: (payload: { prompt: string; model?: string; assetPaths?: { path: string; mimeType: string }[] }) => Promise<void>;
};

const homeActions = inject<HomeActions | undefined>("homeActions", undefined);
const openSettingsPanel = inject<((id: string) => void) | undefined>("openSettingsPanel", undefined);
const workspaceStore = useWorkspaceStore();

const prompt = ref("");
const references = ref<{ name: string; path: string; mimeType: string }[]>([]);
const referenceInput = ref<HTMLInputElement>();
const modelSelectRef = ref<InstanceType<typeof ElSelect>>();
const uploading = ref(false);
const generating = ref(false);
const modelsLoading = ref(false);
const historyLoading = ref(false);
const rawModels = shallowRef<NodeMediaModel[]>([]);
const selectedModelKey = ref("");
const ratio = ref("16:9");
const size = ref("2K");
const modelNotice = ref("");
const history = ref<ImageCreationRecord[]>([]);
const previewImages = ref<string[]>([]);

const showLoginGuide = computed(() => !multiTenantEnabled.value && !newApiAccountUser.value && Boolean(openSettingsPanel));
const filteredModels = computed(() => filterNodeMediaModels(rawModels.value, {
  type: "image",
  capability: references.value.length > 0 ? "imageToImage" : "textToImage",
  referenceImageCount: references.value.length,
}));
const flatModels = computed(() => formatFlatNodeModels(filteredModels.value));
const selectedModel = useNodeModelSelection(filteredModels, selectedModelKey);
const ratioOptions = computed(() => selectedModel.value?.imageRatios?.length ? selectedModel.value.imageRatios : ["16:9", "9:16", "1:1", "4:3", "3:4"]);
const sizeOptions = computed(() => selectedModel.value?.imageSizes?.length ? selectedModel.value.imageSizes : ["1K", "2K", "4K"]);

function assetReadUrl(path: string) {
  return `/api/assets/read?path=${encodeURIComponent(path)}`;
}

async function loadModels(fresh = false) {
  modelsLoading.value = true;
  try {
    const items = await readNodeModels<NodeMediaModel>("media", undefined, fresh);
    rawModels.value = items.filter(item => item.type === "image");
    modelNotice.value = formatAccountMessage(readNodeModelsNotice("media"));
    if (!selectedModel.value && flatModels.value.length) {
      selectedModelKey.value = flatModels.value[0]!.key;
    }
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "读取图片模型失败");
  } finally {
    modelsLoading.value = false;
  }
}

async function loadHistory() {
  historyLoading.value = true;
  try {
    const result = await http<{ records: ImageCreationRecord[] }>({ method: "GET", url: "/api/assets/imageHistory" });
    history.value = result.records ?? [];
  } catch {
    history.value = [];
  } finally {
    historyLoading.value = false;
  }
}

async function ensureReferenceDirectory() {
  for (const dir of ["imageCreation", "imageCreation/refs"]) {
    try {
      await axios.post("/api/assets/mkdir", { path: dir });
    } catch (error) {
      const code = axios.isAxiosError<{ data?: { code?: string } }>(error) ? error.response?.data?.data?.code : undefined;
      if (code !== "EEXIST") throw error;
    }
  }
}

async function uploadReferenceFile(file: File) {
  if (!file.type.startsWith("image/")) throw new Error(`“${file.name}”不是图片文件`);
  await ensureReferenceDirectory();
  const extension = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
  const path = `imageCreation/refs/${crypto.randomUUID()}.${extension}`;
  const buffer = await file.arrayBuffer();
  const { data } = await axios.put<{ code: number; message?: string }>(`/api/assets/save?path=${encodeURIComponent(path)}`, buffer, {
    headers: { "Content-Type": "application/octet-stream" },
  });
  if (data.code !== 200) throw new Error(data.message || "参考图上传失败");
  references.value.push({ name: file.name, path, mimeType: file.type || "image/png" });
}

async function selectReferences(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = [...(input.files ?? [])];
  input.value = "";
  if (!files.length || uploading.value) return;
  uploading.value = true;
  try {
    for (const file of files) await uploadReferenceFile(file);
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "参考图上传失败");
  } finally {
    uploading.value = false;
  }
}

async function applyPendingDraft() {
  const draft = workspaceStore.consumePendingQuickCreation();
  if (!draft) return;
  if (draft.prompt) prompt.value = draft.prompt;
  if (draft.model) selectedModelKey.value = draft.model;
  if (draft.attachments?.length) {
    uploading.value = true;
    try {
      for (const item of draft.attachments) {
        if (item.file && item.mimeType.startsWith("image/")) await uploadReferenceFile(item.file);
      }
    } catch (error) {
      ElMessage.error(error instanceof Error ? error.message : "带入参考图失败");
    } finally {
      uploading.value = false;
    }
  }
}

watch([selectedModel, ratioOptions, sizeOptions], ([choice, ratios, sizes]) => {
  if (!choice) return;
  if (!ratios.includes(ratio.value)) ratio.value = ratios[0]!;
  if (!sizes.includes(size.value)) size.value = sizes[0]!;
}, { immediate: true });

watch(flatModels, items => {
  if (modelsLoading.value) return;
  if (!items.some(item => item.key === selectedModelKey.value)) {
    selectedModelKey.value = items[0]?.key ?? "";
  }
});

watch(() => workspaceStore.pendingQuickCreation, draft => {
  if (draft) void applyPendingDraft();
});

async function generateImage() {
  const choice = selectedModel.value;
  if (!choice || !prompt.value.trim() || generating.value) return;
  generating.value = true;
  try {
    const flatItem = flatModels.value.find(item => item.key === selectedModelKey.value);
    const result = await http<{ record: ImageCreationRecord }>({
      method: "POST",
      url: "/api/assets/generateImage",
      timeout: 300000,
      data: {
        ...getNodeModelIdentity(choice),
        modelLabel: flatItem?.displayLabel ?? choice.label,
        prompt: prompt.value.trim(),
        ratio: ratio.value,
        size: size.value,
        ...(references.value.length ? { images: references.value.map(item => ({ path: item.path, mimeType: item.mimeType })) } : {}),
      },
    });
    history.value = [result.record, ...history.value];
    ElMessage.success("图片生成完成");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "图片生成失败");
  } finally {
    generating.value = false;
  }
}

async function removeRecord(id: string) {
  try {
    await http({ method: "POST", url: "/api/assets/removeImageHistory", data: { id } });
    history.value = history.value.filter(item => item.id !== id);
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "移除记录失败");
  }
}

function downloadImage(record: ImageCreationRecord) {
  const first = record.images[0];
  if (!first) return;
  const link = document.createElement("a");
  link.href = assetReadUrl(first.path);
  link.download = first.path.split("/").pop() || "loomora-image.png";
  link.click();
}

async function sendRecordToCanvas(record: ImageCreationRecord) {
  try {
    await homeActions?.sendToCanvas({ prompt: record.prompt, assetPaths: record.images });
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "发送到画布失败");
  }
}

onScopeDispose(subscribeNodeModels(type => {
  if (type === "media") void loadModels();
}));

onMounted(() => {
  void loadHistory();
  void loadModels().then(() => applyPendingDraft());
});
</script>

<style lang="scss" scoped>
.imageCreationPage {
  max-width: 1200px;
  margin: 0 auto;
  display: grid;
  gap: 24px;

  .pageHeader {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;

    h1 {
      margin: 0 0 6px;
      font-family: var(--loomora-font-title);
      font-size: 28px;
      font-weight: 500;
    }

    .pageSubtitle {
      margin: 0;
      color: var(--el-text-color-secondary);
      font-size: 14px;
    }
  }

  .composerCard {
    border-radius: 18px;
    border-color: var(--loomora-border);
    background: var(--loomora-surface-raised);

    .referenceList {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 12px;

      .referenceItem {
        position: relative;
        width: 72px;
        height: 72px;
        border-radius: 10px;
        overflow: hidden;
        border: 1px solid var(--loomora-border);

        img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        .removeReference {
          position: absolute;
          top: 4px;
          right: 4px;
          width: 22px;
          height: 22px;
          display: grid;
          place-items: center;
          border: 0;
          border-radius: 999px;
          background: rgba(0, 0, 0, 0.65);
          color: #fff;
          cursor: pointer;
        }
      }
    }

    :deep(.el-textarea__inner) {
      border: 0;
      padding: 4px 0;
      box-shadow: none;
      background: transparent;
      font-size: 15px;
      line-height: 1.7;
    }

    .composerControls {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      margin-top: 14px;
      padding-top: 14px;
      border-top: 1px solid var(--el-border-color-lighter);

      .controlGroup {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
        min-width: 0;

        .controlButton { min-height: 44px; }
        .modelSelect { width: 220px; max-width: 100%; }
        .paramSelect { width: 120px; }
      }

      .generateButton { min-height: 44px; padding-inline: 20px; }
    }

    .modelAlert { margin-top: 12px; }
  }

  .historySection {
    display: grid;
    gap: 16px;

    .sectionHeader {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;

      h2 { margin: 0; font-size: 18px; font-weight: 600; }
      .historyHint { color: var(--el-text-color-secondary); font-size: 13px; }
    }

    .emptyState {
      padding: 40px 20px;
      text-align: center;
      color: var(--el-text-color-secondary);
      border: 1px dashed var(--loomora-border);
      border-radius: 16px;
      background: var(--loomora-surface-raised);
    }

    .historyGrid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
      gap: 18px;

      .historyCard {
        display: flex;
        flex-direction: column;
        border: 1px solid var(--loomora-border);
        border-radius: 16px;
        overflow: hidden;
        background: var(--loomora-surface-raised);
        transition: border-color 0.2s, transform 0.2s, box-shadow 0.2s;

        &:hover {
          border-color: color-mix(in srgb, var(--el-color-primary) 45%, var(--loomora-border));
          transform: translateY(-2px);
          box-shadow: 0 12px 28px rgb(0 0 0 / 34%);
        }

        .imagePreviewButton {
          padding: 0;
          border: 0;
          background: var(--loomora-canvas);
          aspect-ratio: 16 / 10;
          overflow: hidden;
          cursor: zoom-in;

          img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
          }
        }

        .cardBody {
          display: grid;
          gap: 10px;
          padding: 14px;

          .recordPrompt {
            margin: 0;
            font-size: 13px;
            line-height: 1.5;
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
          }

          .recordMeta {
            display: flex;
            justify-content: space-between;
            gap: 8px;
            color: var(--el-text-color-secondary);
            font-family: var(--loomora-font-mono);
            font-size: 12px;
            font-variant-numeric: tabular-nums;
          }

          .cardActions {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 6px;
          }
        }
      }
    }
  }
}
</style>
